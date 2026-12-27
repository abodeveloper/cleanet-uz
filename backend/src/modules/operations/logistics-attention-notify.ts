import { NotificationCategory } from '../../common/enums';
import { businessDayKeyOf } from '../../common/utils/business-time.util';
import type { RoutedNotification } from '../notifications/notification.types';
import type { AttentionItem, AttentionKind, DriverDemand } from './logistics-rules';

/**
 * Bitta skanda bir korxonaga shunchadan ortiq YANGI xabar ketmasin; qolgani
 * keyingi skanda ketadi (`LogisticsAttentionNotifier.scanCompany`).
 */
export const LOGISTICS_NOTIFY_MAX = 12;

const PHASE_UZ: Record<'pickup' | 'delivery', string> = {
  pickup: 'Olib kelish',
  delivery: 'Yetkazish',
};

/** To'xtash sababi (Telegram/push; ilova o'z tilida). */
const PAUSE_REASON_UZ: Record<string, string> = {
  fuel: 'Yoqilg‘i',
  lunch: 'Tushlik',
  repair: 'Ta’mir',
  other: 'Boshqa',
};

/** Push/Telegram uchun qisqa vaqt. */
export function logisticsDurationUz(minutes: number): string {
  const m = Math.max(1, Math.round(minutes));
  if (m < 60) return `${m} daqiqa`;
  const h = Math.floor(m / 60);
  const rem = m % 60;
  return rem === 0 ? `${h} soat` : `${h} soat ${rem} daqiqa`;
}

/**
 * Takrorlanmaslik kaliti — bir xil holat qayta yuborilmasin. Kalit DOIMIY
 * (bazada tozalanmaydi), shuning uchun u HODISANI aniqlashi kerak, odamni
 * emas: ilgari haydovchi kaliti faqat `driverId` edi va «joy kelmayapti»
 * har haydovchiga umrida bir marta ketardi. Haydovchi holati — kuniga
 * bitta, buyurtma holati — bosqichi (olib kelish / yetkazish) bilan.
 */
export function logisticsAttentionClaimKey(
  item: AttentionItem,
  now: Date = new Date(),
): string | null {
  switch (item.kind) {
    case 'pause_overrun':
      // Har TO'XTASHGA bitta xabar: kalit doimiy, faqat haydovchi bo'lsa
      // ikkinchi «qaytmadi» hech qachon yuborilmasdi.
      return item.driverId && item.pauseStartedAt
        ? `logistics:pause_overrun:${item.driverId}:${item.pauseStartedAt}`
        : null;
    case 'signal_lost':
    case 'absent_holds':
      return item.driverId
        ? `logistics:${item.kind}:${item.driverId}:${businessDayKeyOf(now)}`
        : null;
    case 'unassigned_overdue':
    case 'driver_overdue':
    case 'stuck_en_route':
    case 'stuck_in_van':
    case 'stuck_handover':
    case 'missing_coords':
      // Kechadan qolgani — yangi hodisa: kechagi xabardan keyin ham aytiladi.
      return item.orderId
        ? `logistics:${item.kind}:${item.orderId}${item.phase ? `:${item.phase}` : ''}${item.overnight ? ':overnight' : ''}`
        : null;
    default:
      return null;
  }
}

type Built = Omit<RoutedNotification, 'recipientId'>;

/**
 * Logistika «Diqqat» bandidan ichki xabar. Matn o‘zbekcha (Telegram/push);
 * ilova `msg` + parametrlar bo‘yicha tilga mos chizadi.
 */
