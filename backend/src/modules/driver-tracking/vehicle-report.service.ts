import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Between, DataSource, In, IsNull, LessThanOrEqual, MoreThan, Repository } from 'typeorm';
import { TenantService } from '../../common/services/tenant.service';
import { businessDayKeyOf } from '../../common/utils/business-time.util';
import { businessDayEdge } from '../../common/utils/date-range.util';
import { User } from '../../entities/user.entity';
import { VehicleAssignment } from '../../entities/vehicle-assignment.entity';
import { VehicleDayStat } from '../../entities/vehicle-day-stat.entity';
import { VehicleEvent } from '../../entities/vehicle-event.entity';
import { VehicleLocationPoint } from '../../entities/vehicle-location-point.entity';
import { Vehicle } from '../../entities/vehicle.entity';
import { DRIVER_TRACK_RETENTION_DAYS } from './driver-tracking-rules';
import { summarizeDayByDriver, type DayDriverSummary } from './vehicle-tracking-rules';

/** Kechikib kelgan nuqtalar uchun oxirgi shuncha kun har kecha QAYTA hisoblanadi. */
const RECOMPUTE_RECENT_DAYS = 2;
/** Hisobotda sanaladigan hodisalar (qolganlari — qurilma holati, xronologiyada). */
const REPORT_EVENT_KINDS = ['overspeed', 'afterHours', 'powerCut'] as const;
type ReportEventKind = (typeof REPORT_EVENT_KINDS)[number];

type Totals = {
  distanceKm: number;
  movingMinutes: number;
  idleMinutes: number | null;
  engineMinutes: number | null;
};

const addNullable = (a: number | null, b: number | null) =>
  a == null ? b : b == null ? a : a + b;
const round1 = (n: number) => Math.round(n * 10) / 10;

function addInto(t: Totals, r: Totals) {
  t.distanceKm += r.distanceKm;
  t.movingMinutes += r.movingMinutes;
  t.idleMinutes = addNullable(t.idleMinutes, r.idleMinutes);
  t.engineMinutes = addNullable(t.engineMinutes, r.engineMinutes);
}

const emptyTotals = (): Totals => ({ distanceKm: 0, movingMinutes: 0, idleMinutes: null, engineMinutes: null });

