import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, IsNull, Not, Repository } from 'typeorm';
import { resolveAttendanceRules } from '../../common/settings/attendance-rules';
import {
  resolveVehicleRules,
  tashkentMinuteOfDay,
} from '../../common/settings/vehicle-rules';
import { TenantService } from '../../common/services/tenant.service';
import { Company } from '../../entities/company.entity';
import { VehicleEvent } from '../../entities/vehicle-event.entity';
import { VehicleTracker } from '../../entities/vehicle-tracker.entity';
import { VehicleZoneState } from '../../entities/vehicle-zone-state.entity';
import { VehicleZone } from '../../entities/vehicle-zone.entity';
import { Vehicle } from '../../entities/vehicle.entity';
import { VehicleNotifier } from './vehicle-notifier.service';
import {
  WORKSHOP_ZONE_RADIUS_M,
  ZONES_MAX,
  awayFromBases,
  isReturnCheckTime,
  returnCheckDay,
  sanitizeZoneInput,
  zoneStep,
  type ZoneKind,
} from './vehicle-zone-rules';

/** Ekranda va hisobda ishlatiladigan hudud — markazi aniqlangan. */
export interface ZoneView {
  id: string;
  name: string;
  kind: ZoneKind;
  lat: number;
  lng: number;
  radiusM: number;
  isBase: boolean;
}

/** Hududlar keshi — nuqta har necha soniyada keladi, jadval har safar o'qilmasin. */
const ZONES_CACHE_MS = 60_000;

/**
 * Hududlar (geozona): ro'yxat va tahrir, har tracker nuqtasida kirdi /
 * chiqdi hodisasi, kechqurungi «bazaga qaytmadi» tekshiruvi.
 * Qoidalar sof — `vehicle-zone-rules.ts`.
 */
@Injectable()
export class VehicleZoneService {
  private readonly logger = new Logger(VehicleZoneService.name);
  private readonly cache = new Map<string, { zones: ZoneView[]; at: number }>();

  constructor(
    @InjectRepository(VehicleZone)
    private readonly zoneRepo: Repository<VehicleZone>,
    @InjectRepository(VehicleZoneState)
    private readonly stateRepo: Repository<VehicleZoneState>,
    @InjectRepository(VehicleEvent)
    private readonly eventRepo: Repository<VehicleEvent>,
    @InjectRepository(Vehicle)
    private readonly vehicleRepo: Repository<Vehicle>,
    @InjectRepository(VehicleTracker)
    private readonly trackerRepo: Repository<VehicleTracker>,
    @InjectRepository(Company)
    private readonly companyRepo: Repository<Company>,
    private readonly tenant: TenantService,
    private readonly notifier: VehicleNotifier,
  ) {}

  // ── Ro'yxat va tahrir ───────────────────────────────────────────

  /** Joriy korxona hududlari (xarita va sozlama uchun). */
  async list(): Promise<{ zones: ZoneView[]; workshopMissing: boolean }> {
    const companyId = this.tenant.requireCompanyId();
    const zones = await this.zonesFor(companyId, true);
    const workshop = await this.workshopPoint(companyId);
    return { zones, workshopMissing: !workshop };
  }

  async create(input: unknown): Promise<ZoneView> {
    const companyId = this.tenant.requireCompanyId();
    const { value, error } = sanitizeZoneInput(input, 'custom');
    if (!value) throw new BadRequestException(error);
    const count = await this.zoneRepo.count({ where: { companyId } });
    if (count >= ZONES_MAX)
      throw new BadRequestException(`Ko'pi bilan ${ZONES_MAX} ta hudud`);
    const row = await this.zoneRepo.save(
      this.zoneRepo.create({ companyId, kind: 'custom', ...value }),
    );
    this.cache.delete(companyId);
    return this.toView(row, null)!;
  }

  async update(id: string, input: unknown): Promise<ZoneView> {
    const companyId = this.tenant.requireCompanyId();
    const row = await this.zoneRepo.findOne({ where: { id, companyId } });
    if (!row) throw new NotFoundException('Hudud topilmadi');
    const { value, error } = sanitizeZoneInput(input, row.kind as ZoneKind);
    if (!value) throw new BadRequestException(error);
    const moved =
      row.radiusM !== value.radiusM ||
      row.lat !== value.lat ||
      row.lng !== value.lng;
    await this.zoneRepo.update({ id }, value);
    // Doira o'zgardi — eski «ichida» holati endi to'g'ri emas, qaytadan kuzatiladi.
    if (moved) await this.stateRepo.delete({ zoneId: id });
    this.cache.delete(companyId);
    const workshop =
      row.kind === 'workshop' ? await this.workshopPoint(companyId) : null;
    return this.toView({ ...row, ...value }, workshop)!;
  }