export function buildLogisticsAttentionNotification(
  item: AttentionItem,
): Built | null {
  const type = `logistics_${item.kind}` as const;
  const duration =
    item.minutes != null ? logisticsDurationUz(item.minutes) : null;
  const phase = item.phase ? PHASE_UZ[item.phase] : null;
  const n = item.orderNumber;
  const driver = item.driverName ?? null;
  const customer = item.customerName ?? null;
  const url = item.orderId
    ? `/orders/${item.orderId}`
    : '/operations/logistics';

  const base = {
    category: NotificationCategory.TASK,
    type,
    watch: true as const,
    data: {
      msg: type,
      url,
      ...(n != null ? { orderNumber: n, n } : {}),
      ...(item.orderId ? { orderId: item.orderId } : {}),
      ...(customer ? { customer } : {}),
      ...(driver ? { driver, employee: driver } : {}),
      ...(phase ? { phase } : {}),
      ...(duration ? { duration } : {}),
      ...(item.orderNumbers?.length
        ? { orders: item.orderNumbers.map((x) => `№ ${x}`).join(', ') }
        : {}),
    },
  };

  switch (item.kind) {
    case 'unassigned_overdue':
      if (n == null || !phase || !duration) return null;
      return {
        ...base,
        title: `Haydovchisiz kechikdi — № ${n}`,
        body: `${phase} ${duration} kechikdi — haydovchi tayinlanmagan${customer ? ` · Mijoz: ${customer}` : ''}`,
      };
    case 'absent_holds':
      if (!driver || !item.orderNumbers?.length) return null;
      return {
        ...base,
        title: `${driver} ishda emas — qo‘lida buyurtma bor`,
        body: `Unda turibdi: ${item.orderNumbers.map((x) => `№ ${x}`).join(', ')}`,
      };
    case 'driver_overdue':
      if (n == null || !phase || !duration || !driver) return null;
      return {
        ...base,
        title: `Kechikkan vazifa — № ${n}`,
        body: `${phase} ${duration} kechikdi · Haydovchi: ${driver}`,
      };
    case 'stuck_en_route':
      if (n == null || !duration || !driver || !phase) return null;
      return {
        ...base,
        title: `Mijozga yetib bormadi — № ${n}`,
        body: `${phase}: ${duration}dan beri yo‘lda · Haydovchi: ${driver}`,
      };
    case 'stuck_in_van':
      if (n == null || !duration || !driver || !item.phase) return null;
      return {
        ...base,
        title: item.overnight
          ? `Kecha olingan gilam hali mashinada — № ${n}`
          : `Mashinada tiqilib qoldi — № ${n}`,
        body:
          item.phase === 'pickup'
            ? `${duration}dan beri mashinada, tsexga topshirilmagan · Haydovchi: ${driver}`
            : `${duration}dan beri mashinada, yetkazishga chiqilmagan · Haydovchi: ${driver}`,
      };
    case 'stuck_handover':
      if (n == null || !duration || !driver) return null;
      return {
        ...base,
        title: `Topshirish kutmoqda — № ${n}`,
        body:
          item.step === 'returning'
            ? `Qaytarilgan, ${duration}dan beri tsex tasdiqlamagan · Haydovchi: ${driver}`
            : `Tsexga topshirilgan, ${duration}dan beri qabul kutmoqda · Haydovchi: ${driver}`,
      };
    case 'signal_lost':
      if (!driver || !duration) return null;
      return {
        ...base,
        title: `${driver} — joy kelmayapti`,
        body: `Gilam qo‘lida, ${duration}dan beri signal yo‘q`,
      };
    case 'pause_overrun': {
      if (!driver || !duration || item.plannedMinutes == null) return null;
      const reason = PAUSE_REASON_UZ[item.pauseReason ?? ''] ?? PAUSE_REASON_UZ.other;
      const planned = logisticsDurationUz(item.plannedMinutes);
      return {
        ...base,
        title: `${driver} to‘xtashdan qaytmadi`,
        body: `Sabab: ${reason} · ${planned} edi, ${duration} o‘tdi`,
        // Matn Telegram/push uchun o'zbekcha; ilova esa kodlardan o'z
        // tilida chizadi (`pauseReason`, `plannedMinutes`, `elapsedMinutes`).
        data: {
          ...base.data,
          reason,
          planned,
          pauseReason: item.pauseReason ?? 'other',
          plannedMinutes: item.plannedMinutes,
          elapsedMinutes: item.minutes ?? 0,
        },
      };
    }
    case 'missing_coords':
      if (n == null) return null;
      return {
        ...base,
        title: `Xaritada nuqta yo‘q — № ${n}`,
        body: customer
          ? `Mijoz: ${customer} · Manzilni xaritada belgilang`
          : 'Manzilni xaritada belgilang',
      };
    default:
      return null;
  }
}

/**
 * Haydovchining O'ZIGA nusxa — u hal qila oladigan muammolar. Kuzatuvchi
 * nusxasidan farqi: «siz» deb yoziladi, keyingi qadamni aytadi va o'chirib
 * bo'lmaydi (`watch` yo'q). Ilgari kechikkanini 11 kishi bilardi, o'zi esa yo'q.
 *
 * «Joy kelmayapti» bu yerda YO'Q: joy mashina trackeridan kelsa haydovchi uni
 * tuzata olmaydi. Topshirish kutishi — tsexning ishi, haydovchiniki emas.
 */
