import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { timingSafeEqual } from 'node:crypto';
import { Between, DataSource, EntityManager, In, IsNull, LessThan, LessThanOrEqual, MoreThan, Not, Repository } from 'typeorm';
import {
  OVERSPEED_NOTIFY_WINDOW_MS,
  VEHICLE_ALERT_MAX_AGE_MS,
  judgeVehicleFix,
  resolveVehicleRules,
  type VehicleRules,
} from '../../common/settings/vehicle-rules';
import { TenantService } from '../../common/services/tenant.service';
import { businessDayKeyOf } from '../../common/utils/business-time.util';
import { businessDayEdge } from '../../common/utils/date-range.util';
import { Company } from '../../entities/company.entity';
import { DriverLocationPoint } from '../../entities/driver-location-point.entity';
import { User } from '../../entities/user.entity';
import { VehicleAssignment } from '../../entities/vehicle-assignment.entity';
import { VehicleEvent } from '../../entities/vehicle-event.entity';
import { VehicleLocationPoint } from '../../entities/vehicle-location-point.entity';
import { VehicleTracker } from '../../entities/vehicle-tracker.entity';
import { Vehicle } from '../../entities/vehicle.entity';
import { OrderQueryService } from '../orders/order-query.service';
import { DRIVER_TRACK_RETENTION_DAYS, trackDistanceKm } from './driver-tracking-rules';
import { VehicleEngineService } from './vehicle-engine.service';
import { VehicleNotifier } from './vehicle-notifier.service';
import { VehicleZoneService } from './vehicle-zone.service';
import { vehicleFaults } from './vehicle-fault.query';
import {
  type TraccarEventForward,
  type TraccarForward,
  drivingStats,
  findStops,
  findTrips,
  isNewerFix,
  isVehicleMoving,
  nextMotionSince,
  normalizeTrackerId,
  parseTraccarEvent,
  parseTraccarForward,
  splitRouteByDrivers,
  VEHICLE_MOVING_KMH,
  vehicleCoversDriver,
} from './vehicle-tracking-rules';

export interface VehicleInput {
  name: string;
  plateNumber?: string | null;
  /** Bo'sh — trackersiz mashina (oddiy holat). */
  trackerId?: string | null;
  /** Tracker ichidagi SIM raqami — sozlash SMS'i shu raqamga. */
  simPhone?: string | null;
}

/** Tracker almashtirilganda eski qurilmaning oxirgi joyi yangisiniki emas. */
const CLEARED_LAST = {
  lastLat: null,
  lastLng: null,
  lastSpeed: null,
  lastCourse: null,
  lastIgnition: null,
  lastFixAt: null,
  motionSince: null,
};

/** Tracker hodisalari shuncha kun saqlanadi (joy nuqtalari — 30 kun). */
const VEHICLE_EVENT_RETENTION_DAYS = 365;
/** Holat boshini nuqtalardan qidirish oynasi (soat). */
const MOTION_LOOKBACK_H = 36;

/** Tracker shuncha vaqt oflayn tursa rahbarga xabar (qisqa uzilish — tunnel, shovqin). */
const OFFLINE_NOTIFY_AFTER_MS = 60 * 60_000;
/** Mashina qoidalari keshi — nuqta har necha soniyada keladi, korxona qatori har safar o'qilmasin. */
const RULES_CACHE_MS = 60_000;

/** SinoTrack va boshqa H02 qurilmalar Traccar'da shu portga ulanadi. */
const DEFAULT_TRACKER_PORT = 5013;

@Injectable()
export class VehicleTrackingService {
  private readonly logger = new Logger(VehicleTrackingService.name);
  private readonly rulesCache = new Map<string, { rules: VehicleRules; at: number }>();

  constructor(
    @InjectRepository(Vehicle)
    private readonly vehicleRepo: Repository<Vehicle>,
    @InjectRepository(VehicleLocationPoint)
    private readonly pointRepo: Repository<VehicleLocationPoint>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    @InjectRepository(VehicleAssignment)
    private readonly assignmentRepo: Repository<VehicleAssignment>,
    @InjectRepository(VehicleTracker)
    private readonly trackerRepo: Repository<VehicleTracker>,
    @InjectRepository(VehicleEvent)
    private readonly eventRepo: Repository<VehicleEvent>,
    @InjectRepository(DriverLocationPoint)
    private readonly phonePointRepo: Repository<DriverLocationPoint>,
    @InjectRepository(Company)
    private readonly companyRepo: Repository<Company>,
    private readonly dataSource: DataSource,
    private readonly tenant: TenantService,
    private readonly notifier: VehicleNotifier,
    private readonly orderQuery: OrderQueryService,
    private readonly engine: VehicleEngineService,
    private readonly zones: VehicleZoneService,
  ) {}

