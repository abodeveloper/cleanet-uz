import { cardPlaceAppliesSql } from '../../common/utils/order-service-address.util';
import { endOpenPause } from '../orders/trip-state.query';
import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Between, DataSource, IsNull, LessThanOrEqual, MoreThanOrEqual, Repository } from 'typeorm';
import { TenantContext } from '../../common/context/tenant.context';
import { OrderActivityType } from '../../common/enums';
import { OrderActivityLogService } from '../../common/services/order-activity-log.service';
import { TenantService } from '../../common/services/tenant.service';
import { DriverLocationPoint } from '../../entities/driver-location-point.entity';
import { NotificationReminder } from '../../entities/notification-reminder.entity';
import { OrderVisit } from '../../entities/order-visit.entity';
import { VehicleAssignment } from '../../entities/vehicle-assignment.entity';
import { VehicleLocationPoint } from '../../entities/vehicle-location-point.entity';
import { Vehicle } from '../../entities/vehicle.entity';
import { buildVisitMismatchNotification } from '../operations/logistics-attention-notify';
import { NotificationRecipientsService } from '../notifications/notification-recipients.service';
import { NotificationsService } from '../notifications/notifications.service';
import { pinQuality, proofPinSql } from '../../common/utils/pin-source.util';
import {
  VISIT_MISMATCH_M,
  VISIT_RADIUS_M,
  detectVisit,
  distanceM,
  isVisitMismatch,
  liveVisitStep,
  pointAt,
  suggestStop,
  learnedSpot,
  type LatLng,
  type VisitLeg,
  type VisitPoint,
} from './order-visit-rules';

/**
 * Tashrif DALILI bo'ladigan mijoz nuqtasi (`o` — orders, `c` — customers).
 * Buyurtmaning o'z nuqtasi bo'lsa — u, aks holda mijoz kartasiniki. Dalil
 * EMAS (`NULL`): ofisdan qo'yilgan TAXMINIY nuqta (`search` / `map`) va
 * haydovchi SHU buyurtmada o'zi belgilagan nuqta — u turgan joyini qo'yib
 * «yetib keldi»ni o'zi isbotlardi. Keyingi buyurtmalarda haydovchi nuqtasi
 * oddiy aniq nuqta. Ikkala o'q bitta manbadan.
 */
const ownPin = `(o.service_location_lat IS NOT NULL AND o.service_location_lng IS NOT NULL)`;
/** Kartadagi nuqta shu buyurtma manziliga ham tegishlimi. */
const cardPlace = cardPlaceAppliesSql();
/** Buyurtma nuqtasi faqat shu buyurtmaniki — maydon xodimi qo'ygan bo'lsa, shu buyurtmada. */
const ORDER_PIN_SELF = `o.service_pin_unverified_by_id IS NOT NULL`;
/** Kartadagi nuqtani haydovchi shu buyurtma ochilganidan KEYIN belgilagan. */
const CARD_PIN_SELF = `(c.location_unverified_by_id IS NOT NULL AND EXISTS (
     SELECT 1 FROM customer_location_updates lu
      WHERE lu.customer_id = c.id
        AND lu.actor_user_id = c.location_unverified_by_id
        AND lu.created_at >= o.created_at))`;
const verifiedPin = (axis: 'lat' | 'lng') =>
  `(CASE WHEN ${ownPin}
     THEN CASE WHEN ${proofPinSql('o.service_pin_source', ORDER_PIN_SELF)} THEN o.service_location_${axis} END
     ELSE CASE WHEN ${cardPlace} AND ${proofPinSql('c.location_source', CARD_PIN_SELF)} THEN c.location_${axis} END
   END)`;
const PIN_LAT = verifiedPin('lat');
const PIN_LNG = verifiedPin('lng');

/** Jonli joy shundan eski bo'lsa — hozir qayerdaligini bilmaymiz. */
const LIVE_FIX_MAX_AGE_MS = 3 * 60_000;
/** Telefon aniqligi shundan yomon — tashrifga yaramaydi (Wi-Fi/antenna taxmini). */
const PHONE_MAX_ACCURACY_M = 100;
/** Mashina «turibdi» — 5 km/soatdan sekin (Traccar tezligi m/s ga o'girilgan). */
const TRACKER_STILL_MPS = 1.5;
/** Yakuniy hisob amal (`oldim` / `topshirdim`) dan shuncha keyin — haydovchi ketgani ham ko'rinsin. */
const FINALIZE_AFTER_MS = 30 * 60_000;
/** Yo'lga chiqish vaqti yo'q eski buyurtmada oyna amal paytidan shuncha oldin boshlanadi. */
const FALLBACK_WINDOW_MS = 3 * 3600_000;

