import { businessDayKeyOf } from '../../common/utils/business-time.util';
import { breakdownWork, isAhead, isCargo, type OpenFault } from './vehicle-breakdown';
import {
  OrderFulfillmentMode,
  OrderIntakeReason,
  OrderLifecycleStatus,
  OrderLogisticsMode,
} from '../../common/enums';

/**
 * Logistika taxtasining qoidalari — sof funksiyalar.
 *
 * BOSQICH haydovchi vazifalari ro'yxati bilan AYNAN bir xil
 * (`OrderQueryService.applyDriverTasksPhaseFilter`): taxtada «Mashinada»
 * turgan buyurtma haydovchining o'z ekranida ham «Mashinada» bo'lishi
 * kerak. Ilgari taxta bosqichni faqat statusdan olardi — «Menda» va
 * «Mashinada» bitta «Tayinlangan» bo'lib qo'shilardi, sexga topshirilib
 * qabul kutayotgan va qaytarilgan buyurtma esa taxtadan yo'qolardi.
 * Filtr o'zgarsa SHU faylni ham yangila (guard: `logistics-rules.spec.ts`).
 */

export type PickupStep =
  | 'pool'
  | 'assigned'
  | 'en_route'
  | 'in_van'
  /** Sexga topshirdi — qabul tasdiqlanmagan, gilam hali haydovchida. */
  | 'handed_over';

export type DeliveryStep =
  | 'pool'
  /** «Menda» — sexdan hali olinmagan. */
  | 'assigned'
  /** «Mashinada» — sexdan olingan, yo'lga chiqmagan. */
  | 'in_van'
  | 'en_route'
  /** Qaytardi — sex tasdiqlashi kutilmoqda, gilam hali haydovchida. */
  | 'returning';

export type DriverTaskStep =
  | { phase: 'pickup'; step: PickupStep; driverId: string | null }
  | { phase: 'delivery'; step: DeliveryStep; driverId: string | null };

export type LogisticsOrderFacts = {
  status: OrderLifecycleStatus;
  fulfillmentMode: OrderFulfillmentMode;
  pickupMode: OrderLogisticsMode;
  deliveryMode: OrderLogisticsMode;
  driverId: string | null;
  deliveryDriverId: string | null;
  pickupInVanAt: Date | null;
  intakeReason: OrderIntakeReason | null;
  workshopReleasedAt: Date | null;
  returnHandedAt: Date | null;
  /** Buyumlardan birortasi hozir mijozga ketyaptimi (`out_for_delivery`). */
  hasItemOutForDelivery: boolean;
};

/**
 * Buyurtma haydovchi ishining qaysi qadamida — yoki umuman haydovchi
 * ishi emasmi (`null`). Mijoz o'zi olib keladigan / o'zi oladigan
 * buyurtma haydovchi navbatiga TUSHMAYDI.
 */
export function driverTaskStep(o: LogisticsOrderFacts): DriverTaskStep | null {
  if (o.fulfillmentMode !== OrderFulfillmentMode.WORKSHOP) return null;

  if (o.pickupMode === OrderLogisticsMode.DRIVER) {
    const driverId = o.driverId;
    if (o.status === OrderLifecycleStatus.PENDING) {
      return {
        phase: 'pickup',
        step: driverId ? 'assigned' : 'pool',
        driverId,
      };
    }
    if (o.status === OrderLifecycleStatus.IN_TRANSIT) {
      return {
        phase: 'pickup',
        step: o.pickupInVanAt ? 'in_van' : 'en_route',
        driverId,
      };
    }
    if (
      o.status === OrderLifecycleStatus.PENDING_INTAKE &&
      o.intakeReason === OrderIntakeReason.PICKUP &&
      driverId
    ) {
      return { phase: 'pickup', step: 'handed_over', driverId };
    }
  }

  if (o.deliveryMode === OrderLogisticsMode.DRIVER) {
    const driverId = o.deliveryDriverId;
    if (o.returnHandedAt && driverId) {
      return { phase: 'delivery', step: 'returning', driverId };
    }
    if (o.status === OrderLifecycleStatus.READY_FOR_DELIVERY) {
      if (!driverId) return { phase: 'delivery', step: 'pool', driverId };
      return {
        phase: 'delivery',
        step: o.workshopReleasedAt ? 'in_van' : 'assigned',
        driverId,
      };
    }
    if (
      o.status === OrderLifecycleStatus.OUT_FOR_DELIVERY &&
      o.hasItemOutForDelivery
    ) {
      return { phase: 'delivery', step: 'en_route', driverId };
    }
  }
  return null;
}

