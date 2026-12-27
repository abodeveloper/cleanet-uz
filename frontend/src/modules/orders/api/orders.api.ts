import type {
  DriverRouteMode,
  DriverRouteState,
  DriverTripView,
  TripPauseReason,
  TripReturnReason,
} from '../utils/driver-trip';
import type { SlotMap } from '../utils/slot-layouts';
import type { RouteEstimate } from '../utils/driver-route-plan';
import type { TimeWindowKind } from '../utils/time-window';
import { timeWindowFields } from '../utils/time-window';
import { api } from '@/api';
import { announceWorkStarted } from '../../attendance/work-start-nudge';
import { fromDatetimeLocalValue } from '@/lib/format-date';
import { buildDiscountPayload } from '../lib/discount-payload';
import { buildPaymentPayload } from '../lib/payment-payload';
import type { CompletePaymentFormData, CreateOrderFormData } from '../schemas/order.schema';
import type {
  SetOrderUrgentFormData,
  UpdateOrderAdminPayload,
} from '../schemas/admin-order.schema';
import type { PaginatedResponse } from '@/api/types';
import type {
  AssignDeliveryPayload,
  DriverTask,
  OperatorReadyOrder,
  Order,
  OrderDetail,
  OrderFormData,
  PickupLinePayload,
  IntakeExtraLinePayload,
  QueueItem,
  RewashHistoryEntry,
  ItemDetail,
  TasksSummary,
  IntakeOrder,
  IntakeCounts,
  WarehouseOrder,
  WarehouseCounts,
  WorkshopLocationItem,
  WorkshopLocationCounts,
  OperatorReadyCounts,
  OwnOrders,
  OpsQueueCounts,
  OrderViewCounts,
} from '../types/order.types';

/**
 * Ish boshlandi (yuvish, qadoqlash, buyurtmani olish, joyida ish) —
 * davomat eslatmasi uchun signal. Faqat MUVAFFAQIYATLI javobdan keyin.
 */
const workStarted = <T>(r: { data: T }): T => {
  announceWorkStarted();
  return r.data;
};

export type DriverRoutePhase = 'pickup' | 'delivery';