  /**
   * Tracker qayerga ulanishi kerak — sozlash oynasidagi SMS buyrug'i shu
   * manzil bilan yoziladi. `configured: false` — serverda Traccar
   * ulanmagan (sir berilmagan): mashina qo'shiladi, lekin joy kelmaydi.
   */
  setup() {
    const port = Number(process.env.TRACKER_PORT) || DEFAULT_TRACKER_PORT;
    return {
      configured: Boolean(process.env.TRACKER_SECRET),
      host: process.env.TRACKER_HOST?.trim() || null,
      port,
      // Dvigatel buyrug'ini serverdan (GPRS) yuborish mumkinmi; yo'q bo'lsa — SMS.
      engineGprs: this.engine.gprsReady(),
    };
  }

  // ── Traccar → bizga ─────────────────────────────────────────────

  /** Traccar so'rovi haqiqiymi — umumiy sir sarlavhada. */
  assertTraccarSecret(provided: string | undefined) {
    const secret = process.env.TRACKER_SECRET;
    if (!secret) throw new UnauthorizedException('Tracker serveri sozlanmagan');
    const a = Buffer.from(provided ?? '');
    const b = Buffer.from(secret);
    if (a.length !== b.length || !timingSafeEqual(a, b)) {
      throw new UnauthorizedException('Tracker siri noto‘g‘ri');
    }
  }

  /**
   * Traccar har yangi pozitsiyani yuboradi. Notanish tracker (hali mashinaga
   * yozilmagan) jim tashlanadi — Traccar uni qayta-qayta urmasin.
   * Takror (`vehicle_id, recorded_at`) yozilmaydi: Traccar qayta urinsa ham.
   */
  async ingestTraccar(body: TraccarForward): Promise<{ saved: boolean }> {
    const fix = parseTraccarForward(body, new Date());
    if (!fix) return { saved: false };
    // Qurilma qaysi mashinada — OCHIQ o'rnatish yozuvidan.
    const install = await this.trackerRepo.findOne({
      where: { uniqueId: fix.trackerId, removedAt: IsNull() },
      relations: { vehicle: true },
    });
    const vehicle = install?.vehicle;
    if (!install || !vehicle) return { saved: false };

    // Qurilma tirik: xabar keldi — oflayn belgisi olinadi, batareya yangilanadi.
    await this.trackerRepo.update(
      { id: install.id },
      {
        lastMessageAt: new Date(),
        offlineSince: null,
        ...(fix.batteryLevel !== null ? { batteryLevel: fix.batteryLevel } : {}),
      },
    );

    await this.pointRepo
      .createQueryBuilder()
      .insert()
      .values({
        companyId: vehicle.companyId,
        vehicleId: vehicle.id,
        lat: fix.lat,
        lng: fix.lng,
        speed: fix.speed,
        course: fix.course,
        ignition: fix.ignition,
        recordedAt: fix.recordedAt,
      })
      .orIgnore()
      .execute();

    if (isNewerFix(vehicle.lastFixAt, fix)) {
      const motionSince =
        nextMotionSince({
          prevSpeedMs: vehicle.lastSpeed,
          prevFixAt: vehicle.lastFixAt,
          prevMotionSince: vehicle.motionSince,
          nextSpeedMs: fix.speed,
          nextFixAt: fix.recordedAt,
        }) ?? fix.recordedAt;
      // Shart bazada ham — ikki so'rov parallel kelsa eskisi yangisini bosmasin.
      await this.vehicleRepo
        .createQueryBuilder()
        .update()
        .set({
          lastLat: fix.lat,
          lastLng: fix.lng,
          lastSpeed: fix.speed,
          lastCourse: fix.course,
          lastIgnition: fix.ignition,
          lastFixAt: fix.recordedAt,
          motionSince,
        })
        .where('id = :id', { id: vehicle.id })
        .andWhere('(last_fix_at IS NULL OR last_fix_at < :at)', { at: fix.recordedAt })
        .execute();
    }
    // Qoida bo'yicha signal — xato nuqta qabulini yiqitmasin (Traccar qayta urardi).
    await this.checkFixAlerts(vehicle, fix).catch((err) =>
      this.logger.error(`Mashina qoidasi tekshiruvi yiqildi: ${String(err)}`),
    );
    // Hudud (geozona): kirdi / chiqdi — xronologiyaga hodisa.
    await this.zones.onFix(vehicle, fix).catch((err) =>
      this.logger.error(`Hudud tekshiruvi yiqildi: ${String(err)}`),
    );
    return { saved: true };
  }