/**
 * Eski mijozlar (o'rnatilgan mobil ilova) uchun uch bosqichli shakl.
 * Yangi ekran `step` ni o'qiydi.
 */
export function legacyStage(
  t: DriverTaskStep,
): 'pool' | 'assigned' | 'en_route' {
  if (t.step === 'pool') return 'pool';
  if (t.step === 'assigned') return 'assigned';
  if (t.phase === 'delivery' && t.step === 'in_van') return 'assigned';
  return 'en_route';
}

/**
 * Kelishilgan vaqt o'tib ketganmi — faqat mijoz oldidagi ish hali
 * QILINMAGAN bo'lsa. Olib kelishda gilam mashinaga olingach (yoki sexga
 * topshirilgach) olib kelish vaqti endi ahamiyatsiz; qaytarilgan
 * yetkazish ham mijoz oldida yopilgan. Ular «kechikkan» bo'lib qolsa,
 * sexga topshirib qo'ygan haydovchi «2 soat kechikdi» deb ko'rinardi.
 */
export function isLate(
  t: DriverTaskStep,
  deadline: Date | null,
  now: Date,
): boolean {
  if (!deadline || deadline.getTime() >= now.getTime()) return false;
  if (t.phase === 'pickup')
    return t.step !== 'in_van' && t.step !== 'handed_over';
  return t.step !== 'returning';
}

/** Gilam JISMONAN haydovchida — qadam uning qo'lida, mashinada yoki yo'lda. */
export function isOnHand(t: DriverTaskStep): boolean {
  return t.step !== 'pool' && t.step !== 'assigned';
}

/**
 * Joyi KUZATILADIGAN qadam — haydovchi yo'lda (`driverRoadOrders` bilan bir
 * qoida). Sexga topshirilgan / qaytarilgan buyurtma uning javobgarligida
 * qoladi (`isOnHand`), lekin telefon kuzatuvi to'xtaydi: shu payt joy
 * kelmasligi «signal yo'q» emas.
 */
export function isTracked(t: DriverTaskStep): boolean {
  return isOnHand(t) && t.step !== 'handed_over' && t.step !== 'returning';
}

export type DriverPresence = 'working' | 'left' | 'off';
export type PresenceSource = 'attendance' | 'vehicle' | 'activity' | 'orders' | 'trip' | 'duty';

/**
 * Haydovchi BUGUN ishdami. Taxmin emas — faqat bazadagi fakt:
 *  1. qo'lida gilam bor (mashinada / yo'lda) — har doim ishda;
 *  2. davomatda kelgan, ketmagan — ishda; ketgan — «ketdi»;
 *  3. ish kunini TUGATGAN — «Ishdan ketdim» yoki mashinani «Topshirish»
 *     (safar `checkout` / `released` bilan yopilgan) va undan keyin na
 *     mashina olgan, na biror amal qilgan — «ketdi». Davomatsiz korxonada
 *     ham kun oxiri ko'rinsin: aks holda bugun bir amal qilgan haydovchi
 *     kechgacha «ishda» sanalib, avtomatik taqsimlash unga buyurtma berardi;
 *  4. ochiq mashina navbati — ishda;
 *  5. bugun biror amal qilgan — ishda (davomatda belgilamagan bo'lsa ham).
 * Faqat tayinlangan buyurtma (ertangi olib kelish ham bo'lishi mumkin)
 * odamni «ishda» qilmaydi.
 */
export function driverPresence(input: {
  checkedInAt: Date | null;
  checkedOutAt: Date | null;
  vehicleOpen: boolean;
  activityToday: boolean;
  onHand: number;
  /** Bugun ish kuni tugatilgan payt (safar `checkout` / `released`). */
  dayEndedAt?: Date | null;
  /** Bugungi oxirgi amali. */
  lastActivityAt?: Date | null;
  /**
   * Ish kuni («Ishni boshlash» / davomat, `driver_duty_days`). Eng aniq
   * fakt: haydovchi o'zi aytgan. Yopilgan bo'lsa — «ketdi».
   */
  dutyStartedAt?: Date | null;
  dutyEndedAt?: Date | null;
}): { presence: DriverPresence; source: PresenceSource | null } {
  if (input.onHand > 0) return { presence: 'working', source: 'orders' };
  if (input.dutyEndedAt) return { presence: 'left', source: 'duty' };
  if (input.checkedInAt && input.checkedOutAt) {
    return { presence: 'left', source: 'attendance' };
  }
  if (
    input.dayEndedAt &&
    !input.vehicleOpen &&
    !(input.checkedInAt && input.checkedInAt > input.dayEndedAt) &&
    !(input.lastActivityAt && input.lastActivityAt > input.dayEndedAt)
  ) {
    return { presence: 'left', source: 'trip' };
  }
  if (input.dutyStartedAt) return { presence: 'working', source: 'duty' };
  if (input.checkedInAt) return { presence: 'working', source: 'attendance' };
  if (input.vehicleOpen) return { presence: 'working', source: 'vehicle' };
  if (input.activityToday) return { presence: 'working', source: 'activity' };
  return { presence: 'off', source: null };
}

