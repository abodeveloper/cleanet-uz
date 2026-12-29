import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { startDriverDuty } from './driver-duty';
import { ROUTE_DAY_START_MINUTES } from '../../common/utils/time-window.util';
import { InjectRepository } from '@nestjs/typeorm';
import {
  DataSource,
  EntityManager,
  In,
  IsNull,
  LessThan,
  MoreThan,
  Repository,
} from 'typeorm';
import { UserRole } from '../../common/enums';
import { resolveVehicleRules } from '../../common/settings/vehicle-rules';
import { TenantService } from '../../common/services/tenant.service';
import { businessDayEdge } from '../../common/utils/date-range.util';
import { businessDayKeyOf } from '../../common/utils/business-time.util';
import { Company } from '../../entities/company.entity';
import { User } from '../../entities/user.entity';
import { VehicleAssignment } from '../../entities/vehicle-assignment.entity';
import { VehicleHandoverRequest } from '../../entities/vehicle-handover-request.entity';
import { VehicleTracker } from '../../entities/vehicle-tracker.entity';
import { Vehicle } from '../../entities/vehicle.entity';
import { NotificationRecipientsService } from '../notifications/notification-recipients.service';
import { OrderQueryService } from '../orders/order-query.service';
import {
  ASSIGN_REASON_MAX,
  canDecideRequest,
  closesAtDayEnd,
  leaveBlock,
  managerAssignBlock,
  pickDecision,
  PRESENCE_MAX_ACCURACY_M,
  presenceCheck,
  releasedAway,
  requestApprovers,
  trackerIsStale,
  type AssignmentSource,
  type PickBlock,
} from './vehicle-assignment-rules';
import { VehicleNotifier } from './vehicle-notifier.service';
import { closeOpenVehicleShift, type ShiftEnd, carpetsInVan } from './vehicle-shift';
import { VehicleZoneService } from './vehicle-zone.service';
import { brokenVehicleIds, leaveBrokenVehicle } from './vehicle-fault.query';
import { shouldAskVehicle, suggestVehicleId } from './vehicle-tracking-rules';

export interface DriverLocation {
  lat?: number | null;
  lng?: number | null;
  accuracy?: number | null;
}

type VehicleRef = { id: string; name: string; plateNumber: string | null };

/** Natija — ekran nima bo'lganini aniq aytsin (to'sildi bo'lsa — nega). */
export type PickOutcome =
  | { status: 'taken' | 'released' | 'requested' }
  | {
      status: 'blocked';
      block: PickBlock;
      distanceM: number | null;
      holderName: string | null;
      defaultDriverName: string | null;
      /** `roadOrders` da — yo'ldagi buyurtmalar soni. */
      roadOrders?: number;
    };

const ROAD_ORDERS_MESSAGE = (n: number) =>
  `Yo‘lda ${n} ta buyurtmangiz bor — gilam shu mashinada. Avval ularni yakunlang.`;
const BROKEN_MESSAGE =
  'Mashina buzilgan. Avval «Mashinalar» sahifasida «Tuzaldi» ni bosing.';

/**
 * Mashina ↔ haydovchi: kim qaysi mashinani, qanday (o'zi / so'rov /
 * rahbar) va qachon oladi. Qoidalar sof — `vehicle-assignment-rules.ts`.
 * Navbat jurnali — `vehicle_assignments` (bir mashinada va bir haydovchida
 * bitta ochiq qator), so'rovlar — `vehicle_handover_requests`.
 */
@Injectable()
export class VehicleAssignmentService {
  private readonly logger = new Logger(VehicleAssignmentService.name);

  constructor(
    @InjectRepository(Vehicle)
    private readonly vehicleRepo: Repository<Vehicle>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    @InjectRepository(VehicleAssignment)
    private readonly assignmentRepo: Repository<VehicleAssignment>,
    @InjectRepository(VehicleHandoverRequest)
    private readonly requestRepo: Repository<VehicleHandoverRequest>,
    @InjectRepository(VehicleTracker)
    private readonly trackerRepo: Repository<VehicleTracker>,
    @InjectRepository(Company)
    private readonly companyRepo: Repository<Company>,
    private readonly dataSource: DataSource,
    private readonly tenant: TenantService,
    private readonly notifier: VehicleNotifier,
    private readonly recipients: NotificationRecipientsService,
    private readonly orderQuery: OrderQueryService,
    private readonly zones: VehicleZoneService,
  ) {}

  // ── Haydovchining o'zi ──────────────────────────────────────────