  /** «Sex» hududi o'chirilmaydi — u sex nuqtasidan; kerak bo'lmasa nuqtani olib tashlash kerak. */
  async remove(id: string): Promise<void> {
    const companyId = this.tenant.requireCompanyId();
    const row = await this.zoneRepo.findOne({ where: { id, companyId } });
    if (!row) throw new NotFoundException('Hudud topilmadi');
    if (row.kind === 'workshop') {
      throw new BadRequestException(
        "«Tsex» hududi tsex nuqtasidan olinadi — uni o'chirib bo'lmaydi",
      );
    }
    await this.zoneRepo.delete({ id });
    this.cache.delete(companyId);
  }

  // ── Tracker nuqtasi ─────────────────────────────────────────────

  /**
   * Yangi nuqta — har hudud bo'yicha holat va (bo'lsa) kirdi/chiqdi hodisasi.
   * Kechikib kelgan eski nuqta holatni orqaga qaytarmaydi (`fix_at`).
   * Xatosi nuqta qabulini yiqitmaydi — chaqiruvchi ushlaydi.
   */
  async onFix(
    vehicle: Vehicle,
    fix: { lat: number; lng: number; speed: number | null; recordedAt: Date },
  ) {
    const zones = await this.zonesFor(vehicle.companyId, false);
    if (zones.length === 0) return;
    const states = await this.stateRepo.find({
      where: { vehicleId: vehicle.id, zoneId: In(zones.map((z) => z.id)) },
    });
    const byZone = new Map(states.map((s) => [s.zoneId, s]));
    for (const zone of zones) {
      const prev = byZone.get(zone.id);
      if (prev && prev.fixAt >= fix.recordedAt) continue;
      const next = zoneStep(
        { inside: prev?.inside ?? null, pending: prev?.pending ?? 0 },
        zone,
        fix,
      );
      await this.stateRepo.upsert(
        {
          vehicleId: vehicle.id,
          zoneId: zone.id,
          companyId: vehicle.companyId,
          inside: next.inside,
          pending: next.pending,
          fixAt: fix.recordedAt,
        },
        ['vehicleId', 'zoneId'],
      );
      if (!next.change) continue;
      await this.eventRepo
        .createQueryBuilder()
        .insert()
        .values({
          companyId: vehicle.companyId,
          vehicleId: vehicle.id,
          kind: next.change === 'enter' ? 'zoneEnter' : 'zoneExit',
          occurredAt: fix.recordedAt,
          lat: fix.lat,
          lng: fix.lng,
          speed: fix.speed,
          detail: zone.name,
        })
        .orIgnore()
        .execute();
    }
  }

  // ── Kechqurun bazaga qaytmadi ───────────────────────────────────

  /**
   * Sozlangan soatdan keyin (3 soat ichida) bazadan tashqarida qolgan
   * trackerli mashinalar — korxonaga kuniga BIR xabar. Hamma bazada bo'lsa
   * xabar yo'q va oyna davomida keyinroq yana tekshiriladi (kech chiqib
   * ketgan mashina ham ko'rinsin). Barcha korxonalar bo'yicha (scheduler).
   */
  async notifyNotReturned(now = new Date()): Promise<number> {
    const companies = await this.companyRepo.find({
      where: { vehicleRules: Not(IsNull()) },
      select: ['id', 'vehicleRules'],
    });
    let sent = 0;
    for (const c of companies) {
      const rules = resolveVehicleRules(c.vehicleRules).returnToBase;
      if (
        !rules.enabled ||
        !isReturnCheckTime(tashkentMinuteOfDay(now), rules.time)
      )
        continue;
      try {
        if (await this.checkCompanyReturn(c.id, rules.time, now)) sent += 1;
      } catch (err) {
        this.logger.error(
          `Bazaga qaytish tekshiruvi yiqildi (${c.id}): ${String(err)}`,
        );
      }
    }
    return sent;
  }

  private async checkCompanyReturn(
    companyId: string,
    time: string,
    now: Date,
  ): Promise<boolean> {
    const bases = (await this.zonesFor(companyId, false)).filter(
      (z) => z.isBase,
    );
    if (bases.length === 0) return false;
    const trackers = await this.trackerRepo.find({
      where: { companyId, removedAt: IsNull() },
      select: ['id', 'vehicleId'],
    });
    if (trackers.length === 0) return false;
    const vehicles = await this.vehicleRepo.find({
      where: {
        companyId,
        archivedAt: IsNull(),
        id: In(trackers.map((t) => t.vehicleId)),
      },
      order: { name: 'ASC' },
    });
    // Yo'ldagi buyurtma yoki mashinadagi gilam bilan yurgan haydovchi — kechki
    // buyurtma bajarilyapti, mashina bazadan tashqarida bo'lishi tabiiy.
    const onRoadRows: { vehicle_id: string }[] = await this.vehicleRepo.query(
      `SELECT DISTINCT a.vehicle_id FROM vehicle_assignments a
         JOIN orders o ON o.company_id = a.company_id AND (
           (o.driver_id = a.driver_id AND o.pickup_mode = 'driver' AND o.status = 'in_transit')
           OR (o.delivery_driver_id = a.driver_id AND o.delivery_mode = 'driver'
               AND o.status = 'out_for_delivery' AND o.delivered_at IS NULL))
        WHERE a.company_id = $1 AND a.ended_at IS NULL`,
      [companyId],
    );
    const onRoad = new Set(onRoadRows.map((r) => r.vehicle_id));
    const away = vehicles
      // Kechasi haydovchida qoladigan mashina — bazada bo'lishi kutilmaydi.
      .filter((v) => !v.keepsOvernight)
      .filter((v) => v.lastLat != null && v.lastLng != null && v.lastFixAt)
      .map((v) => ({
        v,
        hit: awayFromBases({ lat: v.lastLat!, lng: v.lastLng! }, bases),
      }))
      .filter((x) => x.hit && !onRoad.has(x.v.id))
      .map((x) => ({
        vehicle: { id: x.v.id, name: x.v.name, plateNumber: x.v.plateNumber },
        awayM: x.hit!.awayM,
        lastFixAt: x.v.lastFixAt!,
      }));
    if (away.length === 0) return false;
    const day = returnCheckDay(now, time);
    if (
      !(await this.notifier.claim(
        companyId,
        `vehicleNotReturned:${companyId}:${day}`,
      ))
    )
      return false;
    await this.notifier.notReturned(companyId, away, time, now);
    return true;
  }