  /**
   * Korxona qoidasi (tezlik chegarasi, ish vaqti) bo'yicha nuqtani hukm
   * qiladi. Signal hodisa sifatida jurnalga (xronologiyada ko'rinadi) va
   * xabar bo'lib ketadi: tezlik — mashinaga 15 daqiqada bitta, ish vaqtidan
   * tashqari — kuniga bitta. Kechikib kelgan eski nuqta xabar bermaydi.
   */
  private async checkFixAlerts(
    vehicle: Vehicle,
    fix: { speed: number | null; recordedAt: Date; lat: number; lng: number },
  ) {
    if (Date.now() - fix.recordedAt.getTime() > VEHICLE_ALERT_MAX_AGE_MS) return;
    const rules = await this.rulesFor(vehicle.companyId);
    const alerts = judgeVehicleFix(rules, fix);
    if (alerts.overspeedKmh == null && !alerts.afterHours) return;
    const companyId = vehicle.companyId;
    const driverId = (
      await this.assignmentRepo.findOne({
        where: { vehicleId: vehicle.id, endedAt: IsNull() },
        select: ['id', 'driverId'],
      })
    )?.driverId ?? null;
    // Tezlik oshganda — O'SHA paytdagi chegara ham yoziladi (`detail`): chegara
    // keyin o'zgarsa eski hodisa yangi chegara bilan solishtirilib, «43 km/soat ·
    // chegara 70» kabi bir-biriga zid yozuv chiqardi (foydalanuvchi topgan).
    const record = (kind: 'overspeed' | 'afterHours', detail: string | null = null) =>
      this.eventRepo
        .createQueryBuilder()
        .insert()
        .values({
          companyId,
          vehicleId: vehicle.id,
          kind,
          occurredAt: fix.recordedAt,
          lat: fix.lat,
          lng: fix.lng,
          speed: fix.speed,
          detail,
        })
        .orIgnore()
        .execute();
    if (alerts.overspeedKmh != null) {
      const slot = Math.floor(fix.recordedAt.getTime() / OVERSPEED_NOTIFY_WINDOW_MS);
      if (await this.notifier.claim(companyId, `vehicleOverspeed:${vehicle.id}:${slot}`)) {
        await record('overspeed', String(rules.speedLimit.kmh));
        await this.notifier.overspeed(
          companyId,
          vehicle,
          driverId,
          alerts.overspeedKmh,
          rules.speedLimit.kmh,
          fix.recordedAt,
        );
      }
    }
    // Yo'ldagi buyurtma bilan yurgan mashina (kechki buyurtma) — buzilish emas.
    if (alerts.afterHours && !(driverId && (await this.orderQuery.driverRoadOrders(driverId)).length)) {
      const day = businessDayKeyOf(fix.recordedAt);
      if (await this.notifier.claim(companyId, `vehicleAfterHours:${vehicle.id}:${day}`)) {
        await record('afterHours');
        await this.notifier.afterHours(companyId, vehicle, driverId, fix.recordedAt, rules.afterHours);
      }
    }
  }

  private async rulesFor(companyId: string): Promise<VehicleRules> {
    const hit = this.rulesCache.get(companyId);
    if (hit && Date.now() - hit.at < RULES_CACHE_MS) return hit.rules;
    const company = await this.companyRepo.findOne({
      where: { id: companyId },
      select: ['id', 'vehicleRules'],
    });
    const rules = resolveVehicleRules(company?.vehicleRules);
    this.rulesCache.set(companyId, { rules, at: Date.now() });
    return rules;
  }

  // ── Mashina qoidalari (sozlama) ─────────────────────────────────

  async settings(): Promise<VehicleRules> {
    const companyId = this.tenant.requireCompanyId();
    const company = await this.companyRepo.findOne({
      where: { id: companyId },
      select: ['id', 'vehicleRules'],
    });
    return resolveVehicleRules(company?.vehicleRules);
  }

  async saveSettings(input: unknown): Promise<VehicleRules> {
    const companyId = this.tenant.requireCompanyId();
    // Yuborilmagan qoida (eski mijoz `returnToBase` / `assignment` ni bilmaydi) — saqlangani qoladi.
    const current = await this.settings();
    const rules = resolveVehicleRules({ ...current, ...(input as object) });
    await this.companyRepo.update({ id: companyId }, { vehicleRules: rules });
    this.rulesCache.delete(companyId);
    return rules;
  }