  /** «Bugun qaysi mashinadasiz?» va «Mashinam» — holat, ro'yxat, so'rovlar. */
  async mine(userId: string) {
    const companyId = this.tenant.requireCompanyId();
    const now = new Date();
    const [vehicles, user, last, settings] = await Promise.all([
      this.vehicleRepo.find({
        where: { companyId, archivedAt: IsNull() },
        order: { name: 'ASC' },
      }),
      this.userRepo.findOne({
        where: { id: userId, companyId },
        select: ['id', 'vehicleAnsweredOn'],
      }),
      this.assignmentRepo.findOne({
        where: { companyId, driverId: userId },
        order: { startedAt: 'DESC' },
      }),
      this.rules(companyId),
    ]);
    const ids = vehicles.map((v) => v.id);
    const [broken, open, trackers, names] = await Promise.all([
      brokenVehicleIds(this.dataSource.manager, companyId),
      this.openAssignments(companyId, ids),
      this.trackedVehicleIds(companyId, ids),
      this.userNames(
        companyId,
        vehicles.map((v) => v.defaultDriverId),
      ),
    ]);
    const mineOpen =
      [...open.values()].find((a) => a.driverId === userId) ?? null;
    const mineVehicle = mineOpen
      ? vehicles.find((v) => v.id === mineOpen.vehicleId)
      : null;
    const myDefault =
      vehicles.find((v) => v.defaultDriverId === userId) ?? null;

    // So'rovlar: men yuborgan (bittasi) va menga kelgan (men haydayotgan
    // yoki doimiy haydovchisi bo'lgan mashinaga).
    const pending = ids.length
      ? await this.requestRepo.find({
          where: {
            companyId,
            vehicleId: In(ids),
            status: 'pending',
            expiresAt: MoreThan(now),
          },
          relations: { requester: true },
          order: { createdAt: 'ASC' },
        })
      : [];
    const vehicleById = new Map(vehicles.map((v) => [v.id, v]));
    const outgoing = pending.find((r) => r.requesterId === userId) ?? null;
    const incoming = pending.filter((r) => {
      const v = vehicleById.get(r.vehicleId);
      return (
        r.requesterId !== userId &&
        (open.get(r.vehicleId)?.driverId === userId ||
          v?.defaultDriverId === userId)
      );
    });
    const roadOrders = incoming.length
      ? (await this.orderQuery.driverRoadOrders(userId)).length
      : 0;

    return {
      ask: shouldAskVehicle({
        vehicleCount: vehicles.length,
        hasOpenAssignment: Boolean(mineOpen),
        answeredOn: user?.vehicleAnsweredOn ?? null,
        today: businessDayKeyOf(now),
      }),
      current:
        mineOpen && mineVehicle
          ? {
              vehicleId: mineVehicle.id,
              name: mineVehicle.name,
              plateNumber: mineVehicle.plateNumber,
              since: mineOpen.startedAt.toISOString(),
              keepsOvernight: mineVehicle.keepsOvernight,
              /** Tracker oxirgi joyi — haydovchi o‘z xaritasida «men» uchun. */
              last:
                mineVehicle.lastFixAt &&
                mineVehicle.lastLat != null &&
                mineVehicle.lastLng != null
                  ? {
                      lat: mineVehicle.lastLat,
                      lng: mineVehicle.lastLng,
                      speed: mineVehicle.lastSpeed,
                      course: mineVehicle.lastCourse,
                      ignition: mineVehicle.lastIgnition,
                      recordedAt: mineVehicle.lastFixAt.toISOString(),
                    }
                  : null,
              /** Trackeri bormi — joy yo‘q sababini ajratish uchun. */
              hasTracker: trackers.has(mineVehicle.id),
            }
          : null,
      // Doimiy mashinasi — birinchi taklif; bo'lmasa oxirgi haydagani.
      suggestedId: myDefault?.id ?? suggestVehicleId(last, ids),
      presenceRadiusM: settings.assignment.presenceRadiusM,
      vehicles: vehicles.map((v) => {
        const a = open.get(v.id);
        const holder =
          a && a.driverId !== userId
            ? { id: a.driverId, name: a.driver?.fullName ?? '' }
            : null;
        return {
          id: v.id,
          name: v.name,
          plateNumber: v.plateNumber,
          holder,
          // Eski mijozlar uchun (`takenBy`) — kimda.
          takenBy: holder?.name ?? null,
          defaultDriver:
            v.defaultDriverId && v.defaultDriverId !== userId
              ? {
                  id: v.defaultDriverId,
                  name: names.get(v.defaultDriverId) ?? '',
                }
              : null,
          mine: v.defaultDriverId === userId,
          broken: broken.has(v.id),
          // Joy tekshiriladimi — ekran oldindan joy so'raydi.
          checksPresence:
            settings.assignment.presenceRadiusM > 0 &&
            trackers.has(v.id) &&
            v.lastLat != null,
        };
      }),
      outgoing: outgoing
        ? this.requestView(outgoing, vehicleById.get(outgoing.vehicleId)!, 0)
        : null,
      incoming: incoming.map((r) =>
        this.requestView(r, vehicleById.get(r.vehicleId)!, roadOrders),
      ),
    };
  }