/**
 * Ish boshlanganidan shuncha vaqt o'tib ham ko'rinmagan haydovchi «kelmadi»
 * sanaladi. Avtomatik taqsimlash ham AYNAN shu chegarada tizim bergan
 * buyurtmalarni navbatga qaytaradi (`OrderDispatchService.reclaim`).
 */
export const DRIVER_ABSENT_AFTER_MINUTES = 60;

/**
 * Haydovchi bugun qaysi daqiqada ishga kutiladi: davomat yoqilgan bo'lsa
 * uning jadvalidan (shaxsiy jadval ustun), aks holda taqsimlash soatidan.
 */
export function driverWorkStartMinute(input: {
  attendanceStart: number | null;
  dispatchFrom: string;
}): number {
  if (input.attendanceStart != null) return input.attendanceStart;
  const [h, m] = input.dispatchFrom.split(':').map(Number);
  return h * 60 + m;
}

/**
 * Haydovchi ISHDAN TASHQARIDA — ketgan, yoki ish boshlanib bir soat o'tib
 * ham ko'rinmagan. Ish boshlanmasdan oldin «kelmagan» emas, «hali
 * kelmagan»: ertalab 07:30 da butun jamoa qizil muammo bo'lib chiqardi.
 */
export function isAwayFromWork(
  presence: DriverPresence,
  now: Date,
  startsAt: Date,
): boolean {
  if (presence === 'left') return true;
  if (presence !== 'off') return false;
  return now.getTime() >= startsAt.getTime() + DRIVER_ABSENT_AFTER_MINUTES * 60_000;
}

/**
 * Tizim buyurtma bera oladimi — haydovchi ISH KUNINI boshlaganmi. Mashina
 * olgani yoki bugun biror amal qilgani taxmin: taxtada «ishda» ko'rinadi,
 * lekin avtomatik taqsimlash unga bermaydi (`not_started`). Qo'lida gilam
 * bo'lsa — baribir ishda.
 */
export function isOnDuty(p: { presence: DriverPresence; source: PresenceSource | null }): boolean {
  return (
    p.presence === 'working' &&
    (p.source === 'duty' || p.source === 'attendance' || p.source === 'orders')
  );
}

/** Qadam boshlangan payt — «qancha vaqtdan beri shu holatda». */
export type StepTimes = {
  createdAt: Date;
  pickupDriverAssignedAt: Date | null;
  pickupEnRouteAt: Date | null;
  pickupInVanAt: Date | null;
  pickedUpAt: Date | null;
  deliveryDriverAssignedAt: Date | null;
  workshopReleasedAt: Date | null;
  deliveryEnRouteAt: Date | null;
  returnHandedAt: Date | null;
};

export function stepSince(t: DriverTaskStep, o: StepTimes): Date | null {
  if (t.phase === 'pickup') {
    switch (t.step) {
      case 'assigned':
        return o.pickupDriverAssignedAt;
      case 'en_route':
        return o.pickupEnRouteAt;
      case 'in_van':
        return o.pickupInVanAt;
      case 'handed_over':
        return o.pickedUpAt;
      default:
        return null;
    }
  }
  switch (t.step) {
    case 'assigned':
      return o.deliveryDriverAssignedAt;
    case 'in_van':
      return o.workshopReleasedAt;
    case 'en_route':
      return o.deliveryEnRouteAt;
    case 'returning':
      return o.returnHandedAt;
    default:
      return null;
  }
}

/**
 * «Diqqat talab qiladi» — xulosa JUMLA emas, AMAL ro'yxati. Har band
 * aniq faktdan va korxona sozlagan chegaradan (`logistics_*_minutes`)
 * kelib chiqadi; matn ekranda `kind` bo'yicha yoziladi.
 *
 * Tartib — qanchalik shoshilinch: hech kim qilmayotgan kechikkan ish,
 * ishda yo'q odamdagi buyurtma, haydovchidagi kechikkan ish, keyin
 * tiqilib qolgan qadamlar va signal.
 */