/** `YYYY-MM-DD` ga kun qo'shadi (UTC — kalendar kuni). */
function shiftDay(day: string, n: number): string {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/**
 * Mashinalar hisoboti — oy bo'yicha: har mashina va har haydovchi necha km
 * yurdi, yo'lda va SALT turgan vaqt, qoida buzilishlari.
 *
 * Joy nuqtalari 30 kun saqlanadi, shuning uchun kun yopilgach u
 * `vehicle_day_stats` ga yig'iladi (`materializeDay`) — har kecha
 * (`materializePending`) va hisobot ochilganda yetishmagan kunlar uchun.
 * Bugun hali tugamagan — u har safar nuqtalardan jonli hisoblanadi va
 * saqlanmaydi. Raqamlar mashina kunining paneli bilan bir xil manbadan
 * (`drivingStats`), shuning uchun ular bir-biriga zid chiqmaydi.
 */
@Injectable()
export class VehicleReportService {
  private readonly logger = new Logger(VehicleReportService.name);

  constructor(
    @InjectRepository(Vehicle)
    private readonly vehicleRepo: Repository<Vehicle>,
    @InjectRepository(VehicleLocationPoint)
    private readonly pointRepo: Repository<VehicleLocationPoint>,
    @InjectRepository(VehicleAssignment)
    private readonly assignmentRepo: Repository<VehicleAssignment>,
    @InjectRepository(VehicleDayStat)
    private readonly statRepo: Repository<VehicleDayStat>,
    @InjectRepository(VehicleEvent)
    private readonly eventRepo: Repository<VehicleEvent>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    private readonly dataSource: DataSource,
    private readonly tenant: TenantService,
  ) {}

  /** Bir mashinaning bir kuni — nuqtalardan, haydovchi bo'yicha. */
  private async summarize(companyId: string, vehicleId: string, day: string): Promise<DayDriverSummary[]> {
    const from = businessDayEdge(day, 'start')!;
    const to = businessDayEdge(day, 'end')!;
    const [points, spans] = await Promise.all([
      this.pointRepo.find({
        where: { companyId, vehicleId, recordedAt: Between(from, to) },
        order: { recordedAt: 'ASC' },
        select: ['lat', 'lng', 'speed', 'ignition', 'recordedAt'],
      }),
      this.assignmentRepo.find({
        where: [
          { companyId, vehicleId, startedAt: LessThanOrEqual(to), endedAt: IsNull() },
          { companyId, vehicleId, startedAt: LessThanOrEqual(to), endedAt: MoreThan(from) },
        ],
        select: ['driverId', 'startedAt', 'endedAt'],
      }),
    ]);
    return summarizeDayByDriver(points, spans, from, to);
  }

  /** Kunni hisoblab saqlaydi — eski qatorlar almashtiriladi (takror ishga tushsa ham bir xil). */
  async materializeDay(companyId: string, vehicleId: string, day: string): Promise<void> {
    const rows = await this.summarize(companyId, vehicleId, day);
    await this.dataSource.transaction(async (m) => {
      await m.delete(VehicleDayStat, { vehicleId, day });
      if (rows.length === 0) return;
      await m.insert(
        VehicleDayStat,
        rows.map((r) => ({ companyId, vehicleId, day, ...r })),
      );
    });
  }

  /**
   * Nuqtasi bor, lekin hali yig'ilmagan kunlar (va kechikib kelgan nuqta
   * uchun oxirgi ikki kun) — bugundan tashqari. `companyId` berilmasa
   * hamma korxona (scheduler).
   */
  async materializePending(companyId?: string, now = new Date()): Promise<number> {
    const today = businessDayKeyOf(now);
    const since = new Date(now.getTime() - DRIVER_TRACK_RETENTION_DAYS * 86_400_000);
    const params: unknown[] = [since];
    const scope = companyId ? (params.push(companyId), 'AND company_id = $2') : '';
    const days: { company_id: string; vehicle_id: string; day: string }[] = await this.dataSource.query(
      `SELECT DISTINCT company_id, vehicle_id,
              to_char(recorded_at AT TIME ZONE 'Asia/Tashkent', 'YYYY-MM-DD') AS day
         FROM vehicle_location_points
        WHERE recorded_at >= $1 ${scope}`,
      params,
    );
    const done: { vehicle_id: string; day: string }[] = await this.dataSource.query(
      `SELECT DISTINCT vehicle_id, to_char(day, 'YYYY-MM-DD') AS day
         FROM vehicle_day_stats
        WHERE day >= $1::date ${companyId ? 'AND company_id = $2' : ''}`,
      [businessDayKeyOf(since), ...(companyId ? [companyId] : [])],
    );
    const have = new Set(done.map((d) => `${d.vehicle_id}:${d.day}`));
    const recent = shiftDay(today, -RECOMPUTE_RECENT_DAYS);
    const todo = days.filter(
      (d) => d.day < today && (!have.has(`${d.vehicle_id}:${d.day}`) || (!companyId && d.day >= recent)),
    );
    for (const d of todo) {
      try {
        await this.materializeDay(d.company_id, d.vehicle_id, d.day);
      } catch (err) {
        this.logger.error(`Mashina kuni hisoblanmadi (${d.vehicle_id} ${d.day}): ${String(err)}`);
      }
    }
    return todo.length;
  }

  /** Oylik hisobot (`month` = `YYYY-MM`, Toshkent biznes kunlari). */
  async report(month: string) {
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) throw new BadRequestException("Oy noto'g'ri");
    const companyId = this.tenant.requireCompanyId();
    const firstDay = `${month}-01`;
    const lastDay = shiftDay(shiftDay(firstDay, 32).slice(0, 8) + '01', -1);
    const today = businessDayKeyOf(new Date());
    if (firstDay > today) throw new BadRequestException('Kelajakdagi oy');
    const from = businessDayEdge(firstDay, 'start')!;
    const to = businessDayEdge(lastDay, 'end')!;

    // Yetishmagan o'tgan kunlar — hozir yig'iladi (kecha hali tun ishi yetmagan bo'lishi mumkin).
    await this.materializePending(companyId);

    const [vehicles, stats, events, firstStat] = await Promise.all([
      this.vehicleRepo.find({ where: { companyId }, select: ['id', 'name', 'plateNumber', 'archivedAt'] }),
      this.statRepo.find({ where: { companyId, day: Between(firstDay, lastDay) } }),
      this.eventRepo.find({
        where: { companyId, occurredAt: Between(from, to), kind: In([...REPORT_EVENT_KINDS]) },
        select: ['vehicleId', 'kind'],
      }),
      this.statRepo.findOne({ where: { companyId }, order: { day: 'ASC' }, select: ['day'] }),
    ]);

    // Bugun shu oyda bo'lsa — jonli (saqlanmaydi).
    const rows: (DayDriverSummary & { vehicleId: string; day: string })[] = stats.map((s) => ({
      vehicleId: s.vehicleId,
      day: s.day,
      driverId: s.driverId,
      distanceKm: s.distanceKm,
      movingMinutes: s.movingMinutes,
      idleMinutes: s.idleMinutes,
      engineMinutes: s.engineMinutes,
    }));
    if (today >= firstDay && today <= lastDay) {
      for (const v of vehicles.filter((x) => !x.archivedAt)) {
        for (const r of await this.summarize(companyId, v.id, today)) {
          rows.push({ ...r, vehicleId: v.id, day: today });
        }
      }
    }

    const eventCount = (vehicleId: string) => {
      const c: Record<ReportEventKind, number> = { overspeed: 0, afterHours: 0, powerCut: 0 };
      for (const e of events) if (e.vehicleId === vehicleId) c[e.kind as ReportEventKind] += 1;
      return c;
    };

    const byVehicle = vehicles
      .map((v) => {
        const own = rows.filter((r) => r.vehicleId === v.id);
        const t = emptyTotals();
        own.forEach((r) => addInto(t, r));
        const unassigned = own.filter((r) => r.driverId == null).reduce((s, r) => s + r.distanceKm, 0);
        return {
          id: v.id,
          name: v.name,
          plateNumber: v.plateNumber,
          archived: Boolean(v.archivedAt),
          ...t,
          distanceKm: round1(t.distanceKm),
          unassignedKm: round1(unassigned),
          // Yurgan kunlar — to'xtab turgan kun sanalmaydi.
          activeDays: new Set(own.filter((r) => r.distanceKm > 0).map((r) => r.day)).size,
          events: eventCount(v.id),
        };
      })
      // Arxivdagi mashina faqat shu oyda yurgan bo'lsa.
      .filter((v) => !v.archived || v.distanceKm > 0)
      .sort((a, b) => b.distanceKm - a.distanceKm);

    const driverIds = [...new Set(rows.map((r) => r.driverId).filter((x): x is string => Boolean(x)))];
    const users = driverIds.length
      ? await this.userRepo.find({ where: { id: In(driverIds), companyId }, select: ['id', 'fullName'] })
      : [];
    const names = new Map(users.map((u) => [u.id, u.fullName]));
    const vehicleName = new Map(vehicles.map((v) => [v.id, v.name]));
    const byDriver = driverIds
      .map((id) => {
        const own = rows.filter((r) => r.driverId === id);
        const t = emptyTotals();
        own.forEach((r) => addInto(t, r));
        return {
          id,
          name: names.get(id) ?? '',
          ...t,
          distanceKm: round1(t.distanceKm),
          activeDays: new Set(own.filter((r) => r.distanceKm > 0).map((r) => r.day)).size,
          vehicles: [...new Set(own.map((r) => vehicleName.get(r.vehicleId) ?? ''))].filter(Boolean),
        };
      })
      .sort((a, b) => b.distanceKm - a.distanceKm);

    const totals = emptyTotals();
    byVehicle.forEach((v) => addInto(totals, v));
    return {
      month,
      // Hisob shu kundan boshlanadi — undan oldingi kunlar uchun ma'lumot yo'q (taxmin qilinmaydi).
      dataFrom: firstStat?.day ?? (rows.length ? today : null),
      totals: {
        ...totals,
        distanceKm: round1(totals.distanceKm),
        unassignedKm: round1(byVehicle.reduce((s, v) => s + v.unassignedKm, 0)),
        overspeed: byVehicle.reduce((s, v) => s + v.events.overspeed, 0),
        afterHours: byVehicle.reduce((s, v) => s + v.events.afterHours, 0),
        powerCut: byVehicle.reduce((s, v) => s + v.events.powerCut, 0),
      },
      vehicles: byVehicle,
      drivers: byDriver,
    };
  }
}