  /**
   * Haydovchi mashinani o'zi oladi (yoki `null` — «Mashinasiz»). Qoida
   * ruxsat bermasa hech narsa o'zgarmaydi va SABAB qaytadi — ekran
   * «So'rov yuborish» ni taklif qiladi. Xato emas (200): eski mijoz ham
   * ro'yxatni yangilab, mashina olinmaganini ko'radi.
   */
  async take(
    userId: string,
    vehicleId: string | null,
    location: DriverLocation,
  ) {
    const companyId = this.tenant.requireCompanyId();
    // Hozirgi mashinani qoldirib ketish (mashinasiz yoki boshqasiga) — yo'ldagi
    // buyurtma bilan emas: gilam shu mashinada qoladi.
    const leaving = await this.leaveCheck(companyId, userId, vehicleId);
    if (leaving) return { outcome: leaving, ...(await this.mine(userId)) };
    if (!vehicleId) {
      await this.dataSource.transaction(async (m) => {
        await this.closeOwnShift(m, companyId, userId, location);
        await leaveBrokenVehicle(m, companyId, userId, null);
        await this.markAnswered(m, companyId, userId);
      });
      return {
        outcome: { status: 'released' } as PickOutcome,
        ...(await this.mine(userId)),
      };
    }
    const settings = await this.rules(companyId);
    let outcome: PickOutcome = { status: 'taken' };
    await this.dataSource.transaction(async (m) => {
      const vehicle = await this.lockVehicle(m, companyId, vehicleId);
      const holder = await m.findOne(VehicleAssignment, {
        where: { vehicleId, endedAt: IsNull() },
        relations: { driver: true },
      });
      if (holder?.driverId === userId) return;
      const presence = presenceCheck({
        radiusM: settings.assignment.presenceRadiusM,
        vehicle: await this.trackerPosition(m, vehicle),
        driver: toPoint(location),
      });
      const decision = pickDecision({
        requesterId: userId,
        holderId: holder?.driverId ?? null,
        defaultDriverId: vehicle.defaultDriverId,
        presence: presence.status,
        broken: (await brokenVehicleIds(m, companyId)).has(vehicleId),
      });
      if (!decision.take) {
        outcome = {
          status: 'blocked',
          block: decision.block,
          distanceM: presence.distanceM,
          holderName: holder?.driver?.fullName ?? null,
          defaultDriverName: vehicle.defaultDriverId
            ? ((
                await m.findOne(User, {
                  where: { id: vehicle.defaultDriverId },
                  select: ['id', 'fullName'],
                })
              )?.fullName ?? null)
            : null,
        };
        return;
      }
      // Eski mashinamni qoldirdim — qayerda qoldirganim izda qolsin.
      await this.closeOwnShift(m, companyId, userId, location);
      await this.assignInTx(m, companyId, vehicle, userId, userId, {
        source: 'self',
        check: presence,
      });
      // Mashinani o'zi oldi — ish boshladi (davomat/tugma kutilmaydi).
      await startDriverDuty(m, companyId, userId, new Date(), 'vehicle');
      await this.markAnswered(m, companyId, userId);
      // Mashina meniki bo'ldi — boshqa mashinaga yuborgan so'rovim ma'nosiz.
      await m.update(
        VehicleHandoverRequest,
        { requesterId: userId, status: 'pending' },
        { status: 'superseded', decidedAt: new Date() },
      );
    });
    return { outcome, ...(await this.mine(userId)) };
  }

  /**
   * Band yoki «begona» mashinaga so'rov (yoki joyi tasdiqlanmagan haydovchi
   * — qarorni odam beradi). Bir haydovchida bitta ochiq so'rov: yangisi
   * eskisini almashtiradi. Tasdiqlovchilarga xabar — commitdan keyin.
   */
  async request(
    userId: string,
    vehicleId: string,
    location: DriverLocation,
    note: string | null,
  ) {
    const companyId = this.tenant.requireCompanyId();
    const leaving = await this.leaveCheck(companyId, userId, vehicleId);
    if (leaving)
      throw new BadRequestException(
        ROAD_ORDERS_MESSAGE(leaving.roadOrders ?? 0),
      );
    const settings = await this.rules(companyId);
    const created = await this.dataSource.transaction(async (m) => {
      const vehicle = await this.lockVehicle(m, companyId, vehicleId);
      const holder = await m.findOne(VehicleAssignment, {
        where: { vehicleId, endedAt: IsNull() },
      });
      if (holder?.driverId === userId)
        throw new BadRequestException('Bu mashina allaqachon sizda');
      const presence = presenceCheck({
        radiusM: settings.assignment.presenceRadiusM,
        vehicle: await this.trackerPosition(m, vehicle),
        driver: toPoint(location),
      });
      const decision = pickDecision({
        requesterId: userId,
        holderId: holder?.driverId ?? null,
        defaultDriverId: vehicle.defaultDriverId,
        presence: presence.status,
      });
      if ((await brokenVehicleIds(m, companyId)).has(vehicleId))
        throw new BadRequestException(BROKEN_MESSAGE);
      // O'zi olsa bo'ladigan mashinaga so'rov shart emas — ekran bunday holatda
      // «Olish» ni ko'rsatadi; eski so'rov qoldig'i bo'lmasin.
      if (decision.take)
        throw new BadRequestException(
          'Bu mashinani so‘rovsiz olishingiz mumkin',
        );
      await m.update(
        VehicleHandoverRequest,
        { requesterId: userId, status: 'pending' },
        { status: 'superseded', decidedAt: new Date() },
      );
      const row = await m.save(
        m.create(VehicleHandoverRequest, {
          companyId,
          vehicleId,
          requesterId: userId,
          holderId: holder?.driverId ?? null,
          status: 'pending',
          block: decision.block,
          presence: presence.status,
          distanceM: presence.distanceM,
          note: cleanNote(note),
          expiresAt: new Date(
            Date.now() + settings.assignment.requestTtlMin * 60_000,
          ),
        }),
      );
      await this.markAnswered(m, companyId, userId);
      return { row, vehicle, holderId: holder?.driverId ?? null };
    });
    try {
      const approvers = requestApprovers({
        requesterId: userId,
        holderId: created.holderId,
        defaultDriverId: created.vehicle.defaultDriverId,
        managerIds: await this.recipients.vehicleManagers(companyId),
      });
      await this.notifier.handoverRequested(
        companyId,
        ref(created.vehicle),
        created.row,
        approvers,
      );
    } catch (err) {
      this.logger.error(`So'rov xabari yuborilmadi: ${String(err)}`);
    }
    return {
      outcome: { status: 'requested' } as PickOutcome,
      ...(await this.mine(userId)),
    };
  }