export type AttentionKind =
  /** Mashina yo'lda qoldi: buyurtmalarni boshqasiga berish kerak. */
  | 'vehicle_broken'
  /** Hamkasbi buzilgan mashinadan gilamlarni olishi kerak. */
  | 'vehicle_rescue'
  /** Mashina yuradi, lekin xavfli — yursinmi, javob kutilyapti. */
  | 'vehicle_unsafe'
  | 'unassigned_overdue'
  | 'absent_holds'
  | 'driver_overdue'
  | 'stuck_en_route'
  | 'stuck_in_van'
  | 'stuck_handover'
  | 'signal_lost'
  /** Mijozda xarita nuqtasi yo‘q — haydovchi qidirib boradi. */
  | 'missing_coords'
  /** Haydovchi to'xtashdan qaytmadi — rejadan 15 daqiqadan ko'p oshdi. */
  | 'pause_overrun'
  /** Haydovchi dispetcher bergan buyurtmani qaytarishni SO'RADI — qaror kerak. */
  | 'return_request'
  /**
   * Olib kelish NOTEKIS: bir haydovchida hali boshlanmagan olib kelishlar
   * to'planib qolgan, boshqasi ishda va bo'sh. Tizim ularni o'zi
   * ko'chirmaydi (haydovchi mijozga qo'ng'iroq qilgan bo'lishi mumkin) —
   * dispetcherga TAVSIYA.
   */
  | 'pickup_imbalance';

export type AttentionItem = {
  kind: AttentionKind;
  severity: 'bad' | 'warn';
  orderId?: string;
  orderNumber?: number;
  customerName?: string;
  phase?: 'pickup' | 'delivery';
  step?: DriverTaskStep['step'];
  driverId?: string;
  driverName?: string;
  driverPhone?: string;
  /** Kechikish / qadamda turgan / signalsiz o'tgan daqiqalar. */
  minutes?: number;
  /** Hodisa boshlangan payt (muddat o'tgan / qadam boshlangan) — claim kaliti. */
  startedAt?: string;
  /** `stuck_in_van`: gilam kechadan beri mashinada. */
  overnight?: boolean;
  orderNumbers?: number[];
  /** `pause_overrun`: rejadagi to'xtash daqiqasi va sababi (kod). */
  plannedMinutes?: number;
  pauseReason?: string;
  /** To'xtash boshlangan payt — har to'xtashga bitta xabar (claim kaliti). */
  pauseStartedAt?: string;
  /** `return_request`: so'rov, sababi (`DRIVER_RETURN_REASONS`) va izohi. */
  requestId?: string;
  returnReason?: string | null;
  returnNote?: string | null;
  /** `pickup_imbalance`: ishda va bo'sh turgan haydovchilar (ismi). */
  idleDrivers?: string[];
  /** Nosozlik (`vehicle_*`): `driverId` — `vehicle_rescue` da oluvchi hamkasb. */
  faultId?: string;
  vehicleId?: string | null;
  vehicleName?: string | null;
  faultNote?: string | null;
  /** Mashinasi buzilgan haydovchi. */
  brokenDriverId?: string;
  brokenDriverName?: string;
  /** Mashinadagi buyurtmalar, oldindagi manzillar, oluvchiga sig'magani. */
  cargoCount?: number;
  aheadCount?: number;
  leftCount?: number;
  /** `vehicle_rescue`: oluvchi yo'lga chiqdi. */
  rescueStarted?: boolean;
};

/** Bir haydovchida shuncha va undan ko'p kutayotgan olib kelish — notekislik. */
export const PICKUP_IMBALANCE_MIN = 3;

/** Ochiq qaytarish so'rovi (`order_return_requests`). */
export type ReturnRequestInput = {
  id: string;
  orderId: string;
  leg: string;
  driverId: string;
  reason: string | null;
  note: string | null;
  createdAt: Date;
};

export type AttentionOrder = {
  orderId: string;
  orderNumber: number;
  customerName: string;
  phase: 'pickup' | 'delivery';
  step: DriverTaskStep['step'];
  since: Date | null;
  deadlineAt: Date | null;
  /** Kelishilgan vaqt o'tgan (soat bo'yicha, kun bo'yicha emas). */
  overdue: boolean;
  /** Mijozda lat/lng bor-yo‘qligi. */
  hasCoords: boolean;
  /** Kelishilgan kuni bugundan keyin — buzilgan mashina uni kuttirmaydi. */
  upcoming?: boolean;
  /** Haydovchi mijozga yetib kelgan (`visitArrivedAt`) — «yo'lda» vaqti to'xtaydi. */
  arrived?: boolean;
};

export type LogisticsLimits = {
  inVanMinutes: number;
  handoverMinutes: number;
  /** «Yo'lga chiqdim» dan beri mijozga yetib kelmadi. */
  enRouteMinutes: number;
  signalMinutes: number;
};

