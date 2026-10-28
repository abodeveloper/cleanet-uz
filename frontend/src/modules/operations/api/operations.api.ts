import { api } from '@/api';
import type { BoardVisit } from '@/modules/driver-tracking/utils/order-visit';

export type OpsUrgency = 'overdue' | 'today' | 'upcoming' | null;

export type LogisticsOrderCard = {
  id: string;
  orderNumber: number;
  status: string;
  orderType: string;
  isUrgent: boolean;
  urgentReason?: string | null;
  promisedAt?: string | null;
  deadlineAt?: string | null;
  customerName: string;
  customerPhone: string | null;
  address: string | null;
  addressDetails?: string | null;
  scheduledAt: string | null;
  phase: 'pickup' | 'delivery';
  /** Eski uch bosqich — yangi ekran `step` ni o'qiydi. */
  stage: 'pool' | 'assigned' | 'en_route';
  /** Haydovchi ekranidagi qadam (server `logistics-rules.ts`). */
  step: LogisticsStep;
  driverId: string | null;
  urgency: OpsUrgency;
  /** Kelishilgan VAQT o'tgan — `urgency` esa kun bo'yicha. */
  late: boolean;
  orphan?: boolean;
  /** Joriy qadam boshlangan payt — «qancha vaqtdan beri». */
  since: string | null;
  customerLat: number | null;
  customerLng: number | null;
  /** Haydovchi mijoz oldida / «Joy mos emas» — joydan (server `boardVisit`). */
  visit?: BoardVisit | null;
  /** Haydovchi reysidagi o'rni (eski serverda yo'q). */
  stopRank?: number | null;
};

export type LogisticsStep =
  | 'pool'
  | 'assigned'
  | 'en_route'
  | 'in_van'
  | 'handed_over'
  | 'returning';

export type LogisticsAttentionKind =
  | 'unassigned_overdue'
  | 'absent_holds'
  | 'driver_overdue'
  | 'stuck_en_route'
  | 'stuck_in_van'
  | 'stuck_handover'
  | 'signal_lost'
  | 'missing_coords';

export type LogisticsAttentionItem = {
  kind: LogisticsAttentionKind;
  severity: 'bad' | 'warn';
  orderId?: string;
  orderNumber?: number;
  customerName?: string;
  phase?: 'pickup' | 'delivery';
  step?: LogisticsStep;
  driverId?: string;
  driverName?: string;
  driverPhone?: string;
  minutes?: number;
  orderNumbers?: number[];
};

export type DriverPresence = 'working' | 'left' | 'off';
export type DriverPresenceSource = 'attendance' | 'vehicle' | 'activity' | 'orders';

export type LogisticsDriverSteps = {
  pickupAssigned: number;
  pickupEnRoute: number;
  pickupInVan: number;
  pickupHandedOver: number;
  deliveryAssigned: number;
  deliveryInVan: number;
  deliveryEnRoute: number;
  deliveryReturning: number;
};

export type LogisticsDriver = {
  workerId: string;
  workerName: string;
  phone: string;
  /** Profil rasmi (eski serverda yo'q). */
  avatarUrl?: string | null;
  presence: DriverPresence;
  presenceSource: DriverPresenceSource | null;
  checkedInAt: string | null;
  checkedOutAt: string | null;
  vehicle: { id: string; name: string; plateNumber: string | null } | null;
  steps: LogisticsDriverSteps;
  /** Bugungi oxirgi joy — telefon yoki mashina trackeri (eng yangisi). */
  location: {
    lat: number;
    lng: number;
    at: string;
    source: 'phone' | 'vehicle';
  } | null;
  /** Bugun olib kelgan / yetkazgan buyurtmalari. */
  doneToday: number;
  /** Gilam qo'lida (mashinada / yo'lda) bo'lgan buyurtmalar. */
  onHand: number;
  status: 'idle' | 'busy';
  totalActive: number;
  overdue: number;
  pickup: {
    assigned: number;
    enRoute: number;
    orders: LogisticsOrderCard[];
  };
  delivery: {
    assigned: number;
    enRoute: number;
    overdue: number;
    orders: LogisticsOrderCard[];
  };
};

export type LogisticsReport = {
  summary: {
    attendanceEnabled: boolean;
    driversWorking: number;
    driversLeft: number;
    driversOff: number;
    driversOnRoad: number;
    overdueWaiting: number;
    driversTotal: number;
    driversBusy: number;
    driversIdle: number;
    pickupPool: number;
    pickupAssigned: number;
    pickupEnRoute: number;
    deliveryPool: number;
    deliveryAssigned: number;
    deliveryEnRoute: number;
    overduePickup: number;
    overdueDelivery: number;
    overdue: number;
    orphanCount: number;
    busiestDriverName: string | null;
    busiestDriverOrders: number;
  };
  today: { done: number; pickedUp: number; delivered: number; planned: number };
  /** Korxona sozlamasi («Muddat va eslatma → Logistika»). */
  limits: { inVanMinutes: number; handoverMinutes: number; signalMinutes: number };
  /** «Diqqat talab qiladi» — server qoidasi (`logistics-rules.ts`). */
  attention: LogisticsAttentionItem[];
  drivers: LogisticsDriver[];
  unassigned: {
    pickup: LogisticsOrderCard[];
    delivery: LogisticsOrderCard[];
  };
  refreshedAt: string;
};

export type WorkshopItemCard = {
  itemId: string;
  shortId: string;
  orderId: string;
  orderNumber: number;
  serviceName: string;
  customerName: string;
  itemStatus: string;
  isRewash: boolean;
  orderType: string;
  isUrgent: boolean;
  urgentReason?: string | null;
  promisedAt?: string | null;
  deliveryScheduledAt?: string | null;
  deadlineAt?: string | null;
  urgency?: 'overdue' | 'today' | 'upcoming' | null;
  updatedAt: string;
  durationMinutes: number;
  isStuck: boolean;
  /** Sexdagi joy, quritish joyi va javon raqami. */
  intakeLocation: string | null;
  dryingLocation: string | null;
  rackNumber: string | null;
  isLead?: boolean;
  share?: string | null;
  workerIds?: string[];
  workerShares?: { workerId: string; share: string }[];
  leadWorkerId?: string | null;
};

export type WorkshopWorker = {
  workerId: string;
  workerName: string;
  phone: string;
  status: 'idle' | 'working';
  activeCount: number;
  items: WorkshopItemCard[];
};

export type WorkshopReport = {
  summary: {
    washersTotal: number;
    washersWorking: number;
    washersIdle: number;
    packagersTotal: number;
    packagersWorking: number;
    packagersIdle: number;
    washQueued: number;
    washing: number;
    packQueued: number;
    packaging: number;
    rewashCount: number;
    stuckCount: number;
    busiestWasherName: string | null;
    busiestWasherItems: number;
    busiestPackagerName: string | null;
    busiestPackagerItems: number;
  };
  washers: WorkshopWorker[];
  packagers: WorkshopWorker[];
  queues: {
    wash: WorkshopItemCard[];
    pack: WorkshopItemCard[];
  };
  refreshedAt: string;
};

export const operationsApi = {
  logistics: () => api.get<LogisticsReport>('/operations/logistics').then((r) => r.data),
  workshop: () => api.get<WorkshopReport>('/operations/workshop').then((r) => r.data),
};
