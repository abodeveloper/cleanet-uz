import { NotificationCategory } from '../../common/enums';
import type { RoutedNotification } from '../notifications/notification.types';
import type { AttentionItem, AttentionKind } from './logistics-rules';

/** Bitta skanda bir korxonaga shunchadan ortiq xabar ketmasin. */
export const LOGISTICS_NOTIFY_MAX = 12;

const PHASE_UZ: Record<'pickup' | 'delivery', string> = {
  pickup: 'Olib kelish',
  delivery: 'Yetkazish',
};

/** Push/Telegram uchun qisqa vaqt. */
export function logisticsDurationUz(minutes: number): string {
  const m = Math.max(1, Math.round(minutes));
  if (m < 60) return `${m} daqiqa`;
  const h = Math.floor(m / 60);
  const rem = m % 60;
  return rem === 0 ? `${h} soat` : `${h} soat ${rem} daqiqa`;
}

/** Takrorlanmaslik kaliti — bir xil holat qayta yuborilmasin. */
export function logisticsAttentionClaimKey(item: AttentionItem): string | null {
  switch (item.kind) {
    case 'signal_lost':
    case 'absent_holds':
      return item.driverId
        ? `logistics:${item.kind}:${item.driverId}`
        : null;
    case 'unassigned_overdue':
    case 'driver_overdue':
    case 'stuck_en_route':
    case 'stuck_in_van':
    case 'stuck_handover':
    case 'missing_coords':
      return item.orderId ? `logistics:${item.kind}:${item.orderId}` : null;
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
        ? { orders: item.orderNumbers.map((x) => `#${x}`).join(', ') }
        : {}),
    },
  };

  switch (item.kind) {
    case 'unassigned_overdue':
      if (n == null || !phase || !duration) return null;
      return {
        ...base,
        title: `Haydovchisiz kechikdi — #${n}`,
        body: `${phase} ${duration} kechikdi — haydovchi tayinlanmagan${customer ? ` · Mijoz: ${customer}` : ''}`,
      };
    case 'absent_holds':
      if (!driver || !item.orderNumbers?.length) return null;
      return {
        ...base,
        title: `${driver} ishda emas — qo‘lida buyurtma bor`,
        body: `Unda turibdi: ${item.orderNumbers.map((x) => `#${x}`).join(', ')}`,
      };
    case 'driver_overdue':
      if (n == null || !phase || !duration || !driver) return null;
      return {
        ...base,
        title: `Kechikkan vazifa — #${n}`,
        body: `${phase} ${duration} kechikdi · Haydovchi: ${driver}`,
      };
    case 'stuck_en_route':
      if (n == null || !duration || !driver || !phase) return null;
      return {
        ...base,
        title: `Mijozga yetib bormadi — #${n}`,
        body: `${phase}: ${duration}dan beri yo‘lda · Haydovchi: ${driver}`,
      };
    case 'stuck_in_van':
      if (n == null || !duration || !driver || !item.phase) return null;
      return {
        ...base,
        title: `Mashinada tiqilib qoldi — #${n}`,
        body:
          item.phase === 'pickup'
            ? `${duration}dan beri mashinada, sexga topshirilmagan · Haydovchi: ${driver}`
            : `${duration}dan beri mashinada, yetkazishga chiqilmagan · Haydovchi: ${driver}`,
      };
    case 'stuck_handover':
      if (n == null || !duration || !driver) return null;
      return {
        ...base,
        title: `Topshirish kutmoqda — #${n}`,
        body:
          item.step === 'returning'
            ? `Qaytarilgan, ${duration}dan beri sex tasdiqlamagan · Haydovchi: ${driver}`
            : `Sexga topshirilgan, ${duration}dan beri qabul kutmoqda · Haydovchi: ${driver}`,
      };
    case 'signal_lost':
      if (!driver || !duration) return null;
      return {
        ...base,
        title: `${driver} — joy kelmayapti`,
        body: `Gilam qo‘lida, ${duration}dan beri signal yo‘q`,
      };
    case 'missing_coords':
      if (n == null) return null;
      return {
        ...base,
        title: `Xaritada nuqta yo‘q — #${n}`,
        body: customer
          ? `Mijoz: ${customer} · Manzilni xaritada belgilang`
          : 'Manzilni xaritada belgilang',
      };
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
    title: `Tashrif mos kelmadi — #${input.orderNumber}`,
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
  'missing_coords',
];