  /**
   * Traccar hodisasi (`event.forward`): signal yoki oflayn/onlayn. Jurnalga
   * yoziladi (takror yo'q) va qurilma holati yangilanadi. Notanish qurilma
   * va biz saqlamaydigan tur — jim tashlanadi.
   */
  async ingestTraccarEvent(body: TraccarEventForward): Promise<{ saved: boolean }> {
    // Tracker buyruqqa javob berdi (dvigatel bloklash / yoqish) — jurnalga.
    if (body?.event?.type === 'commandResult') {
      return { saved: await this.engine.onCommandResult(body) };
    }
    const ev = parseTraccarEvent(body, new Date());
    if (!ev) return { saved: false };
    const install = await this.trackerRepo.findOne({
      where: { uniqueId: ev.trackerId, removedAt: IsNull() },
    });
    if (!install) return { saved: false };
    await this.eventRepo
      .createQueryBuilder()
      .insert()
      .values({
        companyId: install.companyId,
        vehicleId: install.vehicleId,
        kind: ev.kind,
        occurredAt: ev.at,
        lat: ev.lat,
        lng: ev.lng,
        speed: ev.speed,
      })
      .orIgnore()
      .execute();
    const patch: Partial<VehicleTracker> =
      ev.kind === 'offline'
        ? { offlineSince: ev.at }
        : ev.kind === 'online'
          ? { offlineSince: null, lastMessageAt: ev.at }
          : ev.kind === 'powerCut'
            ? { powerCutAt: ev.at, lastMessageAt: ev.at }
            : { lastMessageAt: ev.at };
    await this.trackerRepo.update({ id: install.id }, patch);
    if (ev.kind === 'powerCut' && Date.now() - ev.at.getTime() <= VEHICLE_ALERT_MAX_AGE_MS * 6) {
      const vehicle = await this.vehicleRepo.findOne({
        where: { id: install.vehicleId, archivedAt: IsNull() },
        select: ['id', 'name', 'plateNumber'],
      });
      if (vehicle) {
        await this.notifier
          .powerCut(install.companyId, vehicle, ev.at)
          .catch((err) => this.logger.error(`Quvvat xabari yiqildi: ${String(err)}`));
      }
    }
    return { saved: true };
  }

  // ── Mashinalar ro'yxati ─────────────────────────────────────────

  /** Ro'yxat; `archived` — arxivdagilar (sotilgan, ishdan chiqqan). */
  async list(archived = false) {
    const companyId = this.tenant.requireCompanyId();
    if (!archived) return this.liveRows(companyId);
    const rows = await this.vehicleRepo.find({
      where: { companyId, archivedAt: Not(IsNull()) },
      order: { archivedAt: 'DESC' },
    });
    return rows.map((v) => this.toView(v, null, null));
  }

  /** Mashina qo'shish; tracker ixtiyoriy — trackersiz mashina oddiy holat. */
  async create(input: VehicleInput, actorId: string) {
    const companyId = this.tenant.requireCompanyId();
    const data = this.clean(input);
    const id = await this.dataSource.transaction(async (m) => {
      const saved = await m.save(Vehicle, m.create(Vehicle, { ...data, companyId }));
      await this.setTrackerInTx(m, companyId, saved.id, input, actorId);
      return saved.id;
    });
    return this.findView(id);
  }

  async update(id: string, input: VehicleInput, actorId: string) {
    const companyId = this.tenant.requireCompanyId();
    await this.dataSource.transaction(async (m) => {
      const vehicle = await m.findOne(Vehicle, {
        where: { id, companyId, archivedAt: IsNull() },
        lock: { mode: 'pessimistic_write' },
      });
      if (!vehicle) throw new NotFoundException('Mashina topilmadi');
      await m.update(Vehicle, { id }, this.clean(input));
      await this.setTrackerInTx(m, companyId, id, input, actorId);
    });
    return this.findView(id);
  }

  /**
   * Tracker o'rnatish / almashtirish / yechish — jurnal bilan. Qurilma
   * o'zgarsa eski qator yopiladi va yangisi ochiladi (oxirgi joy
   * tozalanadi); faqat SIM raqami o'zgarsa — o'sha qatorda.
   */
  private async setTrackerInTx(
    m: EntityManager,
    companyId: string,
    vehicleId: string,
    input: VehicleInput,
    actorId: string,
  ) {
    const uniqueId =
      input.trackerId != null && String(input.trackerId).trim() !== ''
        ? normalizeTrackerId(String(input.trackerId))
        : null;
    if (input.trackerId && !uniqueId) {
      throw new BadRequestException(
        "Tracker ID noto'g'ri — qurilma yorlig'idagi «ID» raqamini kiriting",
      );
    }
    const simPhone = String(input.simPhone ?? '').replace(/[^\d+]/g, '').slice(0, 20) || null;
    const current = await m.findOne(VehicleTracker, {
      where: { vehicleId, removedAt: IsNull() },
    });
    if (current && current.uniqueId === uniqueId) {
      if (current.simPhone !== simPhone) {
        await m.update(VehicleTracker, { id: current.id }, { simPhone });
      }
      return;
    }
    if (uniqueId) {
      // Platforma bo'yicha bitta ochiq o'rnatish. Qaysi korxonada ekani aytilmaydi.
      const taken = await m.findOne(VehicleTracker, {
        where: { uniqueId, removedAt: IsNull() },
        select: ['id'],
      });
      if (taken) throw new ConflictException('Bu tracker boshqa mashinaga o‘rnatilgan');
    }
    const now = new Date();
    if (current) {
      await m.update(VehicleTracker, { id: current.id }, { removedAt: now, removedById: actorId });
    }
    await m.update(Vehicle, { id: vehicleId }, CLEARED_LAST);
    if (!uniqueId) return;
    await m.insert(VehicleTracker, {
      companyId,
      vehicleId,
      uniqueId,
      simPhone,
      installedAt: now,
      installedById: actorId,
    });
  }