interface LegRow {
  orderId: string;
  companyId: string;
  leg: VisitLeg;
  driverId: string;
  from: Date | null;
  actionAt: Date | null;
  target: LatLng | null;
}

interface Track {
  points: VisitPoint[];
  source: 'tracker' | 'phone' | null;
  vehicleId: string | null;
}

/**
 * Haydovchining mijozga tashrifi (`order_visits`): jonli skaner va yakuniy
 * hisob. Qaror sof qoidalarda (`order-visit-rules.ts`), bu yerda faqat joy
 * manbai va yozuv.
 *
 * Joy manbai — `vehicleCoversDriver` bilan bir xil mantiq: haydovchi
 * mashinada bo'lsa tracker, aks holda telefon. Ikkalasi ham bo'lmasa
 * tashrif ham yo'q — taxmin qilinmaydi.
 */
@Injectable()
export class OrderVisitService {
  private readonly logger = new Logger(OrderVisitService.name);

  constructor(
    @InjectRepository(OrderVisit)
    private readonly visitRepo: Repository<OrderVisit>,
    @InjectRepository(VehicleAssignment)
    private readonly assignmentRepo: Repository<VehicleAssignment>,
    @InjectRepository(VehicleLocationPoint)
    private readonly vehiclePointRepo: Repository<VehicleLocationPoint>,
    @InjectRepository(DriverLocationPoint)
    private readonly phonePointRepo: Repository<DriverLocationPoint>,
    @InjectRepository(Vehicle)
    private readonly vehicleRepo: Repository<Vehicle>,
    private readonly dataSource: DataSource,
    private readonly tenant: TenantService,
    private readonly activity: OrderActivityLogService,
    @InjectRepository(NotificationReminder)
    private readonly reminderRepo: Repository<NotificationReminder>,
    private readonly notifications: NotificationsService,
    private readonly recipients: NotificationRecipientsService,
  ) {}

  // ── Jonli skaner (har daqiqa, barcha korxonalar) ──────────────────

  /**
   * Yo'lda turgan bosqichlar: olib kelish (yo'lga chiqdi, hali «Mashinaga
   * oldim» emas) va yetkazish (yo'lga chiqdi, hali topshirmagan). Mijoz
   * nuqtasi bo'lmasa jonli aniqlab bo'lmaydi — o'tkaziladi.
   */
  async scanLive(now = new Date()): Promise<number> {
    const rows: Array<Record<string, unknown>> = await this.dataSource.query(
      `SELECT o.id, o.company_id, o.driver_id, o.delivery_driver_id,
              o.pickup_en_route_at, o.pickup_in_van_at, o.delivery_en_route_at, o.delivered_at,
              ${PIN_LAT} AS location_lat,
              ${PIN_LNG} AS location_lng
         FROM orders o
         JOIN customers c ON c.id = o.customer_id
        WHERE o.cancelled_at IS NULL
          AND ${PIN_LAT} IS NOT NULL
          AND ${PIN_LNG} IS NOT NULL
          AND (
            (o.pickup_en_route_at > $1 AND o.pickup_in_van_at IS NULL AND o.driver_id IS NOT NULL)
            OR (o.delivery_en_route_at > $1 AND o.delivered_at IS NULL AND o.delivery_driver_id IS NOT NULL)
          )`,
      [new Date(now.getTime() - 12 * 3600_000)],
    );
    let changed = 0;
    for (const r of rows) {
      const delivery = r.delivery_en_route_at != null && r.delivered_at == null && r.delivery_driver_id != null;
      const leg: LegRow = {
        orderId: String(r.id),
        companyId: String(r.company_id),
        leg: delivery ? 'delivery' : 'pickup',
        driverId: String(delivery ? r.delivery_driver_id : r.driver_id),
        from: null,
        actionAt: null,
        target: { lat: Number(r.location_lat), lng: Number(r.location_lng) },
      };
      try {
        if (await this.liveStep(leg, now)) changed += 1;
      } catch (err) {
        this.logger.error(`Jonli tashrif tekshiruvi yiqildi (${leg.orderId}): ${String(err)}`);
      }
    }
    return changed;
  }