  /**
   * «Mashinani topshirdim». Yo'ldagi buyurtma bilan — YO'Q (gilam mashinada).
   * Topshirish joyi yoziladi (tracker, bo'lmasa telefon); bazadan tashqarida
   * topshirilsa rahbarga xabar — mashina keyin «bo'sh» ko'rinib, uni hech
   * kim so'ramasdan oladi, shuning uchun qayerda qolgani bilinsin.
   */
  async release(userId: string, location: DriverLocation = {}) {
    const companyId = this.tenant.requireCompanyId();
    const open = await this.assignmentRepo.findOne({
      where: { companyId, driverId: userId, endedAt: IsNull() },
      relations: { vehicle: true },
    });
    if (!open?.vehicle) return this.mine(userId);
    const road = (await this.orderQuery.driverRoadOrders(userId)).length;
    const broken = (
      await brokenVehicleIds(this.dataSource.manager, companyId)
    ).has(open.vehicleId);
    if (leaveBlock({ holdsVehicle: true, roadOrders: road, broken }))
      throw new BadRequestException(ROAD_ORDERS_MESSAGE(road));
    const vehicle = open.vehicle;
    const end = await this.shiftEnd(companyId, vehicle, location);
    await closeOpenVehicleShift(
      this.assignmentRepo.manager,
      companyId,
      userId,
      new Date(),
      userId,
      'explicit',
      end,
    );
    if (
      releasedAway({
        awayM: end.endAwayM,
        keepsOvernight: vehicle.keepsOvernight,
      })
    ) {
      await this.notifier
        .releasedAway(companyId, ref(vehicle), userId, end.endAwayM!)
        .catch((err) =>
          this.logger.error(`Topshirish xabari yiqildi: ${String(err)}`),
        );
    }
    return this.mine(userId);
  }

  async cancelRequest(userId: string, id: string) {
    const companyId = this.tenant.requireCompanyId();
    const res = await this.requestRepo.update(
      { id, companyId, requesterId: userId, status: 'pending' },
      { status: 'cancelled', decidedAt: new Date(), decidedById: userId },
    );
    if (!res.affected)
      throw new NotFoundException(
        'So‘rov topilmadi yoki allaqachon hal qilingan',
      );
    return this.mine(userId);
  }

  // ── Qaror: «Berdim» / «Rad etish» ───────────────────────────────