export const ordersApi = {
  getById: (id: string) =>
    api.get<OrderDetail>(`/orders/${id}`).then((r) => r.data),

  getRewashHistory: (itemId: string) =>
    api
      .get<RewashHistoryEntry[]>(`/orders/items/${itemId}/rewash-history`)
      .then((r) => r.data),

  getItemDetail: (itemId: string) =>
    api.get<ItemDetail>(`/orders/items/${itemId}/detail`).then((r) => r.data),

  create: (data: CreateOrderFormData) => {
    const payload: Record<string, unknown> = {
      customerId: data.customerId,
      fulfillmentMode: data.fulfillmentMode,
      notes: data.notes || undefined,
      orderType: data.orderType,
      isUrgent: data.isUrgent || undefined,
      urgentReason: data.isUrgent
        ? data.urgentReason?.trim() || undefined
        : undefined,
      promisedAt: fromDatetimeLocalValue(data.promisedAt) || undefined,
    };
    if (data.fulfillmentMode === 'on_site') {
      payload.onSiteWasherId = data.onSiteWasherId || undefined;
    } else {
      payload.pickupMode = data.pickupMode;
      payload.deliveryMode = data.deliveryMode;
    }
    if (data.fulfillmentMode === 'workshop' && data.pickupMode === 'driver') {
      payload.driverId = data.driverId || undefined;
      payload.driverNote = data.driverNote?.trim() || undefined;
    }
    if (data.fulfillmentMode === 'workshop' && data.deliveryMode === 'driver') {
      const deliveryDriverId =
        data.sameAsPickupDriver && data.pickupMode === 'driver'
          ? data.driverId
          : data.deliveryDriverId;
      payload.deliveryDriverId = deliveryDriverId || undefined;
    }

    Object.assign(payload, buildDiscountPayload(data));

    return api.post<Order>('/orders', payload).then((r) => r.data);
  },

  getTasksSummary: (department?: "wash" | "pack") =>
    api
      .get<TasksSummary>('/orders/tasks/summary', {
        params: department ? { department } : undefined,
      })
      .then((r) => r.data),

  getMyDriverTasks: (params?: Record<string, unknown>) =>
    api
      .get<PaginatedResponse<DriverTask>>('/orders/my-tasks', { params })
      .then((r) => r.data),

  getDeliveryUrgencyCounts: (params?: Record<string, unknown>) =>
    api
      .get<WarehouseCounts>('/orders/my-tasks/urgency-counts', { params })
      .then((r) => r.data),

  getOperatorReady: (params?: Record<string, unknown>) =>
    api
      .get<PaginatedResponse<OperatorReadyOrder>>('/orders/operator-ready', { params })
      .then((r) => r.data),

  getOpsQueueCounts: () =>
    api.get<OpsQueueCounts>('/orders/ops-counts').then((r) => r.data),

  /** Ro'yxat chiplari uchun sonlar — ro'yxatning O'ZI bilan bir xil filtrlar. */
  getOrderViewCounts: (params?: Record<string, unknown>) =>
    api
      .get<OrderViewCounts>('/orders/counts', { params })
      .then((r) => r.data),

  /** Muddati eng oldin o'tgan ochiq buyurtma. */
  oldestLate: () =>
    api
      .get<{ data: Order[] }>('/orders', { params: { open: 'true', deadline: 'overdue', sortBy: 'deadline', sortOrder: 'asc', limit: 1 } })
      .then((r) => r.data.data[0] ?? null),

  myAttention: () =>
    api.get<OwnOrders>('/orders/my-attention').then((r) => r.data),

  getOperatorReadyCounts: () =>
    api
      .get<OperatorReadyCounts>('/orders/operator-ready/counts')
      .then((r) => r.data),

  claimPickup: (orderId: string) =>
    api.post(`/orders/${orderId}/claim`).then(workStarted),

  failPickupVisit: (orderId: string, body: { reason: string; note?: string }) =>
    api.post(`/orders/${orderId}/visit-failed`, body).then((r) => r.data),
  releaseClaim: (orderId: string, body?: { reason?: string; note?: string }) =>
    api.post(`/orders/${orderId}/release-claim`, body ?? {}).then((r) => r.data),

  claimDelivery: (orderId: string) =>
    api.post(`/orders/${orderId}/claim-delivery`).then(workStarted),

  releaseDeliveryClaim: (orderId: string, body?: { reason?: string; note?: string }) =>
    api.post(`/orders/${orderId}/release-delivery-claim`, body ?? {}).then((r) => r.data),

  /** Haydovchi mijoz bilan yangi vaqt kelishadi — biriktirish saqlanadi. */
  driverReschedule: (
    orderId: string,
    body: {
      leg: 'pickup' | 'delivery';
      scheduledAt: string;
      windowEnd?: string | null;
      windowKind?: TimeWindowKind | null;
      note?: string;
    },
  ) => api.post(`/orders/${orderId}/driver-reschedule`, body).then((r) => r.data),

  confirmEnRoute: (orderId: string) =>
    api.post(`/orders/${orderId}/confirm-en-route`).then((r) => r.data),

  undoEnRoute: (orderId: string) =>
    api.post(`/orders/${orderId}/undo-en-route`).then((r) => r.data),

  confirmPickupInVan: (orderId: string) =>
    api.post(`/orders/${orderId}/confirm-in-van`).then((r) => r.data),

  undoPickupInVan: (orderId: string) =>
    api.post(`/orders/${orderId}/undo-in-van`).then((r) => r.data),

  recordPickupItems: (orderId: string, lines: PickupLinePayload[]) =>
    api.post(`/orders/${orderId}/pickup-items`, { lines }).then((r) => r.data),

  /** Haydovchi: mijoz uyida standart ↔ tezkor. */
  updatePickupOrderType: (
    orderId: string,
    orderType: 'standard' | 'express',
  ) =>
    api
      .patch<OrderDetail>(`/orders/${orderId}/pickup-order-type`, { orderType })
      .then((r) => r.data),

  setPickupItemEvidence: (
    itemId: string,
    data: { photos?: string[]; note?: string },
  ) =>
    api.patch(`/orders/items/${itemId}/pickup-evidence`, data).then((r) => r.data),

  completePickup: (orderId: string) =>
    api.post(`/orders/${orderId}/complete-pickup`).then((r) => r.data),

  /** Sexga topshirishni bekor qilish — qabul hali tasdiqlanmagan. */
  undoCompletePickup: (orderId: string) =>
    api.post(`/orders/${orderId}/complete-pickup/undo`).then((r) => r.data),

  addOrderItems: (orderId: string, lines: PickupLinePayload[]) =>
    api.post(`/orders/${orderId}/items`, { lines }).then((r) => r.data),

  startDelivery: (orderId: string) =>
    api.post(`/orders/${orderId}/start-delivery`).then((r) => r.data),

  /**
   * Haydovchi reysi tartibi — `delivery` («Mashinada») yoki `pickup`
   * («Menda»). Ikkala bosqich bir xil shakldagi endpointlar.
   */
  moveDriverStop: (
    phase: DriverRoutePhase,
    orderId: string,
    direction: 'up' | 'down',
  ) =>
    api
      .post(`/orders/${orderId}/${phase}-stop/move`, { direction })
      .then((r) => r.data),

  reorderDriverStops: (phase: DriverRoutePhase, orderIds: string[]) =>
    api.put(`/orders/driver/${phase}-stops`, { orderIds }).then((r) => r.data),

  /** Reys taxmini — EKRANDAGI tartib bo'yicha (`driver-route-plan.ts`). */
  driverRoutePlan: (phase: DriverRoutePhase, orderIds: string[]) =>
    api
      .post(`/orders/driver/${phase}-stops/plan`, { orderIds })
      .then((r) => r.data as RouteEstimate),

  /** «Bugungi reys» — olib kelish va yetkazish bitta ro'yxatda (`DriverRouteService`). */
  driverRoute: () => api.get('/orders/driver/route').then((r) => r.data as DriverRouteState),
  setDriverVanFull: (input: { full: boolean; skip?: boolean }) =>
    api.post('/orders/driver/route/van-full', input).then((r) => r.data as DriverRouteState),
  setDriverRouteMode: (mode: DriverRouteMode) =>
    api.put('/orders/driver/route/mode', { mode }).then((r) => r.data as DriverRouteState),
  reorderDriverRoute: (order: string[]) =>
    api.put('/orders/driver/route', { order }).then((r) => r.data as DriverRouteState),
  optimizeDriverRoute: () =>
    api
      .post('/orders/driver/route/optimize')
      .then((r) => r.data as DriverRouteState & { late?: unknown[] }),
  driverMixedRoutePlan: (order: string[]) =>
    api.post('/orders/driver/route/plan', { order }).then((r) => r.data as RouteEstimate),

  /** Haydovchi SAFARI (`driver-trip.ts`): holat, to'xtash, sexga qaytish. */
  driverTrip: () => api.get('/orders/driver/trip').then((r) => r.data as DriverTripView),
  pauseDriverTrip: (reason: TripPauseReason, minutes: number) =>
    api
      .post('/orders/driver/trip/pause', { reason, minutes })
      .then((r) => r.data as DriverTripView),
  extendDriverTripPause: (minutes: number) =>
    api
      .post('/orders/driver/trip/pause/extend', { minutes })
      .then((r) => r.data as DriverTripView),
  resumeDriverTrip: () =>
    api.post('/orders/driver/trip/resume').then((r) => r.data as DriverTripView),
  returnToWorkshop: (reason?: TripReturnReason) =>
    api.post('/orders/driver/trip/return', { reason }).then((r) => r.data as DriverTripView),
  cancelReturnToWorkshop: () =>
    api.post('/orders/driver/trip/return/cancel').then((r) => r.data as DriverTripView),
  handoverAllPickups: () =>
    api
      .post('/orders/driver/pickups/handover-all')
      .then((r) => r.data as { done: number[]; failed: { orderNumber: number; reason: string }[] }),

  optimizeDriverStops: (phase: DriverRoutePhase) =>
    api
      .post(`/orders/driver/${phase}-stops/optimize`)
      .then(
        (r) =>
          r.data as {
            ok: true;
            orderIds: string[];
            /** Kelishilgan vaqtga ulgurmaydiganlar (eski serverda yo'q). */
            late?: {
              orderId: string;
              orderNumber: number;
              scheduledAt: string;
              windowEnd?: string | null;
              windowKind?: TimeWindowKind | null;
              etaAt: string;
            }[];
          },
      ),

  undoDeliveryEnRoute: (orderId: string) =>
    api.post(`/orders/${orderId}/undo-delivery-en-route`).then((r) => r.data),

  completeDelivery: (orderId: string, data: CompletePaymentFormData) =>
    api
      .post(`/orders/${orderId}/complete-delivery`, {
        payment: buildPaymentPayload(data),
      })
      .then((r) => r.data),

  claimOnSite: (orderId: string) =>
    api.post(`/orders/${orderId}/on-site/claim`).then(workStarted),

  releaseOnSiteClaim: (orderId: string) =>
    api.post(`/orders/${orderId}/on-site/release-claim`).then((r) => r.data),

  confirmOnSiteEnRoute: (orderId: string) =>
    api.post(`/orders/${orderId}/on-site/confirm-en-route`).then((r) => r.data),

  undoOnSiteEnRoute: (orderId: string) =>
    api.post(`/orders/${orderId}/on-site/undo-en-route`).then((r) => r.data),

  undoOnSiteStartWork: (orderId: string) =>
    api
      .post(`/orders/${orderId}/on-site/undo-start-work`)
      .then((r) => r.data),

  startOnSiteWork: (
    orderId: string,
    data: {
      lines?: PickupLinePayload[];
      additionalWasherIds?: string[];
      shares?: { workerId: string; percent: number }[];
    },
  ) =>
    api.post(`/orders/${orderId}/on-site/start-work`, data).then(workStarted),

  recordOnSiteItems: (orderId: string, lines: PickupLinePayload[]) =>
    api.post(`/orders/${orderId}/on-site/items`, { lines }).then((r) => r.data),

  addOnSiteItems: (orderId: string, lines: PickupLinePayload[]) =>
    api
      .post(`/orders/${orderId}/on-site/add-items`, { lines })
      .then((r) => r.data),

  startOnSiteRewashWork: (
    orderId: string,
    data?: { itemIds?: string[] },
  ) =>
    api
      .post(`/orders/${orderId}/on-site/start-rewash-work`, {
        itemIds: data?.itemIds?.length ? data.itemIds : undefined,
      })
      .then((r) => r.data),

  requestOnSiteRewash: (
    orderId: string,
    data: {
      scope: 'all' | 'items';
      itemIds?: string[];
      onSiteWasherId: string;
      category: string;
      extraCategories?: string[];
      note?: string;
      photos?: string[];
    },
  ) =>
    api
      .post(`/orders/${orderId}/on-site/request-rewash`, {
        scope: data.scope,
        itemIds: data.scope === 'items' ? data.itemIds : undefined,
        onSiteWasherId: data.onSiteWasherId,
        category: data.category,
        extraCategories: data.extraCategories?.length
          ? data.extraCategories
          : undefined,
        note: data.note?.trim() || undefined,
        photos: data.photos?.length ? data.photos : undefined,
      })
      .then((r) => r.data),

  joinOnSite: (orderId: string) =>
    api.post(`/orders/${orderId}/on-site/join`).then(workStarted),

  approveOnSiteWasher: (orderId: string, workerId: string) =>
    api
      .patch(`/orders/${orderId}/on-site/washers/${workerId}/approve`)
      .then((r) => r.data),

  rejectOnSiteWasher: (orderId: string, workerId: string) =>
    api.delete(`/orders/${orderId}/on-site/washers/${workerId}`).then((r) => r.data),

  setOnSiteWashers: (
    orderId: string,
    washerIds: string[],
    shares?: { workerId: string; percent: number }[],
  ) =>
    api
      .put(`/orders/${orderId}/on-site/washers`, { washerIds, shares })
      .then((r) => r.data),

  completeOnSite: (orderId: string, payment?: CompletePaymentFormData) =>
    api
      .post(`/orders/${orderId}/on-site/complete`, {
        payment: payment ? buildPaymentPayload(payment) : undefined,
      })
      .then((r) => r.data),

  measureAndWash: (
    itemId: string,
    data: {
      width?: number;
      length?: number;
      area?: number;
      unitPrice?: number;
      additionalWasherIds?: string[];
      leadWasherId?: string;
      shares?: { workerId: string; percent: number }[];
    },
  ) => api.patch(`/orders/items/${itemId}/measure-and-wash`, data).then(workStarted),

  joinWash: (itemId: string) =>
    api.patch(`/orders/items/${itemId}/join-wash`).then(workStarted),

  approveWasher: (itemId: string, workerId: string) =>
    api.patch(`/orders/items/${itemId}/washers/${workerId}/approve`).then((r) => r.data),

  rejectWasher: (itemId: string, workerId: string) =>
    api.delete(`/orders/items/${itemId}/washers/${workerId}`).then((r) => r.data),

  setWashers: (
    itemId: string,
    washerIds: string[],
    shares?: { workerId: string; percent: number }[],
    leadWasherId?: string,
  ) =>
    api
      .put(`/orders/items/${itemId}/washers`, {
        washerIds,
        shares,
        leadWasherId,
      })
      .then((r) => r.data),

  completeWash: (
    itemId: string,
    data?: { dry?: boolean; dryingLocation?: string; dryingAreaId?: string; dryingMinutes?: number },
  ) =>
    api.patch(`/orders/items/${itemId}/complete-wash`, data).then((r) => r.data),

  /** Hozirdan yana `minutes` daqiqa quriydi — faqat shu buyum. */
  setDryingTime: (itemId: string, minutes: number) =>
    api.patch(`/orders/items/${itemId}/drying-time`, { minutes }).then((r) => r.data),

  setItemPlace: (itemId: string, data: { stage: 'intake' | 'drying' | 'rack'; location: string; areaId: string }) =>
    api.patch(`/orders/items/${itemId}/place`, data).then((r) => r.data),
  setDryingPlace: (itemId: string, data: { dryingLocation: string; dryingAreaId: string }) =>
    api.patch(`/orders/items/${itemId}/drying-place`, data).then((r) => r.data),

  undoWashStart: (itemId: string) =>
    api.post(`/orders/items/${itemId}/undo-wash-start`).then((r) => r.data),

  undoWashComplete: (itemId: string) =>
    api.post(`/orders/items/${itemId}/undo-wash-complete`).then((r) => r.data),

  cancelWashJoin: (itemId: string) =>
    api.post(`/orders/items/${itemId}/cancel-wash-join`).then((r) => r.data),

  startPackaging: (
    itemId: string,
    data: {
      rackNumber?: string;
      additionalPackagerIds?: string[];
      leadPackagerId?: string;
      shares?: { workerId: string; percent: number }[];
    },
  ) => api.patch(`/orders/items/${itemId}/start-packaging`, data).then(workStarted),

  joinPackaging: (itemId: string) =>
    api.patch(`/orders/items/${itemId}/join-packaging`).then(workStarted),

  approvePackager: (itemId: string, workerId: string) =>
    api.patch(`/orders/items/${itemId}/packagers/${workerId}/approve`).then((r) => r.data),

  rejectPackager: (itemId: string, workerId: string) =>
    api.delete(`/orders/items/${itemId}/packagers/${workerId}`).then((r) => r.data),

  setPackagers: (
    itemId: string,
    packagerIds: string[],
    shares?: { workerId: string; percent: number }[],
  ) =>
    api
      .put(`/orders/items/${itemId}/packagers`, { packagerIds, shares })
      .then((r) => r.data),

  completePackaging: (itemId: string, rackNumber?: string, rackAreaId?: string) =>
    api
      .patch(`/orders/items/${itemId}/complete-packaging`, { rackNumber, rackAreaId })
      .then((r) => r.data),

  undoPackagingStart: (itemId: string) =>
    api
      .post(`/orders/items/${itemId}/undo-packaging-start`)
      .then((r) => r.data),

  undoPackagingComplete: (itemId: string) =>
    api
      .post(`/orders/items/${itemId}/undo-packaging-complete`)
      .then((r) => r.data),

  cancelPackagingJoin: (itemId: string) =>
    api
      .post(`/orders/items/${itemId}/cancel-packaging-join`)
      .then((r) => r.data),

  rewashItem: (
    itemId: string,
    data: {
      category: string;
      extraCategories?: string[];
      note?: string;
      photos?: string[];
    },
  ) =>
    api
      .post(`/orders/items/${itemId}/rewash`, {
        category: data.category,
        extraCategories: data.extraCategories?.length
          ? data.extraCategories
          : undefined,
        note: data.note?.trim() || undefined,
        photos: data.photos?.length ? data.photos : undefined,
      })
      .then((r) => r.data),

  assignDeliveryDriver: (orderId: string, payload: AssignDeliveryPayload) => {
    const body: Record<string, unknown> = {
      ...(payload.deliveryWindow !== undefined
        ? timeWindowFields('delivery', payload.deliveryWindow)
        : {
            deliveryScheduledAt: fromDatetimeLocalValue(
              payload.deliveryScheduledAt,
            ),
          }),
      deliveryNotes: payload.deliveryNotes ?? undefined,
    };
    // Haydovchi maydoni faqat tanlangan bo'lsa yuboriladi — bo'sh bo'lsa yuborilmaydi,
    // shunda backend mavjud haydovchini saqlaydi (vaqtni tahrirlaganda yo'qolmaydi).
    if (payload.deliveryDriverId !== undefined) {
      body.deliveryDriverId = payload.deliveryDriverId || null;
    }
    return api
      .patch(`/orders/${orderId}/delivery-driver`, body)
      .then((r) => r.data);
  },

  assignPickupDriver: (orderId: string, driverId?: string) =>
    api
      .patch(`/orders/${orderId}/driver`, { driverId: driverId ? driverId : null })
      .then((r) => r.data),

  assignOnSiteWasher: (orderId: string, onSiteWasherId?: string | null) =>
    api
      .patch(`/orders/${orderId}/on-site-washer`, {
        onSiteWasherId: onSiteWasherId || null,
      })
      .then((r) => r.data),

  confirmCustomerDropOff: (orderId: string, lines: PickupLinePayload[]) =>
    api
      .post(`/orders/${orderId}/customer-dropoff`, { lines })
      .then((r) => r.data),

  confirmCustomerCollect: (
    orderId: string,
    payment?: CompletePaymentFormData,
  ) =>
    api
      .post(
        `/orders/${orderId}/customer-collect`,
        payment ? { payment: buildPaymentPayload(payment) } : {},
      )
      .then((r) => r.data),

  releaseWorkshop: (orderId: string) =>
    api.post(`/orders/${orderId}/workshop-release`).then((r) => r.data),

  undoWorkshopDispatch: (orderId: string) =>
    api.post(`/orders/${orderId}/undo-workshop-dispatch`).then((r) => r.data),

  updateLogisticsMode: (
    orderId: string,
    payload: {
      pickupMode?: 'driver' | 'customer';
      deliveryMode?: 'driver' | 'customer';
    },
  ) =>
    api
      .patch(`/orders/${orderId}/logistics-mode`, payload)
      .then((r) => r.data),

  getWorkQueue: (params?: Record<string, unknown>) =>
    api
      .get<PaginatedResponse<QueueItem>>('/orders/items/queue', { params })
      .then((r) => r.data),

  completePayment: (orderId: string, data: CompletePaymentFormData) =>
    api
      .post(`/payments/orders/${orderId}/complete`, buildPaymentPayload(data))
      .then((r) => r.data),

  split: (orderId: string, readyItemIds: string[]) =>
    api.post(`/orders/${orderId}/split`, { readyItemIds }).then((r) => r.data),

  cancelOrder: (
    orderId: string,
    data: { category: string; reason: string },
  ) =>
    api
      .post<OrderDetail>(`/orders/${orderId}/cancel`, {
        category: data.category,
        reason: data.reason.trim(),
      })
      .then((r) => r.data),

  // --- Sexga qabul qilish (intake) ---
  getIntake: (params?: Record<string, unknown>) =>
    api
      .get<PaginatedResponse<IntakeOrder>>('/orders/intake', { params })
      .then((r) => r.data),

  getIntakeCount: () =>
    api.get<IntakeCounts>('/orders/intake/counts').then((r) => r.data),

  confirmIntake: (
    orderId: string,
    data: {
      disposition?: 'storage' | 'rewash' | 'reschedule';
      category?: string;
      extraCategories?: string[];
      note?: string;
      expectedRetrievalAt?: string;
      intakeLocation?: string;
      /** Qabul hududlari turlicha bo‘lsa: { [areaId | 'default']: joy }. */
      areaLocations?: Record<string, string>;
      /** Har buyumning joyi: { [itemId]: joy }. */
      itemLocations?: Record<string, string>;
      /** Qayta yetkazishda: buyum qaysi javonga qo'yildi. */
      rackNumber?: string;
      /** Omborga qo'yishda: ombordagi joy. */
      warehouseLocation?: string;
    },
  ) =>
    api
      .post(`/orders/${orderId}/confirm-intake`, {
        intakeLocation: data.intakeLocation?.trim() || undefined,
        areaLocations: data.areaLocations,
        itemLocations: data.itemLocations,
        disposition: data.disposition,
        category: data.category,
        extraCategories: data.extraCategories?.length
          ? data.extraCategories
          : undefined,
        note: data.note?.trim() || undefined,
        expectedRetrievalAt: fromDatetimeLocalValue(data.expectedRetrievalAt),
        rackNumber: data.rackNumber?.trim() || undefined,
        warehouseLocation: data.warehouseLocation?.trim() || undefined,
      })
      .then((r) => r.data),

  receiveCustomerIntake: (
    orderId: string,
    data: {
      lines?: PickupLinePayload[];
      intakeLocation?: string;
    },
  ) =>
    api
      .post(`/orders/${orderId}/receive-customer-intake`, {
        lines: data.lines?.length ? data.lines : undefined,
      })
      .then((r) => r.data),

  // --- Ombor (sklad) ---
  getWarehouse: (params?: Record<string, unknown>) =>
    api
      .get<PaginatedResponse<WarehouseOrder>>('/orders/warehouse', { params })
      .then((r) => r.data),

  getWarehouseCounts: (params?: Record<string, unknown>) =>
    api
      .get<WarehouseCounts>('/orders/warehouse/counts', { params })
      .then((r) => r.data),

  requestStorage: (
    orderId: string,
    data: { storageReason?: string; expectedRetrievalAt?: string },
  ) =>
    api
      .post(`/orders/${orderId}/request-storage`, {
        storageReason: data.storageReason?.trim() || undefined,
        expectedRetrievalAt: fromDatetimeLocalValue(data.expectedRetrievalAt),
      })
      .then((r) => r.data),

  returnToStorage: (
    orderId: string,
    data: {
      disposition?: 'storage' | 'rewash' | 'reschedule';
      note?: string;
      expectedRetrievalAt?: string;
    },
  ) =>
    api
      .post(`/orders/${orderId}/return-to-storage`, {
        disposition: data.disposition,
        note: data.note?.trim() || undefined,
        expectedRetrievalAt: fromDatetimeLocalValue(data.expectedRetrievalAt),
      })
      .then((r) => r.data),

  /** Sexga qaytarishni bekor qilish — sex hali tasdiqlamagan. */
  undoReturnHandover: (orderId: string) =>
    api
      .post(`/orders/${orderId}/return-to-storage/undo`)
      .then((r) => r.data),

  returnItemsForRewash: (
    orderId: string,
    data: {
      itemIds: string[];
      category: string;
      extraCategories?: string[];
      note?: string;
      photos?: string[];
    },
  ) =>
    api
      .post(`/orders/${orderId}/return-for-rewash`, {
        itemIds: data.itemIds,
        category: data.category,
        extraCategories: data.extraCategories?.length
          ? data.extraCategories
          : undefined,
        note: data.note?.trim() || undefined,
        photos: data.photos?.length ? data.photos : undefined,
      })
      .then((r) => r.data),

  confirmStorage: (
    orderId: string,
    data: { warehouseLocation?: string; expectedRetrievalAt?: string },
  ) =>
    api
      .post(`/orders/${orderId}/confirm-storage`, {
        warehouseLocation: data.warehouseLocation?.trim() || undefined,
        expectedRetrievalAt: fromDatetimeLocalValue(data.expectedRetrievalAt),
      })
      .then((r) => r.data),

  updateIntakeLocation: (orderId: string, intakeLocation: string) =>
    api
      .patch(`/orders/${orderId}/intake-location`, {
        intakeLocation: intakeLocation.trim() || undefined,
      })
      .then((r) => r.data),

  updateServiceLocation: (
    orderId: string,
    data: {
      address?: string;
      addressDetails?: string;
      locationLat?: number;
      locationLng?: number;
      locationSource?: 'search' | 'map' | 'visit';
    },
  ) =>
    api
      .patch(`/orders/${orderId}/service-location`, {
        address: data.address?.trim() || undefined,
        addressDetails: data.addressDetails?.trim() || undefined,
        locationLat: data.locationLat,
        locationLng: data.locationLng,
        locationSource: data.locationSource,
      })
      .then((r) => r.data),

  updateStorage: (
    orderId: string,
    data: {
      warehouseLocation?: string;
      storageReason?: string;
      expectedRetrievalAt?: string;
    },
  ) =>
    api
      .post(`/orders/${orderId}/update-storage`, {
        warehouseLocation: data.warehouseLocation?.trim() || undefined,
        storageReason: data.storageReason?.trim() || undefined,
        expectedRetrievalAt: fromDatetimeLocalValue(data.expectedRetrievalAt),
      })
      .then((r) => r.data),

  remove: (id: string) => api.delete(`/orders/${id}`).then((r) => r.data),

  correctOrderItem: (
    itemId: string,
    data: {
      width?: number;
      length?: number;
      area?: number;
      quantity?: number;
      unitPrice?: number;
      rackNumber?: string;
      note?: string;
      defectNote?: string;
      defectPhotos?: string[];
    },
  ) => api.patch(`/orders/items/${itemId}/correction`, data).then((r) => r.data),

  deleteOrderItem: (itemId: string) =>
    api.delete(`/orders/items/${itemId}`).then((r) => r.data),

  /** Buyumni buyurtmadan chiqarish — tarixda qoladi, hisobdan chiqadi. */
  cancelOrderItem: (itemId: string, reason: string) =>
    api
      .patch(`/orders/items/${itemId}/cancel`, { reason })
      .then((r) => r.data),

  markItemLost: (itemId: string, reason: string) =>
    api.patch(`/orders/items/${itemId}/lost`, { reason }).then((r) => r.data),

  /**
   * Sexdan berish/omborda buyum topilmadi. `WAREHOUSE_DISPATCH` —
   * holat darrov `lost`, ish `missing_at_dispatch` bilan ochiladi.
   */
  markItemMissingAtDispatch: (itemId: string, reason: string) =>
    api
      .patch(`/orders/items/${itemId}/missing-at-dispatch`, { reason })
      .then((r) => r.data),

  /**
   * Qabulda: buyum sexga yetib kelmadi. O'CHIRMAYDI — nomuvofiqlik dalili
   * tarixda qoladi va haydovchiga xabar ketadi.
   */
  reportItemNotArrived: (itemId: string, note?: string) =>
    api
      .patch(`/orders/items/${itemId}/not-arrived`, { note })
      .then((r) => r.data),

  /**
   * Qabulda: haydovchi yozganidan ORTIQCHA buyum chiqdi.
   *
   * Narx ATAYLAB yuborilmaydi — u tijorat qarori va katalogdan olinadi;
   * o'lcham esa olib kelish qatorlaridagidek ixtiyoriy.
   */
  addItemsAtIntake: (
    orderId: string,
    lines: IntakeExtraLinePayload[],
    note?: string,
  ) =>
    api
      .post(`/orders/${orderId}/items/at-intake`, { lines, note })
      .then((r) => r.data),

  markItemFound: (itemId: string) =>
    api.patch(`/orders/items/${itemId}/found`).then((r) => r.data),

  updateOrderAdmin: (orderId: string, data: UpdateOrderAdminPayload) => {
    const payload: Record<string, unknown> = {};

    if (data.notes !== undefined) payload.notes = data.notes;
    if (data.deliveryNotes !== undefined) payload.deliveryNotes = data.deliveryNotes;
    // Bo‘sh qator ham yuboriladi — izohni tozalash uchun.
    if (data.driverNote !== undefined) payload.driverNote = data.driverNote;
    if (data.orderType !== undefined) payload.orderType = data.orderType;
    if (data.serviceAddons !== undefined) payload.serviceAddons = data.serviceAddons;
    if (data.expectedItems !== undefined) {
      payload.expectedItems = data.expectedItems.map((i) => ({ ...i, kind: i.kind ?? undefined }));
    }
    if (data.promisedAt !== undefined) {
      payload.promisedAt = fromDatetimeLocalValue(data.promisedAt) || null;
    }
    // Joyida yuvish: muddat shu maydondan kelib chiqadi (server tashrif
    // ko'chganda `promised_at` ni o'zi qayta yozadi).
    if (data.onSiteScheduledAt !== undefined) {
      payload.onSiteScheduledAt =
        fromDatetimeLocalValue(data.onSiteScheduledAt) || null;
    }
    // Uchala ustun birga (`time-window.ts`) — `null` vaqtni olib tashlaydi.
    if (data.pickupWindow !== undefined) {
      Object.assign(payload, timeWindowFields('pickup', data.pickupWindow));
    }
    if (
      data.discountEnabled !== undefined ||
      data.servicePriceEnabled !== undefined
    ) {
      Object.assign(
        payload,
        buildDiscountPayload({
          discountEnabled: data.discountEnabled ?? false,
          servicePriceEnabled: data.servicePriceEnabled ?? false,
          discountPercent: data.discountPercent ?? '',
          discountAmount: data.discountAmount ?? '',
          servicePriceOverrides: data.servicePriceOverrides ?? [],
        }),
      );
    }

    return api.patch<OrderDetail>(`/orders/${orderId}/admin-details`, payload).then((r) => r.data);
  },

  /** Shoshilinchga olish / chiqarish — turdan mustaqil, o'z ruxsati bilan. */
  setUrgent: (orderId: string, data: SetOrderUrgentFormData) =>
    api
      .patch<OrderDetail>(`/orders/${orderId}/urgent`, {
        isUrgent: data.isUrgent,
        reason: data.reason?.trim() || undefined,
      })
      .then((r) => r.data),

  getFormData: () =>
    api.get<OrderFormData>('/orders/form-data').then((r) => r.data),

  /** Qadoqlash javoni sxemasi va har joydagi buyumlar soni. */
  /** `areaId` — joy hududi; yo‘q — «Umumiy». */
  getPackagingRacks: (areaId?: string | null) =>
    api
      .get<SlotMap>('/orders/packaging-racks', {
        params: areaId ? { areaId } : undefined,
      })
      .then((r) => r.data),

  /** Quritish joylari, tezkor belgilari va bandlik. */
  getDryingLocations: (areaId?: string | null) =>
    api
      .get<SlotMap>('/orders/drying-locations', {
        params: areaId ? { areaId } : undefined,
      })
      .then((r) => r.data),

  /** Sexdagi qabul joylari, tezkor belgilari va bandlik. */
  getIntakeLocations: (areaId?: string | null) =>
    api
      .get<SlotMap>('/orders/intake-locations', {
        params: areaId ? { areaId } : undefined,
      })
      .then((r) => r.data),

  /** Ombor joylari va bandlik (tezkor belgisi yo'q). */
  getWarehouseLocations: () =>
    api.get<SlotMap>('/orders/warehouse-locations').then((r) => r.data),

  /** Sex joylari bo‘lim sonlari (`washLine` — bo‘lim filtri). */
  getWorkshopLocationCounts: (washLine?: string | null) =>
    api
      .get<WorkshopLocationCounts>('/orders/workshop-locations/counts', {
        params: washLine ? { washLine } : undefined,
      })
      .then((r) => r.data),

  /** Sex joylaridagi buyumlar (quritish / javon / sexdagi joy). */
  getWorkshopLocations: (params?: Record<string, string | number | undefined>) =>
    api
      .get<PaginatedResponse<WorkshopLocationItem>>('/orders/workshop-locations', {
        params,
      })
      .then((r) => r.data),
};