  /**
   * Arxivga o'tkazish (sotildi, ishdan chiqdi) — O'CHIRISH YO'Q: yo'l va
   * haydovchilar tarixi qoladi. Haydash navbati yopiladi, tracker
   * yechiladi (qurilmani boshqa mashinaga qo'yish mumkin bo'lsin).
   */
  async archive(id: string, actorId: string) {
    const companyId = this.tenant.requireCompanyId();
    await this.dataSource.transaction(async (m) => {
      const vehicle = await m.findOne(Vehicle, {
        where: { id, companyId, archivedAt: IsNull() },
        lock: { mode: 'pessimistic_write' },
      });
      if (!vehicle) throw new NotFoundException('Mashina topilmadi');
      const now = new Date();
      await m.update(
        VehicleAssignment,
        { vehicleId: id, endedAt: IsNull() },
        { endedAt: now, endedById: actorId },
      );
      await m.update(
        VehicleTracker,
        { vehicleId: id, removedAt: IsNull() },
        { removedAt: now, removedById: actorId },
      );
      await m.update(Vehicle, { id }, { ...CLEARED_LAST, archivedAt: now });
    });
    return { ok: true };
  }

  /** Arxivdan qaytarish — tracker va haydovchi qaytadan belgilanadi. */
  async restore(id: string) {
    const companyId = this.tenant.requireCompanyId();
    const res = await this.vehicleRepo.update(
      { id, companyId, archivedAt: Not(IsNull()) },
      { archivedAt: null },
    );
    if (!res.affected) throw new NotFoundException('Mashina topilmadi');
    return this.findView(id);
  }

  /** Ro'yxat va jonli xarita — faol mashinalar, oxirgi joyi, haydovchi va tracker bilan. */
  async liveRows(companyId: string) {
    const rows = await this.vehicleRepo.find({
      where: { companyId, archivedAt: IsNull() },
      order: { name: 'ASC' },
    });
    await this.applyMotionSince(rows);
    const ids = rows.map((v) => v.id);
    const [open, trackers, engines, defaults] = await Promise.all([
      this.openAssignments(companyId, ids),
      this.openTrackers(companyId, ids),
      this.engine.engineByVehicle(companyId, ids),
      this.defaultDrivers(companyId, rows),
    ]);
    const fallback = await this.phoneFallbacks(companyId, rows, open, trackers);
    const faults = await vehicleFaults(this.dataSource.manager, companyId);
    return rows.map((v) => ({
      ...this.toView(v, open.get(v.id) ?? null, trackers.get(v.id) ?? null, defaults),
      faults: faults.get(v.id) ?? [],
      phoneFallback: fallback.get(v.id) ?? null,
      engine: engines.get(v.id) ?? null,
    }));
  }

  /**
   * Holat (to'xtash / yurish) QACHON boshlangani — mashina sahifasidagi
   * «Voqealar» bilan BIR XIL manba va qoida: nuqtalar, `VEHICLE_MOVING_KMH`.
   * Saqlangan `motion_since` ga ishonilmaydi: migratsiya uni `last_fix_at`
   * bilan to'ldirgan va ro'yxatda hamma mashina «2 daqiqadan beri» to'xtab
   * turardi, Voqealarda esa «20:55–21:13 · 18 daqiqa».
   *
   * Bitta so'rov: oxirgi `MOTION_LOOKBACK_H` soatda joriy holatdan FARQ
   * qilgan oxirgi nuqtadan keyingi birinchi nuqta. Farq topilmasa holat
   * oynadan eski — saqlangan qiymat bilan oynaning boshidan eskisi olinadi.
   */
  private async applyMotionSince(vehicles: Vehicle[]) {
    const live = vehicles.filter((v) => v.lastFixAt);
    if (live.length === 0) return;
    const from = new Date(Date.now() - MOTION_LOOKBACK_H * 3600_000);
    const rows: { id: string; since: Date | null; changed: boolean }[] = await this.dataSource.query(
      `WITH v AS (SELECT * FROM unnest($1::uuid[], $2::boolean[]) AS t(id, moving)),
            b AS (
              SELECT v.id, (
                SELECT max(q.recorded_at) FROM vehicle_location_points q
                 WHERE q.vehicle_id = v.id AND q.recorded_at > $3
                   AND (COALESCE(q.speed, 0) * 3.6 >= $4) <> v.moving
              ) AS edge
              FROM v
            )
       SELECT b.id, b.edge IS NOT NULL AS changed, (
                SELECT min(p.recorded_at) FROM vehicle_location_points p
                 WHERE p.vehicle_id = b.id AND p.recorded_at > COALESCE(b.edge, $3)
              ) AS since
         FROM b`,
      [live.map((v) => v.id), live.map((v) => isVehicleMoving(v.lastSpeed)), from, VEHICLE_MOVING_KMH],
    );
    const byId = new Map(rows.map((r) => [r.id, r]));
    for (const v of live) {
      const r = byId.get(v.id);
      if (!r?.since) continue;
      const since = new Date(r.since);
      v.motionSince =
        r.changed || !v.motionSince || v.motionSince > since ? since : v.motionSince;
    }
  }