const ORDER: AttentionKind[] = [
  'vehicle_unsafe',
  'vehicle_broken',
  'vehicle_rescue',
  'unassigned_overdue',
  'return_request',
  'absent_holds',
  'driver_overdue',
  'stuck_en_route',
  'stuck_handover',
  'stuck_in_van',
  'signal_lost',
  'pause_overrun',
  'pickup_imbalance',
  'missing_coords',
];

export function logisticsAttention(input: {
  now: Date;
  limits: LogisticsLimits;
  queue: AttentionOrder[];
  drivers: {
    id: string;
    name: string;
    phone: string;
    presence: DriverPresence;
    /** `isAwayFromWork` — ketgan yoki ish boshlanib bir soatda kelmagan. */
    away: boolean;
    /** `isOnDuty` — ish kunini boshlagan (tizim unga bera oladi). */
    onDuty?: boolean;
    /** Oxirgi joy (telefon yoki tracker), bugun. Yo'q — kuzatilmaydi. */
    lastSeenAt: Date | null;
    /** Oxirgi joy manbasi; `web` (brauzer) jimligi «signal yo'q» emas. */
    lastSeenSource?: 'phone' | 'web' | 'vehicle' | null;
    /**
     * Safarda TO'XTASH (yoqilg'i, tushlik …) — haydovchi sababini aytgan,
     * shuning uchun «yetib bormadi» va «signal yo'q» chiqmaydi
     * (`DriverTripService`). Kechikkan va'da esa baribir aytiladi.
     */
    paused?: boolean;
    /**
     * To'xtash rejadan oshdi (`pauseStatus` → `overrun`) — jimlik tugaydi va
     * «to'xtashdan qaytmadi» signali chiqadi.
     */
    pauseOverrun?: {
      reason: string;
      plannedMinutes: number;
      elapsed: number;
      startedAt?: string;
    } | null;
    orders: AttentionOrder[];
  }[];
  /**
   * Ochiq qaytarish so'rovlari. Faqat AMALDA turganlari chiqadi: buyurtma
   * hali o'sha haydovchida va qo'lga olinmagan — boshqasiga berilgan
   * yoki yo'lga chiqilgan so'rov o'z-o'zidan eskirgan.
   */
  returnRequests?: ReturnRequestInput[];
  /** Tuzalmagan nosozliklar (`openFaults`). */
  faults?: OpenFault[];
}): AttentionItem[] {
  const mins = (from: Date | null) =>
    from
      ? Math.max(0, Math.round((input.now.getTime() - from.getTime()) / 60_000))
      : 0;
  const out: AttentionItem[] = [];

  for (const o of input.queue) {
    if (!o.overdue) continue;
    out.push({
      kind: 'unassigned_overdue',
      severity: 'bad',
      orderId: o.orderId,
      orderNumber: o.orderNumber,
      customerName: o.customerName,
      phase: o.phase,
      minutes: mins(o.deadlineAt),
      startedAt: o.deadlineAt?.toISOString(),
    });
  }

  // Koordinatasiz — navbat + haydovchidagi ochiq ishlar (bir buyurtma bir marta).
  const seenMissing = new Set<string>();
  const flagMissing = (o: AttentionOrder) => {
    if (o.hasCoords || seenMissing.has(o.orderId)) return;
    seenMissing.add(o.orderId);
    out.push({
      kind: 'missing_coords',
      severity: 'warn',
      orderId: o.orderId,
      orderNumber: o.orderNumber,
      customerName: o.customerName,
      phase: o.phase,
      step: o.step,
    });
  };
  for (const o of input.queue) flagMissing(o);
  for (const r of input.returnRequests ?? []) {
    const d = input.drivers.find((x) => x.id === r.driverId);
    const o = d?.orders.find(
      (x) => x.orderId === r.orderId && x.phase === r.leg && x.step === 'assigned',
    );
    if (!d || !o) continue;
    out.push({
      kind: 'return_request',
      severity: 'warn',
      driverId: d.id,
      driverName: d.name,
      driverPhone: d.phone,
      orderId: o.orderId,
      orderNumber: o.orderNumber,
      customerName: o.customerName,
      phase: o.phase,
      minutes: mins(r.createdAt),
      requestId: r.id,
      returnReason: r.reason,
      returnNote: r.note,
    });
  }
  for (const d of input.drivers) {
    for (const o of d.orders) flagMissing(o);
  }

  for (const d of input.drivers) {
    const who = { driverId: d.id, driverName: d.name, driverPhone: d.phone };
    // Mashinasi buzilgan haydovchining har buyurtmasi alohida «kechikdi» emas:
    // hammasining sababi bitta va bitta tugma bilan yopiladi.
    const broken = (input.faults ?? []).filter((f) => f.driverId === d.id);
    const items = broken.flatMap((f) => breakdownItems(f, d, input.drivers, mins));
    if (items.length) {
      out.push(...items);
      continue;
    }
    if (d.pauseOverrun) {
      out.push({
        kind: 'pause_overrun',
        severity: 'warn',
        ...who,
        minutes: d.pauseOverrun.elapsed,
        plannedMinutes: d.pauseOverrun.plannedMinutes,
        pauseReason: d.pauseOverrun.reason,
        pauseStartedAt: d.pauseOverrun.startedAt,
      });
    }
    // Ish boshlanmagan (yoki bir soatlik kutish ichida) — «ishda yo'q»
    // hali muammo emas; kechikkan buyurtma esa pastda baribir aytiladi.
    if (d.presence !== 'working' && d.orders.length && d.away) {
      out.push({
        kind: 'absent_holds',
        severity: 'bad',
        ...who,
        orderNumbers: d.orders.map((o) => o.orderNumber),
      });
      continue;
    }
    for (const o of d.orders) {
      const order = {
        orderId: o.orderId,
        orderNumber: o.orderNumber,
        customerName: o.customerName,
        phase: o.phase,
        step: o.step,
      };
      if (o.overdue) {
        out.push({
          kind: 'driver_overdue',
          severity: 'bad',
          ...who,
          ...order,
          minutes: mins(o.deadlineAt),
          startedAt: o.deadlineAt?.toISOString(),
        });
        continue;
      }
      const inStep = mins(o.since);
      if (
        (o.step === 'handed_over' || o.step === 'returning') &&
        o.since &&
        inStep >= input.limits.handoverMinutes
      ) {
        out.push({
          kind: 'stuck_handover',
          severity: 'warn',
          ...who,
          ...order,
          minutes: inStep,
          startedAt: o.since.toISOString(),
        });
      } else if (
        // Yo'lga chiqdi, lekin shuncha vaqtda mijozga yetib kelmadi. Ilgari
        // bu faqat kelishilgan vaqt o'tganda ko'rinardi — vaqtsiz buyurtma
        // bir kun «yo'lda» tursa ham hech kim sezmasdi.
        o.step === 'en_route' &&
        !o.arrived &&
        !d.paused &&
        o.since &&
        inStep >= input.limits.enRouteMinutes
      ) {
        out.push({
          kind: 'stuck_en_route',
          severity: 'warn',
          ...who,
          ...order,
          minutes: inStep,
          startedAt: o.since.toISOString(),
        });
      } else if (
        o.step === 'in_van' &&
        o.since &&
        inStep >= input.limits.inVanMinutes
      ) {
        // Kechadan qolgan gilam — oddiy kechikish emas: mijoz gilami tunab qolgan.
        const overnight = businessDayKeyOf(new Date(o.since)) < businessDayKeyOf(input.now);
        // Mijoz bilan ertaga (yoki keyinroqqa) kelishilgan yetkazish bugun
        // «chiqilmagan» emas. Tunab qolsa baribir aytiladi.
        if (
          !overnight &&
          o.phase === 'delivery' &&
          o.deadlineAt &&
          businessDayKeyOf(o.deadlineAt) > businessDayKeyOf(input.now)
        ) {
          continue;
        }
        out.push({
          kind: 'stuck_in_van',
          severity: overnight ? 'bad' : 'warn',
          overnight,
          ...who,
          ...order,
          minutes: inStep,
          startedAt: o.since.toISOString(),
        });
      }
    }
    // Signal faqat qo'lida gilam bo'lganda va bugun kuzatuv BOR bo'lganda:
    // kuzatuvni umuman ishlatmaydigan korxonada har kuni yolg'on signal bo'lardi.
    const onRoad = d.orders.some((o) =>
      isTracked({ phase: o.phase, step: o.step } as DriverTaskStep),
    );
    const silent = mins(d.lastSeenAt);
    // Brauzer manbasi (`web`) sahifa yopilsa yoki ekran o'chsa TABIIY uziladi —
    // bu nosozlik emas, «signal yo'q» faqat ilova va tracker uchun.
    if (
      onRoad &&
      !d.paused &&
      d.lastSeenAt &&
      d.lastSeenSource !== 'web' &&
      silent >= input.limits.signalMinutes
    ) {
      out.push({
        kind: 'signal_lost',
        severity: 'warn',
        ...who,
        minutes: silent,
      });
    }
  }

  // Notekislik: bo'sh haydovchi = ishda, safarda emas, qo'lida hech narsa yo'q.
  const idle = input.drivers.filter((d) => d.onDuty && !d.paused && d.orders.length === 0);
  if (idle.length) {
    for (const d of input.drivers) {
      const waiting = d.orders.filter((o) => o.phase === 'pickup' && o.step === 'assigned');
      if (!d.onDuty || waiting.length < PICKUP_IMBALANCE_MIN) continue;
      out.push({
        kind: 'pickup_imbalance',
        severity: 'warn',
        driverId: d.id,
        driverName: d.name,
        driverPhone: d.phone,
        orderNumbers: waiting.map((o) => o.orderNumber),
        idleDrivers: idle.map((x) => x.name),
      });
    }
  }

  return out.sort(
    (a, b) =>
      ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind) ||
      (b.minutes ?? 0) - (a.minutes ?? 0),
  );
}