  private async liveStep(leg: LegRow, now: Date): Promise<boolean> {
    const pos = await this.livePosition(leg.companyId, leg.driverId, now);
    if (!pos || !leg.target) return false;
    const visit = await this.visitRepo.findOne({ where: { orderId: leg.orderId, leg: leg.leg } });
    if (visit?.finalizedAt) return false;
    const inside = distanceM(pos, leg.target) <= VISIT_RADIUS_M;
    const step = liveVisitStep({
      inside,
      arrivedAt: visit?.arrivedAt ?? null,
      confirmedAt: visit?.confirmedAt ?? null,
      leftAt: visit?.leftAt ?? null,
      at: pos.at,
    });
    if (step === 'none') return false;
    const base = {
      companyId: leg.companyId,
      orderId: leg.orderId,
      leg: leg.leg,
      driverId: leg.driverId,
      vehicleId: pos.vehicleId,
      source: pos.source,
    };
    if (step === 'arrive') {
      await this.upsert(base, { arrivedAt: pos.at, leftAt: null });
      return true;
    }
    if (step === 'reset') {
      await this.upsert(base, { arrivedAt: null });
      return true;
    }
    if (step === 'leave') {
      await this.upsert(base, { leftAt: pos.at });
      return true;
    }
    // confirm — bir marta: shart bazada (`confirmed_at IS NULL`), ikki jarayon ikki marta yozmasin.
    const res = await this.visitRepo
      .createQueryBuilder()
      .update()
      .set({ confirmedAt: now })
      .where('order_id = :o AND leg = :l AND confirmed_at IS NULL', { o: leg.orderId, l: leg.leg })
      .execute();
    // Haydovchi «Yetib keldim» bosgan bo'lsa hodisa va mijoz xabari allaqachon
    // ketgan — joydan tasdiq faqat dalil bo'lib yoziladi.
    if (res.affected && !visit?.buttonAt) {
      await this.logArrived(leg, visit!.arrivedAt!, distanceM(pos, leg.target), pos.source, false);
    }
    return true;
  }

  // ── Yakuniy hisob (har 5 daqiqa) ──────────────────────────────────

  /**
   * Amal bosilganiga 30 daqiqa o'tgan bosqichlar — nuqtalardan aniq hisob:
   * tashrif, amal paytidagi masofa va (mijoz joyi yo'q bo'lsa) taklif.
   * Bir marta (`finalized_at`); oxirgi 48 soat.
   */
  async finalizeDue(now = new Date()): Promise<number> {
    const rows: Array<Record<string, unknown>> = await this.dataSource.query(
      `SELECT o.id, o.company_id, o.driver_id, o.delivery_driver_id,
              o.pickup_en_route_at, o.pickup_in_van_at, o.delivery_en_route_at, o.delivered_at,
              ${PIN_LAT} AS location_lat,
              ${PIN_LNG} AS location_lng,
              vp.finalized_at AS pickup_done, vd.finalized_at AS delivery_done
         FROM orders o
         JOIN customers c ON c.id = o.customer_id
         LEFT JOIN order_visits vp ON vp.order_id = o.id AND vp.leg = 'pickup'
         LEFT JOIN order_visits vd ON vd.order_id = o.id AND vd.leg = 'delivery'
        WHERE (o.pickup_in_van_at BETWEEN $1 AND $2 AND o.driver_id IS NOT NULL AND vp.finalized_at IS NULL)
           OR (o.delivered_at BETWEEN $1 AND $2 AND o.delivery_driver_id IS NOT NULL AND vd.finalized_at IS NULL)`,
      [new Date(now.getTime() - 48 * 3600_000), new Date(now.getTime() - FINALIZE_AFTER_MS)],
    );
    let done = 0;
    for (const r of rows) {
      const target =
        r.location_lat != null && r.location_lng != null
          ? { lat: Number(r.location_lat), lng: Number(r.location_lng) }
          : null;
      const legs: LegRow[] = [];
      if (r.pickup_in_van_at && r.driver_id && !r.pickup_done) {
        legs.push({
          orderId: String(r.id),
          companyId: String(r.company_id),
          leg: 'pickup',
          driverId: String(r.driver_id),
          from: (r.pickup_en_route_at as Date | null) ?? null,
          actionAt: r.pickup_in_van_at as Date,
          target,
        });
      }
      if (r.delivered_at && r.delivery_driver_id && !r.delivery_done) {
        legs.push({
          orderId: String(r.id),
          companyId: String(r.company_id),
          leg: 'delivery',
          driverId: String(r.delivery_driver_id),
          from: (r.delivery_en_route_at as Date | null) ?? null,
          actionAt: r.delivered_at as Date,
          target,
        });
      }
      for (const leg of legs) {
        try {
          await this.finalizeLeg(leg);
          done += 1;
        } catch (err) {
          this.logger.error(`Tashrif yakuniy hisobi yiqildi (${leg.orderId}): ${String(err)}`);
        }
      }
    }
    return done;
  }