  /**
   * ZAXIRA joy: tracker jim qolgan (15 daqiqadan ko'p) mashinada telefon
   * kuzatuvi yoqiladi (`vehicleCoversDriver`) — xaritada mashina o'sha
   * telefon nuqtasida «telefon orqali» turadi, haydovchi yo'qolib qolmasin.
   * Faqat trackerli mashinada: trackersiz mashina xaritada umuman yo'q.
   */
  private async phoneFallbacks(
    companyId: string,
    vehicles: Vehicle[],
    open: Map<string, VehicleAssignment>,
    trackers: Map<string, VehicleTracker>,
  ) {
    const now = new Date();
    const want = new Map<string, Vehicle>();
    for (const v of vehicles) {
      const driverId = open.get(v.id)?.driverId;
      const tracker = trackers.get(v.id);
      if (!driverId || !tracker) continue;
      if (vehicleCoversDriver({ trackerId: tracker.uniqueId, lastFixAt: v.lastFixAt }, now)) continue;
      want.set(driverId, v);
    }
    const result = new Map<string, { lat: number; lng: number; recordedAt: string }>();
    if (want.size === 0) return result;
    const dayStart = businessDayEdge(now, 'start')!;
    const rows = await this.phonePointRepo
      .createQueryBuilder('p')
      .distinctOn(['p.userId'])
      .where('p.companyId = :companyId', { companyId })
      .andWhere('p.userId IN (:...ids)', { ids: [...want.keys()] })
      .andWhere('p.recordedAt >= :dayStart', { dayStart })
      .orderBy('p.userId')
      .addOrderBy('p.recordedAt', 'DESC')
      .getMany();
    for (const p of rows) {
      const v = want.get(p.userId)!;
      // Tracker nuqtasidan ESKI telefon nuqtasi zaxira emas.
      if (v.lastFixAt && p.recordedAt <= v.lastFixAt) continue;
      result.set(v.id, { lat: p.lat, lng: p.lng, recordedAt: p.recordedAt.toISOString() });
    }
    return result;
  }




  // ── Haydovchining o'zi (web va telefon bir xil) ──────────────────

  /**
   * Haydovchining joyini hozir ishlayotgan mashina trackeri beryaptimi —
   * bersa telefon kuzatuvi to'xtaydi (`vehicleCoversDriver`).
   */
  async coversDriver(companyId: string, driverId: string, now = new Date()): Promise<boolean> {
    const open = await this.assignmentRepo.findOne({
      where: { companyId, driverId, endedAt: IsNull() },
      relations: { vehicle: true },
    });
    if (!open?.vehicle) return false;
    const tracker = await this.trackerRepo.findOne({
      where: { vehicleId: open.vehicleId, removedAt: IsNull() },
      select: ['id', 'uniqueId'],
    });
    return vehicleCoversDriver(
      { trackerId: tracker?.uniqueId ?? null, lastFixAt: open.vehicle.lastFixAt },
      now,
    );
  }





  /**
   * Bir soatdan beri oflayn trackerlar — boshqaruvchilarga xabar (bitta
   * jimlikka bitta, kalit `offline_since` bilan). Sutkadan eski jimlik
   * yangi xabar bermaydi: u allaqachon aytilgan yoki tracker yechilgan.
   * Barcha korxonalar bo'yicha (scheduler).
   */
  async notifyOfflineTrackers(now = new Date()): Promise<number> {
    const rows = await this.trackerRepo.find({
      where: {
        removedAt: IsNull(),
        offlineSince: Between(
          new Date(now.getTime() - 24 * 3600_000),
          new Date(now.getTime() - OFFLINE_NOTIFY_AFTER_MS),
        ),
        vehicle: { archivedAt: IsNull() },
      },
      relations: { vehicle: true },
    });
    for (const t of rows) {
      if (!t.vehicle || !t.offlineSince) continue;
      const minutes = Math.round((now.getTime() - t.offlineSince.getTime()) / 60_000);
      await this.notifier.offline(t.companyId, t.vehicle, t.id, t.offlineSince, minutes);
    }
    return rows.length;
  }

