/**
 * Holatlar lug'ati — MA'LUMOT qatlami (komponentsiz).
 *
 * Web dialog ham, mobil varaq ham shu ro'yxatdan chizadi: tushuntirish matni
 * ikki joyda ikki xil bo'lib ketmasin. Bu yerga JSX qo'shilmaydi.
 */
import { ORDER_STATUS_FLOW, ON_SITE_ORDER_STATUS_FLOW } from '@/lib/order-status-flow';
import { WAIVER_TYPE_IDS, type WaiverTypeId } from '@/lib/waiver-types';

export type GlossaryEntry = {
  badgeStatus: string;
  label: string;
  /**
   * Telefondagi nom — tab telefonda qisqa yozilsa (`tabQueueShort`), oyna
   * ham AYNAN shuni ko'rsatsin: aks holda tabda «Bajarildi», izohda
   * «Bajarilgan ishlarim» turardi (foydalanuvchi ko'rsatgan).
   */
  shortLabel?: string;
  description: string;
};

export type StatusGlossaryVariant =
  | 'order'
  | 'orders'
  | 'intake'
  | 'driver'
  | 'on_site'
  | 'washer'
  | 'packager'
  | 'operator'
  | 'payment'
  | 'expense'
  | 'waiver';

// Sexga qabul (pending_intake) alohida "Qabul qilish" sahifasida tushuntiriladi —
// bu yerda faqat ombor hold holatlari qoladi.
const STORAGE_STATUSES = ['pending_storage', 'in_storage'] as const;

// Sexga qabul niyatlari (nega buyum qaytdi) — glossariyda izohlash uchun.
export const INTAKE_INTENTS: {
  key: string;
  reason: 'pickup' | 'rework' | 'not_accepted';
  disposition?: 'storage' | 'rewash' | 'reschedule' | null;
}[] = [
  { key: 'pickup', reason: 'pickup' },
  { key: 'rework', reason: 'rework' },
  { key: 'storage', reason: 'not_accepted', disposition: 'storage' },
  { key: 'reschedule', reason: 'not_accepted', disposition: 'reschedule' },
  { key: 'unknown', reason: 'not_accepted', disposition: null },
];

export { ORDER_STATUS_FLOW, ON_SITE_ORDER_STATUS_FLOW };

function buildStorageEntries(
  t: (key: string) => string,
  orderStatus: Record<string, string>,
): GlossaryEntry[] {
  return STORAGE_STATUSES.map((status) => ({
    badgeStatus: status,
    label: orderStatus[status] ?? status,
    description: t(`statusGlossary.order.${status}`),
  }));
}

export function buildOrderEntries(
  t: (key: string) => string,
  orderStatus: Record<string, string>,
): GlossaryEntry[] {
  const flow = ORDER_STATUS_FLOW.map((status) => ({
    badgeStatus: status,
    label: orderStatus[status] ?? status,
    description: t(`statusGlossary.order.${status}`),
  }));
  return [...flow, ...buildStorageEntries(t, orderStatus)];
}

function buildDriverEntries(t: (key: string) => string): GlossaryEntry[] {
  const taskLabels = {
    pickupPending: t('tasks.driver.taskStatus.pickupPending'),
    pickupEnRoute: t('tasks.driver.taskStatus.pickupEnRoute'),
    pickupInVan: t('tasks.driver.taskStatus.pickupInVan'),
    pickupPendingIntake: t('tasks.driver.taskStatus.pickupPendingIntake'),
    pickupAccepted: t('tasks.driver.taskStatus.pickupAccepted'),
    deliveryScheduled: t('tasks.driver.taskStatus.deliveryScheduled'),
    deliveryEnRoute: t('tasks.driver.taskStatus.deliveryEnRoute'),
    deliveryInVan: t('tasks.driver.taskStatus.deliveryInVan'),
    deliveryPendingIntake: t('tasks.driver.taskStatus.deliveryPendingIntake'),
    deliveryDone: t('tasks.driver.taskStatus.deliveryDone'),
  };

  return [
    {
      badgeStatus: 'driver_pickup_pending',
      label: taskLabels.pickupPending,
      description: t('statusGlossary.driver.pickupPending'),
    },
    {
      badgeStatus: 'driver_pickup_en_route',
      label: taskLabels.pickupEnRoute,
      description: t('statusGlossary.driver.pickupEnRoute'),
    },
    {
      badgeStatus: 'driver_pickup_in_van',
      label: taskLabels.pickupInVan,
      description: t('statusGlossary.driver.pickupInVan'),
    },
    {
      badgeStatus: 'driver_pickup_pending_intake',
      label: taskLabels.pickupPendingIntake,
      description: t('statusGlossary.driver.pickupPendingIntake'),
    },
    {
      badgeStatus: 'driver_pickup_accepted',
      label: taskLabels.pickupAccepted,
      description: t('statusGlossary.driver.pickupAccepted'),
    },
    {
      badgeStatus: 'driver_delivery_scheduled',
      label: taskLabels.deliveryScheduled,
      description: t('statusGlossary.driver.deliveryScheduled'),
    },
    {
      badgeStatus: 'driver_delivery_in_van',
      label: taskLabels.deliveryInVan,
      description: t('statusGlossary.driver.deliveryInVan'),
    },
    {
      badgeStatus: 'driver_delivery_en_route',
      label: taskLabels.deliveryEnRoute,
      description: t('statusGlossary.driver.deliveryEnRoute'),
    },
    {
      badgeStatus: 'driver_delivery_pending_intake',
      label: taskLabels.deliveryPendingIntake,
      description: t('statusGlossary.driver.deliveryPendingIntake'),
    },
    {
      badgeStatus: 'driver_delivery_done',
      label: taskLabels.deliveryDone,
      description: t('statusGlossary.driver.deliveryDone'),
    },
  ];
}