type AttentionDriver = {
  id: string;
  name: string;
  phone: string;
  orders: AttentionOrder[];
};

function breakdownItems(
  f: OpenFault,
  d: AttentionDriver,
  drivers: AttentionDriver[],
  mins: (from: Date | null) => number,
): AttentionItem[] {
  const fault = {
    severity: 'bad' as const,
    faultId: f.id,
    vehicleId: f.vehicleId,
    vehicleName: f.vehicleName,
    faultNote: f.note,
    brokenDriverId: d.id,
    brokenDriverName: d.name,
  };
  const who = { driverId: d.id, driverName: d.name, driverPhone: d.phone };
  if (f.kind === 'unsafe' && !f.decision && !f.driverFreedAt) {
    return [
      {
        kind: 'vehicle_unsafe',
        ...fault,
        ...who,
        minutes: mins(f.createdAt),
        startedAt: f.createdAt.toISOString(),
        cargoCount: d.orders.filter((o) => !o.upcoming && isCargo(o)).length,
        aheadCount: d.orders.filter((o) => !o.upcoming && isAhead(o)).length,
      },
    ];
  }
  const work = breakdownWork(f, d.orders);
  if (!work) return [];
  const numbers = (list: { orderId: string }[]) =>
    d.orders
      .filter((o) => list.some((x) => x.orderId === o.orderId))
      .map((o) => o.orderNumber);
  const out: AttentionItem[] = [];
  if (work.cargo.length || work.ahead.length) {
    out.push({
      kind: 'vehicle_broken',
      ...fault,
      ...who,
      minutes: mins(work.since),
      startedAt: work.since.toISOString(),
      cargoCount: work.cargo.length,
      aheadCount: work.ahead.length,
      leftCount: work.left,
      orderNumbers: numbers([...work.cargo, ...work.ahead]),
    });
  }
  // Odatda bitta hamkasb; ofis bo'lib bersa — har biriga alohida qator.
  const open = f.handoffs.filter(
    (h) => h.status === 'pending' && work.rescued.some((o) => o.orderId === h.orderId),
  );
  for (const toId of new Set(open.map((h) => h.toDriverId))) {
    const own = open.filter((h) => h.toDriverId === toId);
    const first = own[0];
    out.push({
      kind: 'vehicle_rescue',
      ...fault,
      severity: 'warn',
      driverId: toId,
      driverName: first.toDriverName,
      driverPhone: drivers.find((x) => x.id === toId)?.phone,
      minutes: mins(first.createdAt),
      startedAt: first.createdAt.toISOString(),
      cargoCount: own.length,
      aheadCount: 0,
      orderNumbers: numbers(own),
      rescueStarted: own.some((h) => h.startedAt),
    });
  }
  return out;
}