  /** Mashinaning bir kunlik yo'li (Toshkent biznes kuni). */
  async history(id: string, date: string) {
    const companyId = this.tenant.requireCompanyId();
    const from = businessDayEdge(date, 'start');
    const to = businessDayEdge(date, 'end');
    if (!from || !to) throw new BadRequestException("Sana noto'g'ri");
    const vehicle = await this.vehicleRepo.findOne({
      where: { id, companyId },
      select: ['id', 'name', 'plateNumber'],
    });
    if (!vehicle) throw new NotFoundException('Mashina topilmadi');
    const points = await this.pointRepo.find({
      where: { companyId, vehicleId: id, recordedAt: Between(from, to) },
      order: { recordedAt: 'ASC' },
      select: ['lat', 'lng', 'speed', 'course', 'ignition', 'recordedAt'],
    });
    const events = await this.eventRepo.find({
      where: { companyId, vehicleId: id, occurredAt: Between(from, to) },
      order: { occurredAt: 'ASC' },
    });
    // Shu kunga tegadigan haydash oraliqlari — yo'l kim qancha yurgani bo'yicha bo'linadi.
    const spans = await this.assignmentRepo.find({
      where: [
        { companyId, vehicleId: id, startedAt: LessThanOrEqual(to), endedAt: IsNull() },
        { companyId, vehicleId: id, startedAt: LessThanOrEqual(to), endedAt: MoreThan(from) },
      ],
      relations: { driver: true },
      order: { startedAt: 'ASC' },
    });
    const engineCommands = await this.engine.dayCommands(companyId, id, from, to);
    const rules = await this.rulesFor(companyId);
    const split = splitRouteByDrivers(points, spans, from, to);
    const stops = findStops(points);
    const names = new Map(spans.map((a) => [a.driverId, a.driver?.fullName ?? '']));
    return {
      vehicle: { id: vehicle.id, name: vehicle.name, plateNumber: vehicle.plateNumber },
      drivers: split.segments.map((seg) => ({
        driverId: seg.driverId,
        driverName: names.get(seg.driverId) ?? '',
        from: seg.from.toISOString(),
        to: seg.to?.toISOString() ?? null,
        distanceKm: seg.distanceKm,
        // Iz: qanday olingan (o'zi / so'rov / rahbar), joy tekshiruvi va
        // haydovchi o'zi topshirgan bo'lsa — qayerda (bazadan masofa).
        source: seg.span.source,
        startCheck: seg.span.startCheck,
        startDistanceM: seg.span.startDistanceM,
        endSource: seg.span.endSource,
        endAwayM: seg.span.endAwayM,
        endLat: seg.span.endLat,
        endLng: seg.span.endLng,
      })),
      unassignedKm: split.unassignedKm,
      // Yurgan / salt turgan / dvigatel vaqti (daqiqa) va to'xtashlar — nuqtalardan.
      stats: drivingStats(points),
      trips: findTrips(points, stops).map((tr) => ({
        from: tr.from.toISOString(),
        to: tr.to.toISOString(),
        distanceKm: tr.distanceKm,
        maxSpeedKmh: tr.maxSpeedKmh,
      })),
      stops: stops.map((st) => ({
        from: st.from.toISOString(),
        to: st.to.toISOString(),
        minutes: st.minutes,
        lat: st.lat,
        lng: st.lng,
        engineOn: st.engineOn,
      })),
      events: events.map((e) => ({
        kind: e.kind,
        at: e.occurredAt.toISOString(),
        lat: e.lat,
        lng: e.lng,
        speed: e.speed,
        // Hudud hodisasida — hudud nomi (o'sha paytdagi).
        detail: e.detail,
      })),
      // Dvigatel bloklash / yoqish urinishlari (kim, nega, natija) — xronologiyada.
      engineCommands,
      date,
      // Yo'l rangi: shundan tez — qizil (qoida o'chiq bo'lsa ekran 90 ni oladi).
      speedLimitKmh: rules.speedLimit.enabled ? rules.speedLimit.kmh : null,
      // Tracker aniqligi bermaydi — GPS moduli, telefon taxminidan aniq.
      distanceKm: trackDistanceKm(points.map((p) => ({ ...p, accuracy: null }))),
      firstAt: points[0]?.recordedAt.toISOString() ?? null,
      lastAt: points.at(-1)?.recordedAt.toISOString() ?? null,
      // Tezlik (m/s) va yo'nalish — yo'lni qayta o'ynatishda «14:20 · 42 km/soat».
      points: points.map((p) => ({
        lat: p.lat,
        lng: p.lng,
        accuracy: null,
        speed: p.speed,
        course: p.course,
        recordedAt: p.recordedAt.toISOString(),
      })),
    };
  }

  async purgeExpired(): Promise<number> {
    const cutoff = new Date(Date.now() - DRIVER_TRACK_RETENTION_DAYS * 86_400_000);
    const res = await this.pointRepo.delete({ recordedAt: LessThan(cutoff) });
    // Hodisalar kam va DALIL (masalan «quvvat uzildi») — nuqtalardan uzoqroq.
    const eventCutoff = new Date(Date.now() - VEHICLE_EVENT_RETENTION_DAYS * 86_400_000);
    const ev = await this.eventRepo.delete({ occurredAt: LessThan(eventCutoff) });
    return (res.affected ?? 0) + (ev.affected ?? 0);
  }

  // ── Yordamchilar ────────────────────────────────────────────────