  private async finalizeLeg(leg: LegRow): Promise<void> {
    const actionAt = new Date(leg.actionAt!);
    const from = leg.from ? new Date(leg.from) : new Date(actionAt.getTime() - FALLBACK_WINDOW_MS);
    const to = new Date(actionAt.getTime() + FINALIZE_AFTER_MS);
    const track = await this.track(leg.companyId, leg.driverId, from, to);
    const visit = leg.target ? detectVisit(track.points, leg.target) : null;
    const actionPoint = pointAt(track.points, actionAt);
    const actionDistanceM =
      leg.target && actionPoint ? Math.round(distanceM(actionPoint, leg.target)) : null;
    // Haydovchi «oldim» paytida turgan joy — TAKLIF (o'zi yozilmaydi): mijoz
    // joyi yo'q bo'lsa, yoki bor-u, tashrif topilmay amal undan uzoqda
    // bo'lsa (`learnedSpot` — bir necha shunday tashrif bir joyga tushsa).
    const mismatchHere =
      !visit && actionDistanceM != null && actionDistanceM > VISIT_MISMATCH_M;
    const suggest =
      !leg.target || mismatchHere ? suggestStop(track.points, actionAt) : null;
    const existing = await this.visitRepo.findOne({ where: { orderId: leg.orderId, leg: leg.leg } });
    await this.upsert(
      {
        companyId: leg.companyId,
        orderId: leg.orderId,
        leg: leg.leg,
        driverId: leg.driverId,
        vehicleId: track.vehicleId,
        source: track.source,
      },
      {
        arrivedAt: visit?.arrivedAt ?? null,
        leftAt: visit?.leftAt ?? null,
        minDistanceM: visit?.minDistanceM ?? null,
        actionAt,
        actionDistanceM,
        suggestLat: suggest?.lat ?? null,
        suggestLng: suggest?.lng ?? null,
        finalizedAt: new Date(),
        ...(visit && !existing?.confirmedAt ? { confirmedAt: new Date() } : {}),
      },
    );
    // Jonli skaner ko'rmagan (nuqtalar kechikib kelgan) tashrif ham jurnalda dalil bo'lsin —
    // lekin KECH: mijozga «yetib keldi» endi yuborilmaydi.
    if (visit && !existing?.confirmedAt && !existing?.buttonAt) {
      await this.logArrived(leg, visit.arrivedAt, visit.minDistanceM, track.source, true);
    }

    // Tashrif topilmadi va amal uzoqda — operatorga bir marta.
    const confirmedAt =
      visit && !existing?.confirmedAt
        ? new Date()
        : (existing?.confirmedAt ?? null);
    if (
      isVisitMismatch({
        arrivedAt: visit?.arrivedAt ?? existing?.arrivedAt ?? null,
        confirmedAt,
        leftAt: visit?.leftAt ?? existing?.leftAt ?? null,
        finalizedAt: new Date(),
        actionDistanceM,
      })
    ) {
      await this.notifyVisitMismatch(leg, actionDistanceM as number).catch(
        (err) =>
          this.logger.warn(`Tashrif nomuvofiqligi xabari: ${String(err)}`),
      );
    }
  }