  /**
   * So'rov bo'yicha qaror. Huquq QAROR paytida tekshiriladi (mashina so'rovdan
   * keyin boshqa odamga o'tgan bo'lishi mumkin). Tasdiqda yo'ldagi buyurtmasi
   * bor haydovchidan olish — alohida rozilik bilan.
   */
  async decide(
    user: { userId: string; role: string },
    id: string,
    input: {
      approve: boolean;
      note?: string | null;
      confirmRoadOrders?: boolean;
    },
  ) {
    const companyId = this.tenant.requireCompanyId();
    const isManager = (
      await this.recipients.vehicleManagers(companyId)
    ).includes(user.userId);
    let notify: (() => Promise<void>) | null = null;
    await this.dataSource.transaction(async (m) => {
      const req = await m.findOne(VehicleHandoverRequest, {
        where: { id, companyId },
        lock: { mode: 'pessimistic_write' },
      });
      if (!req) throw new NotFoundException('So‘rov topilmadi');
      if (req.status !== 'pending')
        throw new BadRequestException('So‘rov allaqachon hal qilingan');
      if (req.expiresAt <= new Date()) {
        await m.update(
          VehicleHandoverRequest,
          { id },
          { status: 'expired', decidedAt: new Date() },
        );
        throw new BadRequestException('So‘rov muddati o‘tgan');
      }
      const vehicle = await this.lockVehicle(m, companyId, req.vehicleId);
      const holder = await m.findOne(VehicleAssignment, {
        where: { vehicleId: vehicle.id, endedAt: IsNull() },
      });
      if (
        !canDecideRequest({
          userId: user.userId,
          isManager,
          requesterId: req.requesterId,
          holderId: holder?.driverId ?? null,
          defaultDriverId: vehicle.defaultDriverId,
        })
      ) {
        throw new ForbiddenException('Bu so‘rov bo‘yicha qaror bera olmaysiz');
      }
      const now = new Date();
      const decision = {
        decidedAt: now,
        decidedById: user.userId,
        decisionNote: cleanNote(input.note),
      };
      if (!input.approve) {
        await m.update(
          VehicleHandoverRequest,
          { id },
          { status: 'rejected', ...decision },
        );
        notify = () =>
          this.notifier.handoverDecided(
            companyId,
            ref(vehicle),
            req.requesterId,
            'rejected',
            user.userId,
            decision.decisionNote,
          );
        return;
      }
      const displacedId =
        holder && holder.driverId !== req.requesterId ? holder.driverId : null;
      if (displacedId) {
        const road = (await this.orderQuery.driverRoadOrders(displacedId))
          .length;
        if (road > 0 && !input.confirmRoadOrders) {
          throw new ConflictException(
            `Haydovchida yo‘lda ${road} ta buyurtma bor — gilam mashinada qolishi mumkin. Tasdiqlab qayta yuboring.`,
          );
        }
      }
      await this.assignInTx(
        m,
        companyId,
        vehicle,
        req.requesterId,
        user.userId,
        {
          source: 'request',
          check: { status: req.presence, distanceM: req.distanceM },
        },
      );
      // So'rovni haydovchining o'zi yuborgan — mashina unga o'tdi, ish boshladi.
      await startDriverDuty(m, companyId, req.requesterId, now, 'vehicle');
      await m.update(
        VehicleHandoverRequest,
        { id },
        { status: 'approved', ...decision },
      );
      // Bitta mashinaga boshqa so'rovlar — endi ma'nosiz.
      const others = await this.supersedePending(m, vehicle.id, now);
      notify = async () => {
        await this.notifier.handoverDecided(
          companyId,
          ref(vehicle),
          req.requesterId,
          'approved',
          user.userId,
          null,
        );
        for (const o of others) {
          await this.notifier.handoverDecided(
            companyId,
            ref(vehicle),
            o,
            'rejected',
            user.userId,
            null,
          );
        }
        // Mashinasini boshqa odam oldi — u o'zi «Berdim» demagan bo'lsa xabar.
        if (displacedId && displacedId !== user.userId) {
          await this.notifyTaken(
            companyId,
            ref(vehicle),
            displacedId,
            req.requesterId,
            user.userId,
            null,
          );
        }
      };
    });
    await (notify as (() => Promise<void>) | null)?.().catch((err) =>
      this.logger.error(`So'rov qarori xabari yiqildi: ${String(err)}`),
    );
    return { ok: true };
  }

  /** Mashina sahifasi (rahbar): shu mashinaga ochiq so'rovlar. */
  async vehicleRequests(vehicleId: string) {
    const companyId = this.tenant.requireCompanyId();
    const vehicle = await this.vehicleRepo.findOne({
      where: { id: vehicleId, companyId },
    });
    if (!vehicle) throw new NotFoundException('Mashina topilmadi');
    const rows = await this.requestRepo.find({
      where: {
        companyId,
        vehicleId,
        status: 'pending',
        expiresAt: MoreThan(new Date()),
      },
      relations: { requester: true },
      order: { createdAt: 'ASC' },
    });
    const holder = await this.assignmentRepo.findOne({
      where: { vehicleId, endedAt: IsNull() },
    });
    const road =
      holder && rows.length
        ? (await this.orderQuery.driverRoadOrders(holder.driverId)).length
        : 0;
    return rows.map((r) =>
      this.requestView(
        r,
        vehicle,
        r.requesterId === holder?.driverId ? 0 : road,
      ),
    );
  }

  // ── Rahbar ──────────────────────────────────────────────────────

  /**
   * Rahbar / menejer biriktiradi yoki bo'shatadi (`driverId = null`).
   * Sabab majburiy; yo'ldagi buyurtmasi bor haydovchidan olish — alohida
   * rozilik (`confirmRoadOrders`). Ikkala haydovchiga ham xabar.
   */
  async managerAssign(
    vehicleId: string,
    input: {
      driverId: string | null;
      reason?: string | null;
      confirmRoadOrders?: boolean;
    },
    actorId: string,
  ) {
    const companyId = this.tenant.requireCompanyId();
    const reason = (input.reason ?? '').trim().slice(0, ASSIGN_REASON_MAX);
    const current = await this.assignmentRepo.findOne({
      where: { vehicleId, companyId, endedAt: IsNull() },
    });
    if (current?.driverId === input.driverId) return { ok: true };
    const displacedId = current?.driverId ?? null;
    const road = displacedId
      ? (await this.orderQuery.driverRoadOrders(displacedId)).length
      : 0;
    const block = managerAssignBlock({
      reason,
      displacedRoadOrders: road,
      confirmRoadOrders: Boolean(input.confirmRoadOrders),
    });
    if (block === 'reason') throw new BadRequestException('Sababni yozing');
    if (block === 'roadOrders') {
      throw new ConflictException(
        `Haydovchida yo‘lda ${road} ta buyurtma bor — gilam mashinada qolishi mumkin. Tasdiqlab qayta yuboring.`,
      );
    }
    let vehicle!: Vehicle;
    let superseded: string[] = [];
    await this.dataSource.transaction(async (m) => {
      vehicle = await this.lockVehicle(m, companyId, vehicleId);
      if (input.driverId) {
        await this.assignInTx(m, companyId, vehicle, input.driverId, actorId, {
          source: 'manager',
          reason,
        });
      } else {
        await m.update(
          VehicleAssignment,
          { vehicleId, endedAt: IsNull() },
          { endedAt: new Date(), endedById: actorId, endReason: reason },
        );
      }
      superseded = await this.supersedePending(
        m,
        vehicleId,
        new Date(),
        input.driverId,
      );
    });
    try {
      if (input.driverId && input.driverId !== actorId) {
        await this.notifier.assignedByManager(
          companyId,
          ref(vehicle),
          input.driverId,
          actorId,
          reason,
        );
      }
      if (displacedId && displacedId !== actorId) {
        await this.notifyTaken(
          companyId,
          ref(vehicle),
          displacedId,
          input.driverId,
          actorId,
          reason,
        );
      }
      for (const r of superseded) {
        await this.notifier.handoverDecided(
          companyId,
          ref(vehicle),
          r,
          'rejected',
          actorId,
          reason,
        );
      }
    } catch (err) {
      this.logger.error(`Biriktirish xabari yiqildi: ${String(err)}`);
    }
    return { ok: true };
  }