// ===== Haydovchi ehtiyoji — «nechta haydovchi kerak» =====

/** Tarix kam bo'lsa bitta manzilga (yo'l + turish) shuncha daqiqa olinadi. */
export const DEMAND_DEFAULT_STOP_MINUTES = 30;
/** Korxonaning o'z ritmini aytish uchun kamida shuncha oraliq kerak. */
export const DEMAND_MIN_SAMPLES = 10;
/** Ish oxirigacha shundan kam qolsa — bugun hisob qilinmaydi. */
export const DEMAND_MIN_MINUTES_LEFT = 30;

/**
 * Bitta manzilga ketadigan vaqt — korxonaning HAQIQIY ishidan: bir
 * haydovchining bir kundagi ketma-ket ikki tashrifi orasidagi daqiqa (yo'l
 * + mijoz oldida turish birga). Median — tushlik yoki sexga qaytish kabi
 * uzun bo'shliq natijani buzmasin; 2 soatdan uzog'i olinmaydi. Kam
 * namunada qotirilgan `DEMAND_DEFAULT_STOP_MINUTES` va ekran «taxminan»
 * deydi.
 */
export function stopCycleMinutes(samples: number[]): { minutes: number; fromData: boolean } {
  const clean = samples.filter((m) => Number.isFinite(m) && m > 0 && m <= 120).sort((a, b) => a - b);
  if (clean.length < DEMAND_MIN_SAMPLES) {
    return { minutes: DEMAND_DEFAULT_STOP_MINUTES, fromData: false };
  }
  const mid = clean.length >> 1;
  const median = clean.length % 2 ? clean[mid] : (clean[mid - 1] + clean[mid]) / 2;
  return { minutes: Math.min(90, Math.max(5, Math.round(median))), fromData: true };
}