  private async notifyVisitMismatch(
    leg: LegRow,
    distanceM: number,
  ): Promise<void> {
    const key = `logistics:visit_mismatch:${leg.orderId}:${leg.leg}`;
    try {
      await this.reminderRepo.insert({
        companyId: leg.companyId,
        reminderKey: key,
      });
    } catch {
      return;
    }
    const meta: Array<{
      order_number: number;
      customer_name: string | null;
      driver_name: string | null;
    }> = await this.dataSource.query(
      `SELECT o.order_number,
              c.full_name AS customer_name,
              u.full_name AS driver_name
         FROM orders o
         JOIN customers c ON c.id = o.customer_id
         LEFT JOIN users u ON u.id = $3
        WHERE o.id = $1 AND o.company_id = $2`,
      [leg.orderId, leg.companyId, leg.driverId],
    );
    const row = meta[0];
    if (!row) return;
    const watchers = await this.recipients.operatorsAndAdmins(leg.companyId);
    if (watchers.length === 0) return;
    const routed = buildVisitMismatchNotification({
      orderId: leg.orderId,
      orderNumber: Number(row.order_number),
      customerName: row.customer_name,
      driverName: row.driver_name,
      leg: leg.leg,
      distanceM,
    });
    await this.notifications.deliver(
      leg.companyId,
      watchers.map((recipientId) => ({ recipientId, ...routed })),
      [],
      null,
    );
  }

  // ── «Yetib keldim» tugmasi (haydovchi) ────────────────────────────

  /**
   * Haydovchi mijozga yetib kelganini O'ZI aytadi — Yandex/kuryer naqshi:
   * mijozga xabar DARHOL ketadi (joydan aniqlash kamida 2 daqiqa kutadi va
   * joy kelmasa umuman ishlamaydi). Joy TO'SIQ EMAS, DALIL: bosilgan paytdagi
   * joydan (tracker/telefon, bo'lmasa so'rovdagi) tasdiqlangan mijoz
   * nuqtasigacha masofa yoziladi — GPS adashadi, uzoqdan bosilgani esa
   * buyurtma sahifasida ko'rinadi. Faqat yo'ldagi buyurtmada va BIR marta.
   */
  async markArrived(
    orderId: string,
    userId: string,
    reported: { lat?: number; lng?: number; accuracy?: number | null },
  ) {
    const companyId = this.tenant.requireCompanyId();
    const rows: Array<Record<string, unknown>> = await this.dataSource.query(
      `SELECT o.id,
              (o.status = 'in_transit' AND o.pickup_in_van_at IS NULL AND o.driver_id = $3) AS pickup,
              (o.status = 'out_for_delivery' AND o.delivered_at IS NULL AND o.delivery_driver_id = $3) AS delivery,
              ${PIN_LAT} AS location_lat,
              ${PIN_LNG} AS location_lng
         FROM orders o JOIN customers c ON c.id = o.customer_id
        WHERE o.id = $1 AND o.company_id = $2`,
      [orderId, companyId, userId],
    );
    const r = rows[0];
    if (!r) throw new NotFoundException('Buyurtma topilmadi');
    const leg: VisitLeg | null = r.delivery ? 'delivery' : r.pickup ? 'pickup' : null;
    if (!leg) {
      throw new BadRequestException(
        '«Yetib keldim» faqat sizdagi yo‘ldagi buyurtmada bosiladi',
      );
    }

    const now = new Date();
    // Ish amali — safardagi to'xtash o'zi tugaydi.
    await endOpenPause(this.dataSource.manager, companyId, userId);
    const live = await this.livePosition(companyId, userId, now);
    const phone =
      reported.lat != null &&
      reported.lng != null &&
      (reported.accuracy == null || reported.accuracy <= PHONE_MAX_ACCURACY_M)
        ? { lat: reported.lat, lng: reported.lng }
        : null;
    const pos = live ?? phone;
    const target =
      r.location_lat != null && r.location_lng != null
        ? { lat: Number(r.location_lat), lng: Number(r.location_lng) }
        : null;
    const distance = pos && target ? Math.round(distanceM(pos, target)) : null;

    await this.visitRepo
      .createQueryBuilder()
      .insert()
      .values({ companyId, orderId, leg, driverId: userId, vehicleId: live?.vehicleId ?? null, source: live?.source ?? (phone ? 'phone' : null) })
      .orIgnore()
      .execute();
    // Bir marta: ikki bosish (yoki ikki qurilma) ikki xabar bermasin.
    const res = await this.visitRepo
      .createQueryBuilder()
      .update()
      .set({ buttonAt: now, buttonDistanceM: distance })
      .where('order_id = :o AND leg = :l AND button_at IS NULL', { o: orderId, l: leg })
      .execute();
    if (res.affected) {
      await this.logArrived({ orderId, companyId, driverId: userId, leg }, now, distance, 'button', false);
    }
    const row = await this.visitRepo.findOne({ where: { orderId, leg } });
    return {
      leg,
      buttonAt: row?.buttonAt?.toISOString() ?? now.toISOString(),
      distanceM: row?.buttonDistanceM ?? distance,
      // Mijoz nuqtasidan uzoqda bosildi — ekranda ogohlantirish (to'siq emas).
      far: (row?.buttonDistanceM ?? distance ?? 0) > VISIT_MISMATCH_M,
    };
  }