  /** Doimiy haydovchi va «kechasi haydovchida qoladi» — mashina sozlamasi. */
  async updateDefaults(
    vehicleId: string,
    input: { defaultDriverId?: string | null; keepsOvernight?: boolean },
  ) {
    const companyId = this.tenant.requireCompanyId();
    const vehicle = await this.vehicleRepo.findOne({
      where: { id: vehicleId, companyId, archivedAt: IsNull() },
    });
    if (!vehicle) throw new NotFoundException('Mashina topilmadi');
    const patch: Partial<Vehicle> = {};
    if (input.defaultDriverId !== undefined) {
      if (input.defaultDriverId) {
        const driver = await this.userRepo.findOne({
          where: {
            id: input.defaultDriverId,
            companyId,
            role: UserRole.DRIVER,
            isActive: true,
          },
          select: ['id'],
        });
        if (!driver) throw new BadRequestException('Haydovchi topilmadi');
        // Bir haydovchi — bitta doimiy mashina: «ertalab qaysi biri meniki?» noaniq bo'lmasin.
        await this.vehicleRepo.update(
          { companyId, defaultDriverId: input.defaultDriverId },
          { defaultDriverId: null },
        );
      }
      patch.defaultDriverId = input.defaultDriverId ?? null;
    }
    if (input.keepsOvernight !== undefined)
      patch.keepsOvernight = input.keepsOvernight;
    if (Object.keys(patch).length)
      await this.vehicleRepo.update({ id: vehicleId }, patch);
    return { ok: true };
  }

  // ── Scheduler ───────────────────────────────────────────────────

  /**
   * Kechadan ochiq qolgan navbatlar o'sha kun oxirida yopiladi — «kechasi
   * haydovchida qoladi» mashinadan tashqari: u haydovchi bilan uyda va
   * ertalab o'sha yerdan ish boshlaydi.
   */
  async closeStaleAssignments(now = new Date()): Promise<number> {
    // Reys kuni bilan bir xil: kechasi 02:00 dagi ish mashinasiz qolmasin.
    const todayStart = businessDayEdge(
      new Date(now.getTime() - ROUTE_DAY_START_MINUTES * 60_000),
      'start',
    )!;
    const stale = await this.assignmentRepo.find({
      where: { endedAt: IsNull(), startedAt: LessThan(todayStart) },
      relations: { vehicle: true },
    });
    let closed = 0;
    for (const a of stale) {
      if (a.vehicle && !closesAtDayEnd(a.vehicle)) continue;
      // Mashinada gilam bor — haydovchi topshirguncha navbat ochiq.
      if ((await carpetsInVan(this.assignmentRepo.manager, a.companyId, a.driverId, now)).length) {
        continue;
      }
      await this.assignmentRepo.update(
        { id: a.id, endedAt: IsNull() },
        { endedAt: businessDayEdge(a.startedAt, 'end')! },
      );
      closed += 1;
    }
    return closed;
  }

  /** Muddati o'tgan so'rovlar — so'raganga «javob bo'lmadi». */
  async expireRequests(now = new Date()): Promise<number> {
    const rows = await this.requestRepo.find({
      where: { status: 'pending', expiresAt: LessThan(now) },
      relations: { vehicle: true },
    });
    for (const r of rows) {
      const res = await this.requestRepo.update(
        { id: r.id, status: 'pending' },
        { status: 'expired', decidedAt: now },
      );
      if (res.affected && r.vehicle) {
        await this.notifier
          .handoverDecided(
            r.companyId,
            ref(r.vehicle),
            r.requesterId,
            'expired',
            null,
            null,
          )
          .catch((err) =>
            this.logger.error(`So'rov muddati xabari yiqildi: ${String(err)}`),
          );
      }
    }
    return rows.length;
  }

  // ── Yordamchilar ────────────────────────────────────────────────