export function buildOnSiteEntries(t: (key: string) => string): GlossaryEntry[] {
  return [
    {
      badgeStatus: 'pending',
      label: t('orderStatusOnSite.pending'),
      description: t('statusGlossary.on_site.pending'),
    },
    {
      badgeStatus: 'in_transit',
      label: t('orderStatusOnSite.in_transit'),
      description: t('statusGlossary.on_site.in_transit'),
    },
    {
      badgeStatus: 'washing',
      label: t('orderStatusOnSite.washing'),
      description: t('statusGlossary.on_site.washing'),
    },
    {
      badgeStatus: 'completed',
      label: t('orderStatusOnSite.completed'),
      description: t('statusGlossary.on_site.completed'),
    },
  ];
}

function buildWasherEntries(t: (key: string) => string): GlossaryEntry[] {
  return [
    {
      badgeStatus: 'queued',
      label: t('tasks.queue.tabQueued'),
      shortLabel: t('tasks.queue.tabQueueShort'),
      description: t('statusGlossary.washer.queued'),
    },
    {
      badgeStatus: 'washing',
      label: t('tasks.queue.tabWashing'),
      description: t('statusGlossary.washer.washing'),
    },
    {
      badgeStatus: 'washed',
      label: t('tasks.queue.tabDone'),
      shortLabel: t('tasks.queue.tabDoneShort'),
      description: t('statusGlossary.washer.done'),
    },
  ];
}

function buildPackagerEntries(t: (key: string) => string): GlossaryEntry[] {
  return [
    {
      badgeStatus: 'washed',
      label: t('tasks.queue.tabPackagingQueue'),
      shortLabel: t('tasks.queue.tabQueueShort'),
      description: t('statusGlossary.packager.queue'),
    },
    {
      badgeStatus: 'packaging',
      label: t('tasks.queue.tabPackaging'),
      description: t('statusGlossary.packager.packaging'),
    },
    {
      badgeStatus: 'packaged',
      label: t('tasks.queue.tabDone'),
      shortLabel: t('tasks.queue.tabDoneShort'),
      description: t('statusGlossary.packager.done'),
    },
  ];
}

function buildOperatorEntries(
  t: (key: string) => string,
  orderStatus: Record<string, string>,
): GlossaryEntry[] {
  const ready = (['packaged', 'ready_for_delivery'] as const).map((status) => ({
    badgeStatus: status,
    label: orderStatus[status] ?? status,
    description: t(`statusGlossary.operator.${status}`),
  }));
  return [...ready, ...buildStorageEntries(t, orderStatus)];
}

function buildPaymentEntries(t: (key: string) => string): GlossaryEntry[] {
  return (['pending', 'completed', 'failed', 'refunded'] as const).map((status) => ({
    badgeStatus: status,
    label: t(`finance.income.status.${status}`),
    description: t(`statusGlossary.payment.${status}`),
  }));
}

function buildExpenseEntries(t: (key: string) => string): GlossaryEntry[] {
  return (['pending', 'approved', 'rejected'] as const).map((status) => ({
    badgeStatus: status,
    label: t(`expenses.status.${status}`),
    description: t(`statusGlossary.expense.${status}`),
  }));
}

function buildWaiverEntries(t: (key: string) => string): GlossaryEntry[] {
  return WAIVER_TYPE_IDS.map((id: WaiverTypeId) => ({
    badgeStatus: id,
    label: t(`waiver.types.${id}`),
    description: t(`statusGlossary.waiver.${id}`),
  }));
}

export function getEntries(
  variant: StatusGlossaryVariant,
  t: (key: string) => string,
  orderStatus: Record<string, string>,
): GlossaryEntry[] {
  switch (variant) {
    case 'intake':
      return []; // Faqat qabul niyatlari ko'rsatiladi (status ro'yxati emas).
    case 'driver':
      return buildDriverEntries(t);
    case 'on_site':
      return buildOnSiteEntries(t);
    case 'orders':
      // Buyurtmalar ro'yxati — sex + joyida alohida bo‘limlarda.
      return [];
    case 'washer':
      return buildWasherEntries(t);
    case 'packager':
      return buildPackagerEntries(t);
    case 'operator':
      return buildOperatorEntries(t, orderStatus);
    case 'payment':
      return buildPaymentEntries(t);
    case 'expense':
      return buildExpenseEntries(t);
    case 'waiver':
      return buildWaiverEntries(t);
    default:
      return buildOrderEntries(t, orderStatus);
  }
}