  // ── Ko'rinish (buyurtma sahifasi) ─────────────────────────────────

  async forOrder(orderId: string) {
    const companyId = this.tenant.requireCompanyId();
    const rows: Array<Record<string, unknown>> = await this.dataSource.query(
      `SELECT o.id,
              ${PIN_LAT} AS location_lat,
              ${PIN_LNG} AS location_lng,
              c.id AS customer_id,
              CASE WHEN ${ownPin} THEN o.service_location_lat WHEN ${cardPlace} THEN c.location_lat END AS raw_lat,
              CASE WHEN ${ownPin} THEN o.service_location_lng WHEN ${cardPlace} THEN c.location_lng END AS raw_lng,
              u.full_name AS unverified_by_name,
              CASE WHEN ${ownPin} THEN o.service_pin_source ELSE c.location_source END AS raw_source,
              (${ownPin} OR NULLIF(TRIM(o.service_address), '') IS NOT NULL) AS order_pin
         FROM orders o JOIN customers c ON c.id = o.customer_id
         LEFT JOIN users u ON u.id = CASE WHEN ${ownPin}
              THEN o.service_pin_unverified_by_id ELSE c.location_unverified_by_id END
        WHERE o.id = $1 AND o.company_id = $2`,
      [orderId, companyId],
    );
    if (rows.length === 0) throw new NotFoundException('Buyurtma topilmadi');
    const r0 = rows[0];
    const proofPin = r0.location_lat != null && r0.location_lng != null;
    const rawPin = r0.raw_lat != null && r0.raw_lng != null;
    const approx = rawPin && pinQuality(r0.raw_source as string | null) === 'approx';
    // Aniq nuqta bor (isbot bo'lmasa ham — haydovchi shu buyurtmada qo'ygan):
    // tashrif joyini «mijoz joyi qilib saqlash» taklifi kerak emas.
    const customerHasLocation = rawPin && !approx;
    // Ofisdan qo'yilgan TAXMINIY nuqta — operatorga tashrif joyi taklif qilinadi.
    const unverifiedPin = approx
      ? {
          lat: Number(r0.raw_lat),
          lng: Number(r0.raw_lng),
          byName: null,
          reason: 'search' as const,
        }
      : null;
    const visits = await this.visitRepo.find({ where: { orderId, companyId }, order: { createdAt: 'ASC' } });
    // Mijoz kartasidagi ANIQ nuqta bir necha tashrifda «mos emas» chiqqan va
    // haydovchi har safar bir joyda ish qilgan — nuqtani ko'chirish taklifi.
    // Buyurtmaning o'z manzili bo'lsa emas (u boshqa uy).
    const relocate =
      proofPin && !r0.order_pin
        ? await this.learnedCustomerSpot(companyId, String(r0.customer_id), {
            lat: Number(r0.location_lat),
            lng: Number(r0.location_lng),
          })
        : null;
    return {
      customerId: String(r0.customer_id),
      customerHasLocation,
      unverifiedPin,
      relocate,
      // Nuqta qayerga saqlanadi: buyurtmaning o'z manzili bo'lsa — buyurtmaga
      // (mijoz kartasidagi boshqa uy emas), aks holda mijoz kartasiga.
      pinTarget: r0.order_pin ? ('order' as const) : ('customer' as const),
      visits: visits.map((v) => ({
        id: v.id,
        leg: v.leg as VisitLeg,
        vehicleId: v.vehicleId,
        source: v.source as 'tracker' | 'phone' | null,
        arrivedAt: v.confirmedAt ? (v.arrivedAt?.toISOString() ?? null) : null,
        leftAt: v.confirmedAt ? (v.leftAt?.toISOString() ?? null) : null,
        minDistanceM: v.minDistanceM,
        actionAt: v.actionAt?.toISOString() ?? null,
        actionDistanceM: v.actionDistanceM,
        finalized: Boolean(v.finalizedAt),
        // Hukm emas — dalil: amal paytida uzoqda va tashrif topilmadi.
        mismatch: isVisitMismatch(v),
        // Haydovchining «Yetib keldim» bosgani va o'sha paytda mijozdan masofa.
        buttonAt: v.buttonAt?.toISOString() ?? null,
        buttonDistanceM: v.buttonDistanceM,
        suggest:
          !customerHasLocation && v.suggestLat != null && v.suggestLng != null
            ? { lat: v.suggestLat, lng: v.suggestLng }
            : null,
      })),
    };
  }