  private clean(input: VehicleInput) {
    const name = String(input.name ?? '').trim().slice(0, 80);
    if (!name) throw new BadRequestException('Mashina nomini kiriting');
    const plate = String(input.plateNumber ?? '')
      .replace(/\s+/g, '')
      .toUpperCase()
      .slice(0, 20);
    return { name, plateNumber: plate || null };
  }

  private async findView(id: string) {
    const v = await this.vehicleRepo.findOne({ where: { id } });
    if (!v) throw new NotFoundException('Mashina topilmadi');
    await this.applyMotionSince([v]);
    const [open, trackers, engine, defaults] = await Promise.all([
      this.openAssignments(v.companyId, [v.id]),
      this.openTrackers(v.companyId, [v.id]),
      this.engine.engineFor(v.companyId, v.id),
      this.defaultDrivers(v.companyId, [v]),
    ]);
    const faults = await vehicleFaults(this.dataSource.manager, v.companyId);
    return {
      ...this.toView(v, open.get(v.id) ?? null, trackers.get(v.id) ?? null, defaults),
      engine,
      faults: faults.get(v.id) ?? [],
    };
  }

  /** Mashinalarga hozir o'rnatilgan trackerlar. */
  private async openTrackers(companyId: string, vehicleIds: string[]) {
    if (vehicleIds.length === 0) return new Map<string, VehicleTracker>();
    const rows = await this.trackerRepo.find({
      where: { companyId, vehicleId: In(vehicleIds), removedAt: IsNull() },
    });
    return new Map(rows.map((t) => [t.vehicleId, t]));
  }

  /** Mashinalarning OCHIQ haydash qatorlari (haydovchisi bilan). */
  private async openAssignments(companyId: string, vehicleIds: string[]) {
    if (vehicleIds.length === 0) return new Map<string, VehicleAssignment>();
    const rows = await this.assignmentRepo.find({
      where: { companyId, vehicleId: In(vehicleIds), endedAt: IsNull() },
      relations: { driver: true },
    });
    return new Map(rows.map((a) => [a.vehicleId, a]));
  }

  /** Doimiy haydovchilar ismi (bitta so'rov). */
  private async defaultDrivers(companyId: string, vehicles: Vehicle[]) {
    const ids = [...new Set(vehicles.map((v) => v.defaultDriverId).filter((x): x is string => Boolean(x)))];
    if (ids.length === 0) return new Map<string, User>();
    const rows = await this.userRepo.find({ where: { companyId, id: In(ids) }, select: ['id', 'fullName', 'phone'] });
    return new Map(rows.map((u) => [u.id, u]));
  }

  private toView(
    v: Vehicle,
    open: VehicleAssignment | null,
    tracker: VehicleTracker | null,
    defaults: Map<string, User> = new Map(),
  ) {
    const def = v.defaultDriverId ? defaults.get(v.defaultDriverId) : null;
    return {
      id: v.id,
      name: v.name,
      plateNumber: v.plateNumber,
      archivedAt: v.archivedAt?.toISOString() ?? null,
      // Bo'sh — trackersiz mashina (oddiy holat, «diqqat» emas).
      tracker: tracker
        ? {
            uniqueId: tracker.uniqueId,
            simPhone: tracker.simPhone,
            installedAt: tracker.installedAt.toISOString(),
            lastMessageAt: tracker.lastMessageAt?.toISOString() ?? null,
            offlineSince: tracker.offlineSince?.toISOString() ?? null,
            powerCutAt: tracker.powerCutAt?.toISOString() ?? null,
            batteryLevel: tracker.batteryLevel,
          }
        : null,
      // Hozir haydayotgan odam — jurnalning ochiq qatoridan, qachondan beri bilan.
      driver: open?.driver
        ? {
            id: open.driver.id,
            fullName: open.driver.fullName,
            avatarUrl: open.driver.avatarUrl,
            phone: open.driver.phone,
            since: open.startedAt.toISOString(),
            // Qanday olindi va (rahbar biriktirgan bo'lsa) nega.
            source: open.source,
            reason: open.reason,
          }
        : null,
      // Odatiy egasi — kim HOZIR haydayotgani emas (`driver`).
      defaultDriver: def ? { id: def.id, fullName: def.fullName } : null,
      keepsOvernight: v.keepsOvernight,
      last:
        v.lastFixAt && v.lastLat != null && v.lastLng != null
          ? {
              lat: v.lastLat,
              lng: v.lastLng,
              speed: v.lastSpeed,
              course: v.lastCourse,
              ignition: v.lastIgnition,
              recordedAt: v.lastFixAt.toISOString(),
            }
          : null,
      // Holat qachondan — oxirgi signal emas (to'xtab turgan mashina ham
      // yangi nuqta yuboradi; aks holda ro'yxat «hozir» deb yolg'on aytardi).
      motionSince: v.motionSince?.toISOString() ?? null,
    };
  }

}