/**
 * - `short` — ishdagilar ulgurmaydi, yana `missing` kishi kerak;
 * - `enough` — aynan yetadi;
 * - `surplus` — ortiqcha (ish haqi asosan buyurtma soniga — xavotir EMAS,
 *   faqat ma'lumot);
 * - `idle` — bugun qilinadigan manzil yo'q;
 * - `closed` — ish oxirigacha vaqt qolmadi, hisob ma'nosiz.
 */
export type DemandStatus = 'short' | 'enough' | 'surplus' | 'idle' | 'closed';

export type DriverDemand = {
  status: DemandStatus;
  /** Bugun hali borilishi kerak bo'lgan mijoz manzillari. */
  stops: number;
  minutesPerStop: number;
  /** `minutesPerStop` korxona tarixidan (aks holda taxmin). */
  fromData: boolean;
  /** Ish oxirigacha qolgan daqiqa. */
  minutesLeft: number;
  /** Ish oxiri (Toshkent, `HH:MM`). */
  dayEnd: string;
  /** Kerakli haydovchilar; `idle` / `closed` da `null`. */
  needed: number | null;
  /** Ish kunini boshlaganlar (`isOnDuty`). */
  onDuty: number;
  /** `short` da — yana nechta kerak. */
  missing: number;
  /** Chaqirsa bo'ladiganlar: faol, ish kunini boshlamagan va ketmagan. */
  callable: number;
};

/**
 * Nechta haydovchi kerak — HOZIR, qolgan ish bo'yicha (foydalanuvchi:
 * «buyurtmalar kun davomida ko'payishi mumkin — ehtiyoj istalgan paytda
 * ma'lum bo'lsin»): qolgan manzillar × bitta manzil vaqti ÷ ish oxirigacha
 * qolgan vaqt. Mashina sig'imi va tirbandlik hisobga olinmaydi — natija
 * reja emas, signal.
 */
export function driverDemand(input: {
  stops: number;
  cycle: { minutes: number; fromData: boolean };
  onDuty: number;
  /** «Oxirgi buyurtmalar» ni bosganlar — `onDuty` ga kirmaydi. */
  finishing?: number;
  callable: number;
  now: Date;
  dayEnd: Date;
  dayEndLabel: string;
}): DriverDemand {
  const minutesLeft = Math.max(0, Math.floor((input.dayEnd.getTime() - input.now.getTime()) / 60_000));
  const base = {
    stops: input.stops,
    minutesPerStop: input.cycle.minutes,
    fromData: input.cycle.fromData,
    minutesLeft,
    dayEnd: input.dayEndLabel,
    onDuty: input.onDuty,
    finishing: input.finishing ?? 0,
    callable: input.callable,
  };
  if (input.stops === 0) return { ...base, status: 'idle', needed: null, missing: 0 };
  if (minutesLeft < DEMAND_MIN_MINUTES_LEFT) {
    return { ...base, status: 'closed', needed: null, missing: 0 };
  }
  const needed = Math.max(1, Math.ceil((input.stops * input.cycle.minutes) / minutesLeft));
  const missing = Math.max(0, needed - input.onDuty);
  const status: DemandStatus =
    missing > 0 ? 'short' : input.onDuty > needed ? 'surplus' : 'enough';
  return { ...base, status, needed, missing };
}

/**
 * Manzil sanaladimi: mijozga hali BORILISHI kerak. Olib kelishda gilam
 * mashinaga olinguncha, yetkazishda mijozga topshirilguncha. Sexga
 * topshirish / qaytarish — mijoz manzili emas.
 */
export function isPendingStop(phase: 'pickup' | 'delivery', step: DriverTaskStep['step']): boolean {
  if (phase === 'pickup') return step === 'pool' || step === 'assigned' || step === 'en_route';
  return step === 'pool' || step === 'assigned' || step === 'in_van' || step === 'en_route';
}