export function buildDriverOwnNotification(item: AttentionItem): Built | null {
  const duration = item.minutes != null ? logisticsDurationUz(item.minutes) : null;
  const n = item.orderNumber;
  const phase = item.phase ? PHASE_UZ[item.phase] : null;
  const customer = item.customerName ? `Mijoz: ${item.customerName}` : null;
  const text = (...parts: (string | null)[]) => parts.filter(Boolean).join(' · ');
  const watcher = buildLogisticsAttentionNotification(item);
  if (!item.driverId || !watcher || !duration) return null;
  const make = (title: string, body: string): Built => ({
    category: watcher.category,
    type: watcher.type,
    title,
    body,
    data: { ...watcher.data, msg: `${watcher.type}_mine`, url: '/tasks' },
  });
  switch (item.kind) {
    case 'driver_overdue':
      return make(
        `Vazifangiz kechikdi — № ${n}`,
        text(`${phase} ${duration} kechikdi`, customer, 'Mijozga qo‘ng‘iroq qilib, vaqtni kelishing'),
      );
    case 'stuck_en_route':
      return make(
        `Mijozga hali yetib bormadingiz — № ${n}`,
        text(`${phase}: ${duration}dan beri yo‘lda`, customer, 'Yetib borgan bo‘lsangiz, «Yetib keldim»ni bosing'),
      );
    case 'stuck_in_van':
      return {
        ...make(
          `Gilam hali mashinangizda — № ${n}`,
          text(`${duration}dan beri mashinada`, customer, 'Topshirgan bo‘lsangiz, buyurtmada belgilang'),
        ),
        // Tunab qolgani yarim tunda aniqlanadi — telefon uyg'otmasin, ertalab
        // «Hozir» sahifasi baribir shundan boshlanadi.
        ...(item.overnight ? { quiet: true } : {}),
      };
    case 'pause_overrun':
      return make(
        'To‘xtash vaqtingiz tugadi',
        text(
          item.plannedMinutes != null ? `${logisticsDurationUz(item.plannedMinutes)} degandingiz` : null,
          `${duration} o‘tdi`,
          'Yo‘lga tushsangiz, «Davom etish»ni bosing',
        ),
      );
    default:
      return null;
  }
}

/** Tashrif mos kelmadi — amal paytida haydovchi mijozdan uzoqda. */
export function buildVisitMismatchNotification(input: {
  orderId: string;
  orderNumber: number;
  customerName: string | null;
  driverName: string | null;
  leg: 'pickup' | 'delivery';
  distanceM: number;
}): Built {
  const phase = PHASE_UZ[input.leg];
  return {
    category: NotificationCategory.TASK,
    type: 'logistics_visit_mismatch',
    watch: true,
    title: `Tashrif mos kelmadi — № ${input.orderNumber}`,
    body: [
      `${phase} · ${input.distanceM} m uzoqda`,
      input.driverName ? `Haydovchi: ${input.driverName}` : null,
      input.customerName ? `Mijoz: ${input.customerName}` : null,
    ]
      .filter(Boolean)
      .join(' · '),
    data: {
      msg: 'logistics_visit_mismatch',
      url: `/orders/${input.orderId}`,
      orderId: input.orderId,
      orderNumber: input.orderNumber,
      n: input.orderNumber,
      phase,
      distance: `${input.distanceM} m`,
      ...(input.driverName
        ? { driver: input.driverName, employee: input.driverName }
        : {}),
      ...(input.customerName ? { customer: input.customerName } : {}),
    },
  };
}

export const LOGISTICS_ATTENTION_KINDS: AttentionKind[] = [
  'unassigned_overdue',
  'absent_holds',
  'driver_overdue',
  'stuck_en_route',
  'stuck_in_van',
  'stuck_handover',
  'signal_lost',
  'pause_overrun',
  'missing_coords',
];

/**
 * «Haydovchi yetmayapti» — dispetcher va rahbarga, QAROR kerak (darajasiz).
 * Kalit kun + yetishmagan son: bir xil holat qayta yuborilmaydi, ehtiyoj
 * OSHSA (buyurtmalar ko'paydi) yana xabar qilinadi.
 */
export function driverShortageClaimKey(demand: DriverDemand, now: Date = new Date()): string | null {
  if (demand.status !== 'short' || demand.missing < 1) return null;
  return `logistics:driver_shortage:${businessDayKeyOf(now)}:${demand.missing}`;
}

export function buildDriverShortageNotification(demand: DriverDemand): Built | null {
  if (demand.status !== 'short' || demand.needed == null) return null;
  const type = 'logistics_driver_shortage';
  return {
    category: NotificationCategory.TASK,
    type,
    // Operatorda «Umumiy» yorlig'ida bitta qator: kuniga uch marta yangisi kelardi.
    shared: true,
    repeatKey: 'driver_shortage',
    title: `Haydovchi yetmayapti — yana ${demand.missing} kishi kerak`,
    body: [
      `Bugun ${demand.stops} ta manzil qoldi`,
      `Ishda: ${demand.onDuty} kishi`,
      demand.callable > 0 ? 'Logistikada «Haydovchilarni chaqirish»' : null,
    ]
      .filter(Boolean)
      .join(' · '),
    data: {
      msg: demand.callable > 0 ? type : `${type}_none`,
      url: '/operations/logistics',
      stops: demand.stops,
      needed: demand.needed,
      missing: demand.missing,
      onDuty: demand.onDuty,
    },
  };
}