  /**
   * Nuqta eng yaqin baza chegarasidan qancha uzoqda (0 — baza ichida);
   * `null` — korxonada baza yo'q (hukm yo'q). Topshirish joyi shu bilan
   * baholanadi — «bazaga qaytmadi» tekshiruvi bilan bir qoida.
   */
  async awayFromBase(
    companyId: string,
    point: { lat: number; lng: number },
  ): Promise<number | null> {
    const bases = (await this.zonesFor(companyId, false)).filter(
      (z) => z.isBase,
    );
    if (bases.length === 0) return null;
    return awayFromBases(point, bases)?.awayM ?? 0;
  }

  // ── Yordamchilar ────────────────────────────────────────────────

  /**
   * Korxona hududlari, markazi aniqlangan. Sex nuqtasi bor-u «Sex» hududi
   * hali yo'q bo'lsa — o'zi yaratiladi (bir marta, unikal indeks bilan).
   * Sex nuqtasi olib tashlangan bo'lsa «Sex» hududi ro'yxatda turmaydi.
   */
  private async zonesFor(
    companyId: string,
    fresh: boolean,
  ): Promise<ZoneView[]> {
    const hit = this.cache.get(companyId);
    if (!fresh && hit && Date.now() - hit.at < ZONES_CACHE_MS) return hit.zones;
    const workshop = await this.workshopPoint(companyId);
    let rows = await this.zoneRepo.find({
      where: { companyId },
      order: { createdAt: 'ASC' },
    });
    if (workshop && !rows.some((z) => z.kind === 'workshop')) {
      await this.zoneRepo
        .createQueryBuilder()
        .insert()
        .values({
          companyId,
          kind: 'workshop',
          name: 'Tsex',
          radiusM: WORKSHOP_ZONE_RADIUS_M,
          isBase: true,
        })
        .orIgnore()
        .execute();
      rows = await this.zoneRepo.find({
        where: { companyId },
        order: { createdAt: 'ASC' },
      });
    }
    const zones = rows
      .map((z) => this.toView(z, workshop))
      .filter((z): z is ZoneView => z !== null)
      // Sex hududi doim birinchi.
      .sort(
        (a, b) => Number(b.kind === 'workshop') - Number(a.kind === 'workshop'),
      );
    // Sex nuqtasi sozlamada ko'chirildi — «Sex» hududining eski holati endi
    // boshqa doiraniki: soxta «chiqdi» yozilmasin, qaytadan kuzatiladi.
    const before = hit?.zones.find((z) => z.kind === 'workshop');
    const after = zones.find((z) => z.kind === 'workshop');
    if (
      before &&
      after &&
      (before.lat !== after.lat || before.lng !== after.lng)
    ) {
      await this.stateRepo.delete({ zoneId: after.id });
    }
    this.cache.set(companyId, { zones, at: Date.now() });
    return zones;
  }

  private async workshopPoint(companyId: string) {
    const company = await this.companyRepo.findOne({
      where: { id: companyId },
      select: ['id', 'attendanceRules'],
    });
    const loc = company
      ? resolveAttendanceRules(company.attendanceRules).location
      : null;
    return loc ? { lat: loc.lat, lng: loc.lng } : null;
  }

  private toView(
    z: Pick<
      VehicleZone,
      'id' | 'name' | 'kind' | 'lat' | 'lng' | 'radiusM' | 'isBase'
    >,
    workshop: { lat: number; lng: number } | null,
  ): ZoneView | null {
    const center =
      z.kind === 'workshop'
        ? workshop
        : z.lat != null && z.lng != null
          ? { lat: z.lat, lng: z.lng }
          : null;
    if (!center) return null;
    return {
      id: z.id,
      name: z.name,
      kind: z.kind === 'workshop' ? 'workshop' : 'custom',
      lat: center.lat,
      lng: center.lng,
      radiusM: z.radiusM,
      isBase: z.kind === 'workshop' ? true : z.isBase,
    };
  }
}