  /**
   * Navbat almashinuvi — BITTA joyda: mashinaning ochiq qatori va yangi
   * haydovchining boshqa mashinadagi ochiq qatori yopiladi, yangisi
   * ochiladi (manba va sabab bilan). Mashina qulfi chaqiruvchida.
   */
  private async assignInTx(
    m: EntityManager,
    companyId: string,
    vehicle: Vehicle,
    driverId: string,
    actorId: string,
    meta: {
      source: AssignmentSource;
      reason?: string | null;
      /** Olish paytidagi joy tekshiruvi (iz); rahbar biriktirganda yo'q. */
      check?: { status: string; distanceM: number | null };
    },
  ) {
    const driver = await m.findOne(User, {
      where: { id: driverId, companyId, role: UserRole.DRIVER, isActive: true },
      select: ['id'],
    });
    if (!driver) throw new BadRequestException('Haydovchi topilmadi');
    if ((await brokenVehicleIds(m, companyId)).has(vehicle.id))
      throw new BadRequestException(BROKEN_MESSAGE);
    await leaveBrokenVehicle(m, companyId, driverId, vehicle.id);
    const now = new Date();
    const close = {
      endedAt: now,
      endedById: actorId,
      endReason: meta.source === 'manager' ? (meta.reason ?? null) : null,
    };
    await m.update(
      VehicleAssignment,
      { vehicleId: vehicle.id, endedAt: IsNull() },
      close,
    );
    await m.update(
      VehicleAssignment,
      { companyId, driverId, endedAt: IsNull() },
      { endedAt: now, endedById: actorId },
    );
    await m.insert(VehicleAssignment, {
      companyId,
      vehicleId: vehicle.id,
      driverId,
      startedAt: now,
      startedById: actorId,
      source: meta.source,
      reason: meta.reason ?? null,
      startCheck: meta.check?.status ?? null,
      startDistanceM: meta.check?.distanceM ?? null,
    });
  }

  /** Mashinaga ochiq boshqa so'rovlar — yopiladi; so'raganlar ro'yxati (xabar uchun). */
  private async supersedePending(
    m: EntityManager,
    vehicleId: string,
    at: Date,
    except?: string | null,
  ) {
    const rows = await m.find(VehicleHandoverRequest, {
      where: { vehicleId, status: 'pending' },
    });
    const ids = rows.map((r) => r.id);
    if (ids.length)
      await m.update(
        VehicleHandoverRequest,
        { id: In(ids) },
        { status: 'superseded', decidedAt: at },
      );
    return rows.map((r) => r.requesterId).filter((id) => id !== except);
  }

  private async notifyTaken(
    companyId: string,
    vehicle: VehicleRef,
    displacedId: string,
    newDriverId: string | null,
    actorId: string,
    reason: string | null,
  ) {
    const road = (await this.orderQuery.driverRoadOrders(displacedId)).length;
    await this.notifier.taken(
      companyId,
      vehicle,
      displacedId,
      newDriverId,
      actorId,
      road,
      reason,
    );
  }

  private async lockVehicle(m: EntityManager, companyId: string, id: string) {
    const vehicle = await m.findOne(Vehicle, {
      where: { id, companyId, archivedAt: IsNull() },
      lock: { mode: 'pessimistic_write' },
    });
    if (!vehicle) throw new NotFoundException('Mashina topilmadi');
    return vehicle;
  }

  /**
   * Tracker o'rnatilgan va joy yuborgan bo'lsa — mashinaning oxirgi joyi.
   * `stale` — tracker jim: nuqta «mashina shu yerda» isboti emas.
   */
  private async trackerPosition(m: EntityManager, vehicle: Vehicle) {
    if (vehicle.lastLat == null || vehicle.lastLng == null) return null;
    const tracker = await m.findOne(VehicleTracker, {
      where: { vehicleId: vehicle.id, removedAt: IsNull() },
      select: ['id', 'offlineSince', 'lastMessageAt'],
    });
    if (!tracker) return null;
    return {
      lat: vehicle.lastLat,
      lng: vehicle.lastLng,
      stale: trackerIsStale(
        {
          offlineSince: tracker.offlineSince,
          lastMessageAt: tracker.lastMessageAt,
          lastFixAt: vehicle.lastFixAt,
        },
        new Date(),
      ),
    };
  }

  /**
   * Hozirgi mashinani qoldirib ketish to'siladimi (`leaveBlock`). Shu
   * mashinaning o'zini qayta tanlash — qoldirish emas.
   */
  private async leaveCheck(
    companyId: string,
    userId: string,
    nextVehicleId: string | null,
  ): Promise<(PickOutcome & { status: 'blocked' }) | null> {
    const open = await this.assignmentRepo.findOne({
      where: { companyId, driverId: userId, endedAt: IsNull() },
      select: ['id', 'vehicleId'],
    });
    if (!open || open.vehicleId === nextVehicleId) return null;
    const road = (await this.orderQuery.driverRoadOrders(userId)).length;
    const broken = (
      await brokenVehicleIds(this.dataSource.manager, companyId)
    ).has(open.vehicleId);
    if (!leaveBlock({ holdsVehicle: true, roadOrders: road, broken }))
      return null;
    return {
      status: 'blocked',
      block: 'roadOrders',
      distanceM: null,
      holderName: null,
      defaultDriverName: null,
      roadOrders: road,
    };
  }