  // ── Yordamchilar ──────────────────────────────────────────────────

  /**
   * Mijozning kartadagi nuqtasi bilan «mos emas» chiqqan oxirgi tashriflari
   * (boshqa buyurtmalari ham) — haydovchi amal paytida turgan joylar.
   * Hukm `learnedSpot` da.
   */
  private async learnedCustomerSpot(companyId: string, customerId: string, pin: LatLng) {
    const rows: Array<{ order_id: string; lat: number; lng: number }> =
      await this.dataSource.query(
        `SELECT v.order_id, v.suggest_lat AS lat, v.suggest_lng AS lng
           FROM order_visits v
           JOIN orders o ON o.id = v.order_id
          WHERE v.company_id = $1
            AND o.customer_id = $2
            AND NOT ${ownPin}
            AND NULLIF(TRIM(o.service_address), '') IS NULL
            AND v.finalized_at IS NOT NULL
            AND v.confirmed_at IS NULL
            AND v.action_distance_m > $3
            AND v.suggest_lat IS NOT NULL
          ORDER BY v.action_at DESC
          LIMIT 6`,
        [companyId, customerId, VISIT_MISMATCH_M],
      );
    return learnedSpot(
      rows.map((r) => ({ orderId: r.order_id, lat: Number(r.lat), lng: Number(r.lng) })),
      pin,
    );
  }