  /**
   * Topshirish joyi: tracker ishlayotgan bo'lsa — mashinaning o'z nuqtasi
   * (mashina qayerda qoldi), aks holda haydovchi telefoni (aniq bo'lsa).
   * Bazaga nisbatan masofa — «bazaga qaytmadi» bilan bir qoida.
   */
  private async shiftEnd(
    companyId: string,
    vehicle: Vehicle,
    location: DriverLocation,
  ): Promise<ShiftEnd> {
    const tracker = await this.trackerPosition(
      this.assignmentRepo.manager,
      vehicle,
    );
    const phone = toPoint(location);
    const point =
      tracker && !tracker.stale
        ? { lat: tracker.lat, lng: tracker.lng, source: 'tracker' as const }
        : phone &&
            (phone.accuracy == null ||
              phone.accuracy <= PRESENCE_MAX_ACCURACY_M)
          ? { lat: phone.lat, lng: phone.lng, source: 'phone' as const }
          : null;
    if (!point)
      return { endSource: 'none', endLat: null, endLng: null, endAwayM: null };
    return {
      endSource: point.source,
      endLat: point.lat,
      endLng: point.lng,
      endAwayM: await this.zones.awayFromBase(companyId, point),
    };
  }

  /** Haydovchining hozirgi navbatini o'zi yopadi — joyi bilan (iz). */
  private async closeOwnShift(
    m: EntityManager,
    companyId: string,
    userId: string,
    location: DriverLocation,
  ) {
    const open = await m.findOne(VehicleAssignment, {
      where: { companyId, driverId: userId, endedAt: IsNull() },
      relations: { vehicle: true },
    });
    if (!open?.vehicle) return;
    const end = await this.shiftEnd(companyId, open.vehicle, location);
    await m.update(
      VehicleAssignment,
      { id: open.id, endedAt: IsNull() },
      { endedAt: new Date(), endedById: userId, ...end },
    );
  }

  private markAnswered(m: EntityManager, companyId: string, userId: string) {
    return m.update(
      User,
      { id: userId, companyId },
      { vehicleAnsweredOn: businessDayKeyOf(new Date()) },
    );
  }

  private async rules(companyId: string) {
    const company = await this.companyRepo.findOne({
      where: { id: companyId },
      select: ['id', 'vehicleRules'],
    });
    return resolveVehicleRules(company?.vehicleRules);
  }

  private async openAssignments(companyId: string, vehicleIds: string[]) {
    if (vehicleIds.length === 0) return new Map<string, VehicleAssignment>();
    const rows = await this.assignmentRepo.find({
      where: { companyId, vehicleId: In(vehicleIds), endedAt: IsNull() },
      relations: { driver: true },
    });
    return new Map(rows.map((a) => [a.vehicleId, a]));
  }

  private async trackedVehicleIds(companyId: string, vehicleIds: string[]) {
    if (vehicleIds.length === 0) return new Set<string>();
    const rows = await this.trackerRepo.find({
      where: { companyId, vehicleId: In(vehicleIds), removedAt: IsNull() },
      select: ['id', 'vehicleId'],
    });
    return new Set(rows.map((t) => t.vehicleId));
  }

  private async userNames(companyId: string, ids: (string | null)[]) {
    const want = [...new Set(ids.filter((x): x is string => Boolean(x)))];
    if (want.length === 0) return new Map<string, string>();
    const rows = await this.userRepo.find({
      where: { companyId, id: In(want) },
      select: ['id', 'fullName'],
    });
    return new Map(rows.map((u) => [u.id, u.fullName]));
  }

  private requestView(
    r: VehicleHandoverRequest,
    vehicle: Vehicle,
    holderRoadOrders: number,
  ) {
    return {
      id: r.id,
      vehicleId: vehicle.id,
      vehicleName: vehicle.name,
      plateNumber: vehicle.plateNumber,
      requester: { id: r.requesterId, name: r.requester?.fullName ?? '' },
      block: r.block as PickBlock,
      presence: r.presence,
      distanceM: r.distanceM,
      note: r.note,
      createdAt: r.createdAt.toISOString(),
      expiresAt: r.expiresAt.toISOString(),
      // Mashinani bergan haydovchida yo'ldagi buyurtma — tasdiqda ogohlantirish.
      holderRoadOrders,
    };
  }
}

const ref = (v: Vehicle): VehicleRef => ({
  id: v.id,
  name: v.name,
  plateNumber: v.plateNumber,
});

function toPoint(l: DriverLocation) {
  const lat = Number(l.lat);
  const lng = Number(l.lng);
  if (
    !Number.isFinite(lat) ||
    !Number.isFinite(lng) ||
    l.lat == null ||
    l.lng == null
  )
    return null;
  const acc = l.accuracy == null ? null : Number(l.accuracy);
  return { lat, lng, accuracy: Number.isFinite(acc) ? acc : null };
}

function cleanNote(note: string | null | undefined) {
  const t = (note ?? '').trim().replace(/\s+/g, ' ').slice(0, 200);
  return t || null;
}