  private async upsert(
    base: Pick<OrderVisit, 'companyId' | 'orderId' | 'leg' | 'driverId' | 'vehicleId' | 'source'>,
    patch: Partial<OrderVisit>,
  ) {
    await this.visitRepo
      .createQueryBuilder()
      .insert()
      .values({ ...base, ...patch })
      .orUpdate(
        [
          'driver_id',
          'vehicle_id',
          'source',
          ...Object.keys(patch).map((k) => k.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`)),
          'updated_at',
        ],
        ['order_id', 'leg'],
      )
      .execute();
  }

  /**
   * Haydovchi mashinasining HOZIRGI joyi (ochiq navbat, tracker nuqtasi 3
   * daqiqadan yangi) — «Shu yerda turibman» shu bilan telefonni solishtiradi:
   * bino ichida telefon yuzlab metr adashadi, mashina GPS'i esa eshik oldida.
   */
  async trackerPosition(driverId: string) {
    const companyId = this.tenant.requireCompanyId();
    const fresh = new Date(Date.now() - LIVE_FIX_MAX_AGE_MS);
    const open = await this.assignmentRepo.findOne({
      where: { companyId, driverId, endedAt: IsNull() },
      select: ['id', 'vehicleId'],
    });
    if (!open) return { tracker: null };
    const v = await this.vehicleRepo.findOne({
      where: { id: open.vehicleId },
      select: ['id', 'lastLat', 'lastLng', 'lastSpeed', 'lastFixAt'],
    });
    // Eski nuqta (tracker jim) va yurib turgan mashina — eshik oldi emas.
    if (!v?.lastFixAt || v.lastLat == null || v.lastLng == null || v.lastFixAt < fresh) {
      return { tracker: null };
    }
    if (v.lastSpeed != null && Number(v.lastSpeed) > TRACKER_STILL_MPS) return { tracker: null };
    return { tracker: { lat: Number(v.lastLat), lng: Number(v.lastLng), at: v.lastFixAt } };
  }

  /** Hozirgi joy: ishlayotgan mashina trackeri, aks holda telefon (3 daqiqadan yangi). */
  private async livePosition(companyId: string, driverId: string, now: Date) {
    const fresh = new Date(now.getTime() - LIVE_FIX_MAX_AGE_MS);
    const open = await this.assignmentRepo.findOne({
      where: { companyId, driverId, endedAt: IsNull() },
      select: ['id', 'vehicleId'],
    });
    if (open) {
      const v = await this.vehicleRepo.findOne({
        where: { id: open.vehicleId },
        select: ['id', 'lastLat', 'lastLng', 'lastFixAt'],
      });
      if (v?.lastFixAt && v.lastLat != null && v.lastLng != null && v.lastFixAt >= fresh) {
        return { lat: v.lastLat, lng: v.lastLng, at: v.lastFixAt, source: 'tracker' as const, vehicleId: v.id };
      }
    }
    const p = await this.phonePointRepo.findOne({
      where: { companyId, userId: driverId, recordedAt: MoreThanOrEqual(fresh) },
      order: { recordedAt: 'DESC' },
    });
    if (!p || (p.accuracy != null && p.accuracy > PHONE_MAX_ACCURACY_M)) return null;
    return { lat: p.lat, lng: p.lng, at: p.recordedAt, source: 'phone' as const, vehicleId: null };
  }

  /** Oraliqdagi barcha joy nuqtalari: haydovchi haydagan mashinalar trackeri + telefoni. */
  private async track(companyId: string, driverId: string, from: Date, to: Date): Promise<Track> {
    const spans = await this.assignmentRepo.find({
      where: [
        { companyId, driverId, startedAt: LessThanOrEqual(to), endedAt: IsNull() },
        { companyId, driverId, startedAt: LessThanOrEqual(to), endedAt: MoreThanOrEqual(from) },
      ],
      select: ['id', 'vehicleId', 'startedAt', 'endedAt'],
    });
    const points: VisitPoint[] = [];
    let vehicleId: string | null = null;
    for (const s of spans) {
      const a = s.startedAt > from ? s.startedAt : from;
      const b = s.endedAt && s.endedAt < to ? s.endedAt : to;
      const rows = await this.vehiclePointRepo.find({
        where: { companyId, vehicleId: s.vehicleId, recordedAt: Between(a, b) },
        select: ['lat', 'lng', 'speed', 'recordedAt'],
        order: { recordedAt: 'ASC' },
      });
      if (rows.length > 0 && !vehicleId) vehicleId = s.vehicleId;
      points.push(...rows.map((p) => ({ lat: p.lat, lng: p.lng, speed: p.speed, recordedAt: p.recordedAt })));
    }
    const fromTracker = points.length > 0;
    const phone = await this.phonePointRepo.find({
      where: { companyId, userId: driverId, recordedAt: Between(from, to) },
      select: ['lat', 'lng', 'speed', 'accuracy', 'recordedAt'],
      order: { recordedAt: 'ASC' },
    });
    points.push(
      ...phone
        .filter((p) => p.accuracy == null || p.accuracy <= PHONE_MAX_ACCURACY_M)
        .map((p) => ({ lat: p.lat, lng: p.lng, speed: p.speed, recordedAt: p.recordedAt })),
    );
    points.sort((x, y) => x.recordedAt.getTime() - y.recordedAt.getTime());
    return {
      points,
      source: fromTracker ? 'tracker' : points.length > 0 ? 'phone' : null,
      vehicleId,
    };
  }

  /**
   * Buyurtma jurnaliga «Haydovchi yetib keldi» (dalil). Tizim yozadi — aktyor
   * haydovchi. `late` — yakuniy hisobda topilgan: mijozga xabar yuborilmaydi.
   */
  private async logArrived(
    leg: Pick<LegRow, 'orderId' | 'companyId' | 'driverId' | 'leg'>,
    arrivedAt: Date,
    distance: number | null,
    source: 'tracker' | 'phone' | 'button' | null,
    late: boolean,
  ) {
    await TenantContext.run(
      { companyId: leg.companyId, userId: leg.driverId, role: 'driver' },
      () =>
        this.activity.log({
          orderId: leg.orderId,
          activityType: OrderActivityType.DRIVER_ARRIVED,
          performedById: leg.driverId,
          performedByRole: 'driver',
          metadata: {
            leg: leg.leg,
            arrivedAt: arrivedAt.toISOString(),
            distanceM: distance == null ? null : Math.round(distance),
            source,
            late,
          },
        }),
    );
  }
}
