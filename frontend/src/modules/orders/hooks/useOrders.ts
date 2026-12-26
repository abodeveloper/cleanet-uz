import { promotionsApi, type OrderPromoTarget } from '@/modules/promotions';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { queryKeys } from '@/api';
import { appToast } from '@/lib/app-toast';
import { ordersApi, type DriverRoutePhase } from '../api/orders.api';
import type { CompletePaymentFormData, CreateOrderFormData } from '../schemas/order.schema';
import type {
  SetOrderUrgentFormData,
  UpdateOrderAdminPayload,
} from '../schemas/admin-order.schema';
import type {
  AssignDeliveryMutationInput,
  IntakeExtraLinePayload,
  PickupLinePayload,
} from '../types/order.types';

function invalidateWorkflowQueries(queryClient: ReturnType<typeof useQueryClient>) {
  queryClient.invalidateQueries({ queryKey: queryKeys.orders.all });
  queryClient.invalidateQueries({ queryKey: queryKeys.orders.tasksSummary });
  queryClient.invalidateQueries({ queryKey: ['orders', 'my-tasks'] });
  queryClient.invalidateQueries({ queryKey: ['orders', 'work-queue'] });
  queryClient.invalidateQueries({ queryKey: ['orders', 'operator-ready'] });
  queryClient.invalidateQueries({ queryKey: ['orders', 'operator-ready-counts'] });
  queryClient.invalidateQueries({ queryKey: ['orders', 'warehouse'] });
  queryClient.invalidateQueries({ queryKey: ['orders', 'warehouse-counts'] });
  queryClient.invalidateQueries({ queryKey: queryKeys.orders.packagingRacks });
  queryClient.invalidateQueries({ queryKey: queryKeys.orders.dryingLocations });
  queryClient.invalidateQueries({ queryKey: queryKeys.orders.intakeLocations });
  queryClient.invalidateQueries({ queryKey: queryKeys.orders.warehouseLocations });
  queryClient.invalidateQueries({
    queryKey: queryKeys.orders.workshopLocationCounts,
  });
  queryClient.invalidateQueries({ queryKey: ['orders', 'workshop-locations'] });
  queryClient.invalidateQueries({ queryKey: ['orders', 'intake'] });
  queryClient.invalidateQueries({ queryKey: ['orders', 'intake-count'] });
  queryClient.invalidateQueries({ queryKey: ['orders', 'delivery-urgency-counts'] });
  queryClient.invalidateQueries({ queryKey: ['orders', 'ops-counts'] });
  queryClient.invalidateQueries({ queryKey: queryKeys.payments.pendingHandover });
  queryClient.invalidateQueries({ queryKey: queryKeys.payments.myPendingHandover });
  queryClient.invalidateQueries({ queryKey: ['operations'] });
  // Moliya (Kirim/summary) — to'lov yaratadigan oqimlar yangilansin.
  queryClient.invalidateQueries({ queryKey: ['reports', 'finance'] });
}

export function useTasksSummary(
  enabled = true,
  department?: "wash" | "pack",
) {
  return useQuery({
    queryKey: [...queryKeys.orders.tasksSummary, department ?? ""],
    queryFn: () => ordersApi.getTasksSummary(department),
    enabled,
  });
}

export function useOrder(id: string | undefined) {
  return useQuery({
    queryKey: queryKeys.orders.detail(id ?? ''),
    queryFn: () => ordersApi.getById(id!),
    enabled: Boolean(id),
  });
}

export function useOrderFormData() {
  return useQuery({
    queryKey: queryKeys.orders.formData,
    queryFn: ordersApi.getFormData,
  });
}

/**
 * Qadoqlash javoni to'ri va bandligi. To'r sozlanmagan bo'lsa `rows: 0`
 * keladi va tanlov o'rniga avvalgidek erkin matn ko'rsatiladi.
 */
export function usePackagingRacks(enabled = true, areaId?: string | null) {
  return useQuery({
    queryKey: [...queryKeys.orders.packagingRacks, areaId ?? 'default'],
    queryFn: () => ordersApi.getPackagingRacks(areaId),
    enabled,
    // Boshqa qadoqlovchi joyni band qilishi mumkin — sonlar tez eskiradi.
    staleTime: 30 * 1000,
  });
}

/**
 * Quritish joylari sxemasi, «tezkor uchun» belgilari va bandligi.
 * Sozlanmagan bo'lsa `rows: 0` keladi va joy erkin matn bo'lib qoladi.
 */
export function useDryingLocations(enabled = true, areaId?: string | null) {
  return useQuery({
    queryKey: [...queryKeys.orders.dryingLocations, areaId ?? 'default'],
    queryFn: () => ordersApi.getDryingLocations(areaId),
    enabled,
    // Boshqa yuvuvchi joyga qo'yishi mumkin — sonlar tez eskiradi.
    staleTime: 30 * 1000,
  });
}

/**
 * Sexdagi qabul joylari sxemasi, «tezkor uchun» belgilari va bandligi.
 * Quritish joylari bilan bir xil model.
 */
export function useIntakeLocations(enabled = true, areaId?: string | null) {
  return useQuery({
    queryKey: [...queryKeys.orders.intakeLocations, areaId ?? 'default'],
    queryFn: () => ordersApi.getIntakeLocations(areaId),
    enabled,
    staleTime: 30 * 1000,
  });
}

/**
 * Ombor joylari sxemasi va bandligi. «Tezkor uchun» belgisi yo'q —
 * omborda buyum ish tugagach yotadi.
 */
export function useWarehouseLocations(enabled = true) {
  return useQuery({
    queryKey: queryKeys.orders.warehouseLocations,
    queryFn: ordersApi.getWarehouseLocations,
    enabled,
    staleTime: 30 * 1000,
  });
}

/** Sex joylari bo‘lim sonlari (quritish / javon / sexdagi joy). */
export function useWorkshopLocationCounts(enabled = true, washLine?: string | null) {
  return useQuery({
    queryKey: [...queryKeys.orders.workshopLocationCounts, washLine ?? null],
    queryFn: () => ordersApi.getWorkshopLocationCounts(washLine),
    enabled,
    staleTime: 30 * 1000,
  });
}

/** Buyumning qayta yuvish tarixi — modal ochilgandagina yuklanadi. */
export function useItemRewashHistory(itemId: string, enabled: boolean) {
  return useQuery({
    queryKey: ['orders', 'rewash-history', itemId],
    queryFn: () => ordersApi.getRewashHistory(itemId),
    enabled: enabled && !!itemId,
  });
}

/** Buyumning to'liq ma'lumoti va tarixi (admin buyum sahifasi). */
export function useItemDetail(itemId: string) {
  return useQuery({
    queryKey: ['orders', 'item-detail', itemId],
    queryFn: () => ordersApi.getItemDetail(itemId),
    enabled: !!itemId,
  });
}

export function useCreateOrder() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (data: CreateOrderFormData) => ordersApi.create(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.orders.all });
      appToast.success('toast.orders.created');
    },
    onError: appToast.fromError,
  });
}

export function useCompletePayment(orderId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (data: CompletePaymentFormData) =>
      ordersApi.completePayment(orderId, data),
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: queryKeys.orders.detail(orderId),
      });
      queryClient.invalidateQueries({ queryKey: queryKeys.orders.all });
      queryClient.invalidateQueries({ queryKey: ['reports', 'finance'] });
      appToast.success('toast.orders.paymentClosed');
    },
    onError: appToast.fromError,
  });
}

export function useSplitOrder(orderId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (readyItemIds: string[]) =>
      ordersApi.split(orderId, readyItemIds),
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: queryKeys.orders.detail(orderId),
      });
      queryClient.invalidateQueries({ queryKey: queryKeys.orders.all });
      appToast.success('toast.orders.split');
    },
    onError: appToast.fromError,
  });
}

export function useCancelOrder(orderId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (data: { category: string; reason: string }) =>
      ordersApi.cancelOrder(orderId, data),
    onSuccess: () => {
      invalidateWorkflowQueries(queryClient);
      queryClient.invalidateQueries({
        queryKey: queryKeys.orders.detail(orderId),
      });
      appToast.success('toast.orders.cancelled');
    },
    onError: appToast.fromError,
  });
}

export function useAssignDeliveryDriver(orderId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ toastIntent: _toastIntent, ...payload }: AssignDeliveryMutationInput) =>
      ordersApi.assignDeliveryDriver(orderId, payload),
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({
        queryKey: queryKeys.orders.detail(orderId),
      });
      invalidateWorkflowQueries(queryClient);
      const toastKey =
        variables.toastIntent === 'update'
          ? 'toast.orders.deliveryDetailsUpdated'
          : variables.toastIntent === 'schedule'
            ? 'toast.orders.deliveryScheduled'
            : 'toast.orders.deliveryDriverAssigned';
      appToast.success(toastKey);
    },
    onError: appToast.fromError,
  });
}

export function useAssignPickupDriver(orderId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (driverId?: string) =>
      ordersApi.assignPickupDriver(orderId, driverId),
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: queryKeys.orders.detail(orderId),
      });
      invalidateWorkflowQueries(queryClient);
      appToast.success('toast.orders.pickupDriverAssigned');
    },
    onError: appToast.fromError,
  });
}

export function useAssignOnSiteWasher(orderId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (onSiteWasherId?: string | null) =>
      ordersApi.assignOnSiteWasher(orderId, onSiteWasherId),
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: queryKeys.orders.detail(orderId),
      });
      invalidateWorkflowQueries(queryClient);
      appToast.success('toast.orders.onSiteWasherAssigned');
    },
    onError: appToast.fromError,
  });
}

export function useConfirmCustomerDropOff(orderId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (lines: PickupLinePayload[]) =>
      ordersApi.confirmCustomerDropOff(orderId, lines),
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: queryKeys.orders.detail(orderId),
      });
      invalidateWorkflowQueries(queryClient);
      appToast.success('toast.orders.customerDropoffConfirmed');
    },
    onError: appToast.fromError,
  });
}

export function useConfirmCustomerCollect(orderId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payment?: CompletePaymentFormData) =>
      ordersApi.confirmCustomerCollect(orderId, payment),
    onSuccess: (_data, payment) => {
      queryClient.invalidateQueries({
        queryKey: queryKeys.orders.detail(orderId),
      });
      invalidateWorkflowQueries(queryClient);
      const paid = (payment?.lines ?? []).reduce(
        (s, l) => s + (Number(l.amount) || 0),
        0,
      );
      if (paid > 0.01) {
        appToast.success('toast.orders.customerCollectedPending');
      } else {
        appToast.success('toast.orders.customerCollected');
      }
    },
    onError: appToast.fromError,
  });
}

export function useReleaseWorkshop() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (orderId: string) => ordersApi.releaseWorkshop(orderId),
    onSuccess: (order: {
      workshopReleasedAt?: string | null;
      workshopDispatchStaffAt?: string | null;
      workshopDispatchDriverAt?: string | null;
    }) => {
      invalidateWorkflowQueries(queryClient);
      if (order.workshopReleasedAt) {
        appToast.success('toast.orders.workshopReleased');
      } else if (
        order.workshopDispatchStaffAt &&
        !order.workshopDispatchDriverAt
      ) {
        appToast.success('toast.orders.workshopDispatchAwaitingDriver');
      } else {
        appToast.success('toast.orders.workshopDispatchAwaitingStaff');
      }
    },
    onError: appToast.fromError,
  });
}

export function useUndoWorkshopDispatch() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (orderId: string) => ordersApi.undoWorkshopDispatch(orderId),
    onSuccess: () => {
      invalidateWorkflowQueries(queryClient);
      appToast.success('toast.orders.workshopDispatchUndone');
    },
    onError: appToast.fromError,
  });
}

export function useUpdateLogisticsMode(orderId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload: {
      pickupMode?: 'driver' | 'customer';
      deliveryMode?: 'driver' | 'customer';
    }) => ordersApi.updateLogisticsMode(orderId, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: queryKeys.orders.detail(orderId),
      });
      invalidateWorkflowQueries(queryClient);
      appToast.success('toast.orders.logisticsModeUpdated');
    },
    onError: appToast.fromError,
  });
}

export function useDeleteOrder() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: string) => ordersApi.remove(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.orders.all });
      appToast.success('toast.orders.deleted');
    },
    onError: appToast.fromError,
  });
}

export function useClaimPickup() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (orderId: string) => ordersApi.claimPickup(orderId),
    onSuccess: () => {
      invalidateWorkflowQueries(queryClient);
      appToast.success('toast.orders.claimed');
    },
    onError: appToast.fromError,
  });
}

export function useFailPickupVisit() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (v: { orderId: string; reason: string; note?: string }) =>
      ordersApi.failPickupVisit(v.orderId, { reason: v.reason, note: v.note }),
    onSuccess: () => {
      invalidateWorkflowQueries(queryClient);
      appToast.success('toast.orders.visitFailed');
    },
    onError: appToast.fromError,
  });
}

export function useReleaseClaim() {
  const queryClient = useQueryClient();
  return useMutation({
    // Sabab (`DRIVER_RETURN_REASONS`) bilan — eski chaqiruvlar faqat id beradi.
    mutationFn: (v: string | { orderId: string; reason?: string; note?: string }) =>
      typeof v === 'string'
        ? ordersApi.releaseClaim(v)
        : ordersApi.releaseClaim(v.orderId, { reason: v.reason, note: v.note }),
    onSuccess: () => {
      invalidateWorkflowQueries(queryClient);
      appToast.success('toast.orders.claimReleased');
    },
    onError: appToast.fromError,
  });
}

export function useClaimDelivery() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (orderId: string) => ordersApi.claimDelivery(orderId),
    onSuccess: () => {
      invalidateWorkflowQueries(queryClient);
      appToast.success('toast.orders.claimed');
    },
    onError: appToast.fromError,
  });
}

export function useReleaseDeliveryClaim() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (v: string | { orderId: string; reason?: string; note?: string }) =>
      typeof v === 'string'
        ? ordersApi.releaseDeliveryClaim(v)
        : ordersApi.releaseDeliveryClaim(v.orderId, { reason: v.reason, note: v.note }),
    onSuccess: () => {
      invalidateWorkflowQueries(queryClient);
      appToast.success('toast.orders.claimReleased');
    },
    onError: appToast.fromError,
  });
}

export function useDriverReschedule() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (v: {
      orderId: string;
      leg: 'pickup' | 'delivery';
      scheduledAt: string;
      windowEnd?: string | null;
      windowKind?: string | null;
      note?: string;
    }) =>
      ordersApi.driverReschedule(v.orderId, {
        leg: v.leg,
        scheduledAt: v.scheduledAt,
        windowEnd: v.windowEnd,
        windowKind: v.windowKind as 'exact' | 'range' | 'until' | 'day' | null | undefined,
        note: v.note,
      }),
    onSuccess: () => {
      invalidateWorkflowQueries(queryClient);
      appToast.success('toast.orders.rescheduled');
    },
    onError: appToast.fromError,
  });
}

export function useConfirmEnRoute() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (orderId: string) => ordersApi.confirmEnRoute(orderId),
    onSuccess: () => {
      invalidateWorkflowQueries(queryClient);
      appToast.success('toast.orders.enRoute');
    },
    onError: appToast.fromError,
  });
}

export function useUndoEnRoute() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (orderId: string) => ordersApi.undoEnRoute(orderId),
    onSuccess: () => {
      invalidateWorkflowQueries(queryClient);
      appToast.success('toast.orders.enRouteUndone');
    },
    onError: appToast.fromError,
  });
}

export function useConfirmPickupInVan() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (orderId: string) => ordersApi.confirmPickupInVan(orderId),
    onSuccess: () => {
      invalidateWorkflowQueries(queryClient);
      appToast.success('toast.orders.pickupInVan');
    },
    onError: appToast.fromError,
  });
}

export function useUndoPickupInVan() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (orderId: string) => ordersApi.undoPickupInVan(orderId),
    onSuccess: () => {
      invalidateWorkflowQueries(queryClient);
      appToast.success('toast.orders.pickupInVanUndone');
    },
    onError: appToast.fromError,
  });
}

export function useRecordPickupItems() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      orderId,
      lines,
    }: {
      orderId: string;
      lines: PickupLinePayload[];
    }) => ordersApi.recordPickupItems(orderId, lines),
    // Yangi ro'yxat kelguncha «saqlanmoqda»: keyingi tahrir hamma buyumni
    // ekrandagi ro'yxatdan yuboradi, eskisi bo'lsa yangi buyum o'chib ketardi.
    onSuccess: async (_order, { orderId }) => {
      invalidateWorkflowQueries(queryClient);
      appToast.success('toast.orders.pickupSaved');
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['orders', 'my-tasks'] }),
        queryClient.invalidateQueries({ queryKey: ['orders', 'labels', orderId] }),
      ]);
    },
    onError: appToast.fromError,
  });
}

/** Haydovchi olib kelishda (mijoz uyida) turini o‘zgartiradi. */
export function useUpdatePickupOrderType() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      orderId,
      orderType,
    }: {
      orderId: string;
      orderType: 'standard' | 'express';
    }) => ordersApi.updatePickupOrderType(orderId, orderType),
    onSuccess: (_result, variables) => {
      invalidateWorkflowQueries(queryClient);
      queryClient.invalidateQueries({
        queryKey: queryKeys.orders.detail(variables.orderId),
      });
      appToast.success(
        variables.orderType === 'express'
          ? 'toast.orders.orderTypeExpress'
          : 'toast.orders.orderTypeStandard',
      );
    },
    onError: appToast.fromError,
  });
}

export function useSetPickupItemEvidence() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      itemId,
      photos,
      note,
    }: {
      itemId: string;
      photos?: string[];
      note?: string;
    }) => ordersApi.setPickupItemEvidence(itemId, { photos, note }),
    onSuccess: () => {
      invalidateWorkflowQueries(queryClient);
      appToast.success('toast.orders.evidenceSaved');
    },
    onError: appToast.fromError,
  });
}

export function useCompletePickup() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (orderId: string) => ordersApi.completePickup(orderId),
    onSuccess: () => {
      invalidateWorkflowQueries(queryClient);
      appToast.success('toast.orders.pickupRecorded');
    },
    onError: appToast.fromError,
  });
}

/**
 * Sexga topshirishni bekor qilish — qabul qiluvchi hali tasdiqlamagan,
 * gilam mashinada qoladi.
 */
export function useUndoCompletePickup() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (orderId: string) => ordersApi.undoCompletePickup(orderId),
    onSuccess: () => {
      invalidateWorkflowQueries(queryClient);
      appToast.success('toast.orders.pickupHandoverUndone');
    },
    onError: appToast.fromError,
  });
}

export function useStartDelivery() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (orderId: string) => ordersApi.startDelivery(orderId),
    onSuccess: () => {
      invalidateWorkflowQueries(queryClient);
      appToast.success('toast.orders.deliveryStarted');
    },
    onError: appToast.fromError,
  });
}

export function useMoveDriverStop(phase: DriverRoutePhase) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      orderId,
      direction,
    }: {
      orderId: string;
      direction: 'up' | 'down';
    }) => ordersApi.moveDriverStop(phase, orderId, direction),
    onSuccess: () => {
      invalidateWorkflowQueries(queryClient);
      // Qo'lda o'zgartirish ham sezilsin — ilgari jim saqlanardi.
      appToast.success('toast.orders.driverRouteReordered');
    },
    onError: appToast.fromError,
  });
}

export function useReorderDriverStops(phase: DriverRoutePhase) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (orderIds: string[]) =>
      ordersApi.reorderDriverStops(phase, orderIds),
    onSuccess: () => {
      invalidateWorkflowQueries(queryClient);
      // Qo'lda o'zgartirish ham sezilsin — ilgari jim saqlanardi.
      appToast.success('toast.orders.driverRouteReordered');
    },
    onError: appToast.fromError,
  });
}

export function useOptimizeDriverStops(phase: DriverRoutePhase) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => ordersApi.optimizeDriverStops(phase),
    onSuccess: () => {
      // Natijani sahifaning o'zi aytadi (nima o'zgardi yoki «allaqachon eng
      // qulay edi») — «yangilandi» toast'i o'sha xabarga zid chiqardi.
      invalidateWorkflowQueries(queryClient);
    },
    onError: appToast.fromError,
  });
}

export function useUndoDeliveryEnRoute() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (orderId: string) => ordersApi.undoDeliveryEnRoute(orderId),
    onSuccess: () => {
      invalidateWorkflowQueries(queryClient);
      appToast.success('toast.orders.deliveryEnRouteUndone');
    },
    onError: appToast.fromError,
  });
}

export function useCompleteDelivery() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      orderId,
      payment,
    }: {
      orderId: string;
      payment: CompletePaymentFormData;
    }) => ordersApi.completeDelivery(orderId, payment),
    onSuccess: (_data, vars) => {
      invalidateWorkflowQueries(queryClient);
      const paid = (vars.payment.lines ?? []).reduce(
        (s, l) => s + (Number(l.amount) || 0),
        0,
      );
      if (paid > 0.01) {
        // Naqd/click/terminal — kassa tasdig'ini kutadi
        appToast.success('toast.orders.deliveryCompletedPending');
      } else {
        // To'lovsiz / qarzga — kassa kutmaydi
        appToast.success('toast.orders.deliveryCompleted');
      }
    },
    onError: appToast.fromError,
  });
}

export function useClaimOnSite() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (orderId: string) => ordersApi.claimOnSite(orderId),
    onSuccess: () => {
      invalidateWorkflowQueries(queryClient);
      appToast.success('toast.orders.claimed');
    },
    onError: appToast.fromError,
  });
}

export function useReleaseOnSiteClaim() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (orderId: string) => ordersApi.releaseOnSiteClaim(orderId),
    onSuccess: () => {
      invalidateWorkflowQueries(queryClient);
      appToast.success('toast.orders.claimReleased');
    },
    onError: appToast.fromError,
  });
}

export function useConfirmOnSiteEnRoute() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (orderId: string) => ordersApi.confirmOnSiteEnRoute(orderId),
    onSuccess: () => {
      invalidateWorkflowQueries(queryClient);
      appToast.success('toast.orders.enRoute');
    },
    onError: appToast.fromError,
  });
}

export function useUndoOnSiteEnRoute() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (orderId: string) => ordersApi.undoOnSiteEnRoute(orderId),
    onSuccess: () => {
      invalidateWorkflowQueries(queryClient);
      appToast.success('toast.orders.enRouteUndone');
    },
    onError: appToast.fromError,
  });
}

export function useRecordOnSiteItems() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      orderId,
      lines,
    }: {
      orderId: string;
      lines: PickupLinePayload[];
    }) => ordersApi.recordOnSiteItems(orderId, lines),
    onSuccess: () => {
      invalidateWorkflowQueries(queryClient);
      appToast.success('toast.orders.pickupSaved');
    },
    onError: appToast.fromError,
  });
}

export function useAddOnSiteItems() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      orderId,
      lines,
    }: {
      orderId: string;
      lines: PickupLinePayload[];
    }) => ordersApi.addOnSiteItems(orderId, lines),
    onSuccess: () => {
      invalidateWorkflowQueries(queryClient);
      appToast.success('toast.orders.pickupSaved');
    },
    onError: appToast.fromError,
  });
}

export function useUndoOnSiteStartWork() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (orderId: string) => ordersApi.undoOnSiteStartWork(orderId),
    onSuccess: () => {
      invalidateWorkflowQueries(queryClient);
      appToast.success('toast.orders.washStartUndone');
    },
    onError: appToast.fromError,
  });
}

export function useStartOnSiteWork() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      orderId,
      lines,
      additionalWasherIds,
      shares,
    }: {
      orderId: string;
      lines?: PickupLinePayload[];
      additionalWasherIds?: string[];
      shares?: { workerId: string; percent: number }[];
    }) =>
      ordersApi.startOnSiteWork(orderId, {
        lines,
        additionalWasherIds,
        shares,
      }),
    onSuccess: () => {
      invalidateWorkflowQueries(queryClient);
      appToast.success('toast.orders.onSiteArrived');
    },
    onError: appToast.fromError,
  });
}

export function useStartOnSiteRewashWork() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      orderId,
      itemIds,
    }: {
      orderId: string;
      itemIds?: string[];
    }) => ordersApi.startOnSiteRewashWork(orderId, { itemIds }),
    onSuccess: () => {
      invalidateWorkflowQueries(queryClient);
      appToast.success('toast.orders.washStarted');
    },
    onError: appToast.fromError,
  });
}

export function useRequestOnSiteRewash(orderId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: {
      scope: 'all' | 'items';
      itemIds?: string[];
      onSiteWasherId: string;
      category: string;
      extraCategories?: string[];
      note?: string;
      photos?: string[];
    }) => ordersApi.requestOnSiteRewash(orderId, data),
    onSuccess: () => {
      invalidateWorkflowQueries(queryClient);
      void queryClient.invalidateQueries({ queryKey: ['orders', orderId] });
      appToast.success('toast.orders.onSiteRewashRequested');
    },
    onError: appToast.fromError,
  });
}

export function useJoinOnSite() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (orderId: string) => ordersApi.joinOnSite(orderId),
    onSuccess: () => {
      invalidateWorkflowQueries(queryClient);
      appToast.success('toast.orders.washRequested');
    },
    onError: appToast.fromError,
  });
}

export function useApproveOnSiteWasher() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      orderId,
      workerId,
    }: {
      orderId: string;
      workerId: string;
    }) => ordersApi.approveOnSiteWasher(orderId, workerId),
    onSuccess: () => {
      invalidateWorkflowQueries(queryClient);
      appToast.success('toast.orders.washerApproved');
    },
    onError: appToast.fromError,
  });
}

export function useRejectOnSiteWasher() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      orderId,
      workerId,
    }: {
      orderId: string;
      workerId: string;
    }) => ordersApi.rejectOnSiteWasher(orderId, workerId),
    onSuccess: () => {
      invalidateWorkflowQueries(queryClient);
      appToast.success('toast.orders.washerRemoved');
    },
    onError: appToast.fromError,
  });
}

export function useSetOnSiteWashers() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      orderId,
      washerIds,
      shares,
    }: {
      orderId: string;
      washerIds: string[];
      shares?: { workerId: string; percent: number }[];
    }) => ordersApi.setOnSiteWashers(orderId, washerIds, shares),
    onSuccess: () => {
      invalidateWorkflowQueries(queryClient);
      appToast.success('toast.orders.washersUpdated');
    },
    onError: appToast.fromError,
  });
}

export function useCompleteOnSite() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      orderId,
      payment,
    }: {
      orderId: string;
      payment?: CompletePaymentFormData;
    }) => ordersApi.completeOnSite(orderId, payment),
    onSuccess: () => {
      invalidateWorkflowQueries(queryClient);
      appToast.success('toast.orders.onSiteCompleted');
    },
    onError: appToast.fromError,
  });
}

export function useMeasureAndWash() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      itemId,
      width,
      length,
      area,
      unitPrice,
      additionalWasherIds,
      leadWasherId,
      shares,
    }: {
      itemId: string;
      width?: number;
      length?: number;
      area?: number;
      unitPrice?: number;
      additionalWasherIds?: string[];
      leadWasherId?: string;
      shares?: { workerId: string; percent: number }[];
    }) =>
      ordersApi.measureAndWash(itemId, {
        width,
        length,
        area,
        unitPrice,
        additionalWasherIds,
        leadWasherId,
        shares,
      }),
    onSuccess: () => {
      invalidateWorkflowQueries(queryClient);
      appToast.success('toast.orders.washStarted');
    },
    onError: appToast.fromError,
  });
}

export function useJoinWash() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (itemId: string) => ordersApi.joinWash(itemId),
    onSuccess: () => {
      invalidateWorkflowQueries(queryClient);
      appToast.success('toast.orders.washRequested');
    },
    onError: appToast.fromError,
  });
}

export function useApproveWasher() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ itemId, workerId }: { itemId: string; workerId: string }) =>
      ordersApi.approveWasher(itemId, workerId),
    onSuccess: () => {
      invalidateWorkflowQueries(queryClient);
      appToast.success('toast.orders.washerApproved');
    },
    onError: appToast.fromError,
  });
}

export function useRejectWasher() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ itemId, workerId }: { itemId: string; workerId: string }) =>
      ordersApi.rejectWasher(itemId, workerId),
    onSuccess: () => {
      invalidateWorkflowQueries(queryClient);
      appToast.success('toast.orders.washerRemoved');
    },
    onError: appToast.fromError,
  });
}

export function useSetWashers() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      itemId,
      washerIds,
      shares,
      leadWasherId,
    }: {
      itemId: string;
      washerIds: string[];
      shares?: { workerId: string; percent: number }[];
      leadWasherId?: string;
    }) => ordersApi.setWashers(itemId, washerIds, shares, leadWasherId),
    onSuccess: () => {
      invalidateWorkflowQueries(queryClient);
      appToast.success('toast.orders.washersUpdated');
    },
    onError: appToast.fromError,
  });
}

export function useCompleteWash() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: {
      itemId: string;
      dry?: boolean;
      dryingLocation?: string;
      dryingAreaId?: string;
      /** Shu buyum uchun aytilgan vaqt; yo'q — turning odatdagisi. */
      dryingMinutes?: number;
      /** Faqat xabar uchun: buyum endi qayerda («Rotor quritish · C»). */
      driesAt?: string | true;
    }) =>
      ordersApi.completeWash(input.itemId, {
        dry: input.dry,
        dryingLocation: input.dryingLocation,
        dryingAreaId: input.dryingAreaId,
        dryingMinutes: input.dryingMinutes,
      }),
    onSuccess: (_, { driesAt }) => {
      invalidateWorkflowQueries(queryClient);
      // Karta ro'yxatdan chiqib ketadi — qayerga ketgani shu yerda aytiladi.
      if (typeof driesAt === 'string') appToast.success('toast.orders.washCompletedAt', { place: driesAt });
      else appToast.success(driesAt ? 'toast.orders.washCompletedDrying' : 'toast.orders.washCompleted');
    },
    onError: appToast.fromError,
  });
}

/** Shu buyum yana qancha quriydi (tur sozlamasi o'zgarmaydi). */
export function useSetDryingTime() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ itemId, minutes }: { itemId: string; minutes: number }) => ordersApi.setDryingTime(itemId, minutes),
    onSuccess: () => {
      invalidateWorkflowQueries(queryClient);
      appToast.success('toast.orders.dryingTimeSaved');
    },
    onError: appToast.fromError,
  });
}

/** Quriyotgan buyumning joyini yozish yoki ko'chirish. */
export function useSetDryingPlace() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ itemId, ...data }: { itemId: string; dryingLocation: string; dryingAreaId: string }) =>
      ordersApi.setDryingPlace(itemId, data),
    onSuccess: () => {
      invalidateWorkflowQueries(queryClient);
      appToast.success('toast.orders.dryingPlaceSaved');
    },
    onError: appToast.fromError,
  });
}

/** Joyi yozilmagan buyum: qabul, quritish yoki javon. */
export function useSetItemPlace() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ itemId, ...data }: { itemId: string; stage: 'intake' | 'drying' | 'rack'; location: string; areaId: string }) =>
      ordersApi.setItemPlace(itemId, data),
    onSuccess: () => {
      invalidateWorkflowQueries(queryClient);
      appToast.success('toast.orders.itemPlaceSaved');
    },
    onError: appToast.fromError,
  });
}

export function useUndoWashStart() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (itemId: string) => ordersApi.undoWashStart(itemId),
    onSuccess: () => {
      invalidateWorkflowQueries(queryClient);
      appToast.success('toast.orders.washStartUndone');
    },
    onError: appToast.fromError,
  });
}

export function useUndoWashComplete() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (itemId: string) => ordersApi.undoWashComplete(itemId),
    onSuccess: () => {
      invalidateWorkflowQueries(queryClient);
      appToast.success('toast.orders.washCompleteUndone');
    },
    onError: appToast.fromError,
  });
}

export function useCancelWashJoin() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (itemId: string) => ordersApi.cancelWashJoin(itemId),
    onSuccess: () => {
      invalidateWorkflowQueries(queryClient);
      appToast.success('toast.orders.washJoinCancelled');
    },
    onError: appToast.fromError,
  });
}

export function useStartPackaging() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      itemId,
      rackNumber,
      additionalPackagerIds,
      leadPackagerId,
      shares,
    }: {
      itemId: string;
      rackNumber?: string;
      additionalPackagerIds?: string[];
      leadPackagerId?: string;
      shares?: { workerId: string; percent: number }[];
    }) =>
      ordersApi.startPackaging(itemId, {
        rackNumber,
        additionalPackagerIds,
        leadPackagerId,
        shares,
      }),
    onSuccess: () => {
      invalidateWorkflowQueries(queryClient);
      appToast.success('toast.orders.packagingStarted');
    },
    onError: appToast.fromError,
  });
}

export function useCompletePackaging() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      itemId,
      rackNumber,
      rackAreaId,
    }: {
      itemId: string;
      rackNumber?: string;
      rackAreaId?: string;
    }) => ordersApi.completePackaging(itemId, rackNumber, rackAreaId),
    onSuccess: () => {
      invalidateWorkflowQueries(queryClient);
      appToast.success('toast.orders.packaged');
    },
    onError: appToast.fromError,
  });
}

export function useUndoPackagingStart() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (itemId: string) => ordersApi.undoPackagingStart(itemId),
    onSuccess: () => {
      invalidateWorkflowQueries(queryClient);
      appToast.success('toast.orders.packagingStartUndone');
    },
    onError: appToast.fromError,
  });
}

export function useUndoPackagingComplete() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (itemId: string) => ordersApi.undoPackagingComplete(itemId),
    onSuccess: () => {
      invalidateWorkflowQueries(queryClient);
      appToast.success('toast.orders.packagingCompleteUndone');
    },
    onError: appToast.fromError,
  });
}

export function useCancelPackagingJoin() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (itemId: string) => ordersApi.cancelPackagingJoin(itemId),
    onSuccess: () => {
      invalidateWorkflowQueries(queryClient);
      appToast.success('toast.orders.packagingJoinCancelled');
    },
    onError: appToast.fromError,
  });
}

export function useJoinPackaging() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (itemId: string) => ordersApi.joinPackaging(itemId),
    onSuccess: () => {
      invalidateWorkflowQueries(queryClient);
      appToast.success('toast.orders.washRequested');
    },
    onError: appToast.fromError,
  });
}

export function useApprovePackager() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ itemId, workerId }: { itemId: string; workerId: string }) =>
      ordersApi.approvePackager(itemId, workerId),
    onSuccess: () => {
      invalidateWorkflowQueries(queryClient);
      appToast.success('toast.orders.washerApproved');
    },
    onError: appToast.fromError,
  });
}

export function useRejectPackager() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ itemId, workerId }: { itemId: string; workerId: string }) =>
      ordersApi.rejectPackager(itemId, workerId),
    onSuccess: () => {
      invalidateWorkflowQueries(queryClient);
      appToast.success('toast.orders.washerRemoved');
    },
    onError: appToast.fromError,
  });
}

export function useSetPackagers() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      itemId,
      packagerIds,
      shares,
    }: {
      itemId: string;
      packagerIds: string[];
      shares?: { workerId: string; percent: number }[];
    }) => ordersApi.setPackagers(itemId, packagerIds, shares),
    onSuccess: () => {
      invalidateWorkflowQueries(queryClient);
      appToast.success('toast.orders.washersUpdated');
    },
    onError: appToast.fromError,
  });
}

export function useRewashItem() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      itemId,
      category,
      extraCategories,
      note,
      photos,
    }: {
      itemId: string;
      category: string;
      extraCategories?: string[];
      note?: string;
      photos?: string[];
    }) =>
      ordersApi.rewashItem(itemId, {
        category,
        extraCategories,
        note,
        photos,
      }),
    onSuccess: () => {
      invalidateWorkflowQueries(queryClient);
      appToast.success('toast.orders.rewash');
    },
    onError: appToast.fromError,
  });
}

export function useCorrectOrderItem(orderId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      itemId,
      ...data
    }: {
      itemId: string;
      width?: number;
      length?: number;
      area?: number;
      quantity?: number;
      unitPrice?: number;
      rackNumber?: string;
      note?: string;
      defectNote?: string;
      defectPhotos?: string[];
    }) => ordersApi.correctOrderItem(itemId, data),
    onSuccess: () => {
      invalidateWorkflowQueries(queryClient);
      queryClient.invalidateQueries({ queryKey: queryKeys.orders.detail(orderId) });
      appToast.success('toast.orders.itemCorrected');
    },
    onError: appToast.fromError,
  });
}

export function useDeleteOrderItem(orderId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (itemId: string) => ordersApi.deleteOrderItem(itemId),
    onSuccess: () => {
      invalidateWorkflowQueries(queryClient);
      queryClient.invalidateQueries({ queryKey: queryKeys.orders.detail(orderId) });
      appToast.success('toast.orders.itemRemoved');
    },
    onError: appToast.fromError,
  });
}

/**
 * Buyumni buyurtmadan chiqarish (bekor qilish / yo'qolgan) va qaytarish.
 *
 * Uchalasi bir xil natijani qaytaradi (buyurtma + `overpaidAmount`), shuning
 * uchun bitta hook — chaqiruvchi faqat amalni tanlaydi.
 */
export function useItemRemoval(orderId: string) {
  const queryClient = useQueryClient();
  const done = (messageKey: string) => () => {
    invalidateWorkflowQueries(queryClient);
    queryClient.invalidateQueries({
      queryKey: queryKeys.orders.detail(orderId),
    });
    appToast.success(messageKey);
  };

  const cancelItem = useMutation({
    mutationFn: ({ itemId, reason }: { itemId: string; reason: string }) =>
      ordersApi.cancelOrderItem(itemId, reason),
    onSuccess: done('toast.orders.itemCancelled'),
    onError: appToast.fromError,
  });

  const markLost = useMutation({
    mutationFn: ({ itemId, reason }: { itemId: string; reason: string }) =>
      ordersApi.markItemLost(itemId, reason),
    onSuccess: done('toast.orders.itemLost'),
    onError: appToast.fromError,
  });

  const markFound = useMutation({
    mutationFn: (itemId: string) => ordersApi.markItemFound(itemId),
    onSuccess: done('toast.orders.itemFound'),
    onError: appToast.fromError,
  });

  return { cancelItem, markLost, markFound };
}

/**
 * Qabulda «kelmadi» — qabul qiluvchi nomuvofiqlikni qayd etadi.
 *
 * Bu O'CHIRISH emas: buyum tarixda qoladi, haydovchiga xabar ketadi va
 * qarorni (xato yozuv yoki haqiqiy yo'qotish) rahbar qabul qiladi.
 */
export function useReportItemNotArrived() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ itemId, note }: { itemId: string; note?: string }) =>
      ordersApi.reportItemNotArrived(itemId, note),
    onSuccess: () => {
      invalidateWorkflowQueries(queryClient);
      appToast.success('toast.orders.itemNotArrived');
    },
    onError: appToast.fromError,
  });
}

/**
 * Sexdan berishda «topilmadi» — beruvchi javonda yo'qligini qayd etadi.
 * Holat darrov `lost`; tovon/ayb keyin `/losses` da.
 */
export function useReportItemMissingAtDispatch() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ itemId, reason }: { itemId: string; reason: string }) =>
      ordersApi.markItemMissingAtDispatch(itemId, reason),
    onSuccess: () => {
      invalidateWorkflowQueries(queryClient);
      appToast.success('toast.orders.itemMissingAtDispatch');
    },
    onError: appToast.fromError,
  });
}

/**
 * Qabulda ortiqcha buyum — «kelmadi» ning ko'zgusi.
 *
 * Bu yerda buyum ro'yxatga QO'SHILADI (xabar bilan cheklanmaydi): gilam
 * jismonan sexda turibdi va ro'yxatga kirmasa umuman kuzatilmaydi.
 */
export function useAddItemsAtIntake(orderId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      lines,
      note,
    }: {
      lines: IntakeExtraLinePayload[];
      note?: string;
    }) => ordersApi.addItemsAtIntake(orderId, lines, note),
    onSuccess: () => {
      invalidateWorkflowQueries(queryClient);
      queryClient.invalidateQueries({
        queryKey: queryKeys.orders.detail(orderId),
      });
      appToast.success('toast.orders.itemsAddedAtIntake');
    },
    onError: appToast.fromError,
  });
}

export function useUpdateOrderAdmin(orderId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: UpdateOrderAdminPayload) =>
      ordersApi.updateOrderAdmin(orderId, data),
    onSuccess: () => {
      invalidateWorkflowQueries(queryClient);
      queryClient.invalidateQueries({ queryKey: queryKeys.orders.detail(orderId) });
      appToast.success('toast.orders.orderUpdated');
    },
    onError: appToast.fromError,
  });
}

/**
 * Shoshilinchga olish / chiqarish — turdan mustaqil amal, o'z ruxsati bilan
 * (`order_mark_urgent`). Sidebar badge'i ham yangilanishi kerak, shuning uchun
 * ops-counts so'rovi ham bekor qilinadi.
 */
export function useSetOrderUrgent(orderId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: SetOrderUrgentFormData) =>
      ordersApi.setUrgent(orderId, data),
    onSuccess: (_result, variables) => {
      invalidateWorkflowQueries(queryClient);
      queryClient.invalidateQueries({ queryKey: queryKeys.orders.detail(orderId) });
      queryClient.invalidateQueries({ queryKey: ['orders', 'ops-counts'] });
      appToast.success(
        variables.isUrgent
          ? 'toast.orders.markedUrgent'
          : 'toast.orders.urgentCleared',
      );
    },
    onError: appToast.fromError,
  });
}

// --- Ombor (sklad) ---

export function useWarehouseOrders(params?: Record<string, unknown>) {
  return useQuery({
    queryKey: ['orders', 'warehouse', params ?? {}],
    queryFn: () => ordersApi.getWarehouse(params),
  });
}

export function useWarehouseCounts(
  params?: Record<string, unknown>,
  enabled = true,
) {
  return useQuery({
    queryKey: ['orders', 'warehouse-counts', params ?? {}],
    queryFn: () => ordersApi.getWarehouseCounts(params),
    enabled,
  });
}

/**
 * «Ish jarayoni» menyusi badge'lari — sidebar uchun.
 * Real vaqtda SSE signali bilan yangilanadi (topic: queues); interval —
 * oqim uzilgan holat uchun zaxira.
 */
export function useOpsQueueCounts(enabled = true) {
  return useQuery({
    queryKey: ['orders', 'ops-counts'],
    queryFn: () => ordersApi.getOpsQueueCounts(),
    enabled,
    staleTime: 30_000,
    refetchInterval: 120_000,
  });
}

/**
 * Ro'yxat chiplaridagi sonlar. Ro'yxat bilan BIR XIL parametrlar yuboriladi
 * — aks holda chipdagi raqam bosilgandan keyingi natijaga to'g'ri kelmasdi.
 */
export function useOrderViewCounts(params: Record<string, unknown>) {
  return useQuery({
    queryKey: ['orders', 'view-counts', params],
    queryFn: () => ordersApi.getOrderViewCounts(params),
    staleTime: 30_000,
    // Filtr almashganda son yo'qolib-chiqmasin — tablar kengligi sakrardi.
    placeholderData: keepPreviousData,
  });
}

/** Operatorning bosh sahifasi: o'zi ochgan, e'tibor kerak buyurtmalar. */
export function useOwnOrders() {
  return useQuery({
    queryKey: ['orders', 'my-attention'],
    queryFn: () => ordersApi.myAttention(),
    refetchInterval: 60_000,
  });
}

export function useOperatorReadyCounts(enabled = true) {
  return useQuery({
    queryKey: ['orders', 'operator-ready-counts'],
    queryFn: () => ordersApi.getOperatorReadyCounts(),
    enabled,
  });
}

export function useDeliveryUrgencyCounts(
  params?: Record<string, unknown>,
  enabled = true,
) {
  return useQuery({
    queryKey: ['orders', 'delivery-urgency-counts', params ?? {}],
    queryFn: () => ordersApi.getDeliveryUrgencyCounts(params),
    enabled,
  });
}

export function useRequestStorage() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      orderId,
      storageReason,
      expectedRetrievalAt,
    }: {
      orderId: string;
      storageReason?: string;
      expectedRetrievalAt?: string;
    }) => ordersApi.requestStorage(orderId, { storageReason, expectedRetrievalAt }),
    onSuccess: (_data, variables) => {
      invalidateWorkflowQueries(queryClient);
      queryClient.invalidateQueries({
        queryKey: queryKeys.orders.detail(variables.orderId),
      });
      appToast.success('toast.orders.storageRequested');
    },
    onError: appToast.fromError,
  });
}

export function useReturnToStorage() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      orderId,
      ...data
    }: {
      orderId: string;
      disposition?: 'storage' | 'rewash' | 'reschedule';
      note?: string;
      expectedRetrievalAt?: string;
    }) => ordersApi.returnToStorage(orderId, data),
    onSuccess: () => {
      invalidateWorkflowQueries(queryClient);
      appToast.success('toast.orders.returnedToStorage');
    },
    onError: appToast.fromError,
  });
}

/**
 * Haydovchi «sexga qaytardim» ni bekor qiladi — gilam mashinasida qoladi
 * va u yana urinib ko'radi.
 */
export function useUndoReturnHandover() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (orderId: string) => ordersApi.undoReturnHandover(orderId),
    onSuccess: () => {
      invalidateWorkflowQueries(queryClient);
      appToast.success('toast.orders.returnHandoverUndone');
    },
    onError: appToast.fromError,
  });
}

export function useReturnItemsForRewash() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      orderId,
      ...data
    }: {
      orderId: string;
      itemIds: string[];
      category: string;
      extraCategories?: string[];
      note?: string;
      photos?: string[];
    }) => ordersApi.returnItemsForRewash(orderId, data),
    onSuccess: () => {
      invalidateWorkflowQueries(queryClient);
      appToast.success('toast.orders.returnedForRewash');
    },
    onError: appToast.fromError,
  });
}

export function useIntakeOrders(params?: Record<string, unknown>) {
  return useQuery({
    queryKey: ['orders', 'intake', params ?? {}],
    queryFn: () => ordersApi.getIntake(params),
  });
}

export function useIntakeCount(enabled = true) {
  return useQuery({
    queryKey: ['orders', 'intake-count'],
    queryFn: () => ordersApi.getIntakeCount(),
    enabled,
  });
}

export function useConfirmIntake() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      orderId,
      ...data
    }: {
      orderId: string;
      disposition?: 'storage' | 'rewash' | 'reschedule';
      category?: string;
      extraCategories?: string[];
      note?: string;
      expectedRetrievalAt?: string;
      /** Sexdagi joy — rejimi korxona sozlamasidan. */
      intakeLocation?: string;
      /** Qabul hududlari turlicha bo‘lsa — har hududning joyi. */
      areaLocations?: Record<string, string>;
      /** Har buyumning joyi: { [itemId]: joy }. */
      itemLocations?: Record<string, string>;
      /** Qayta yetkazishda: buyum qaysi javonga qo'yildi. */
      rackNumber?: string;
      /** Omborga qo'yishda: ombordagi joy (kiritilsa darrov joylashadi). */
      warehouseLocation?: string;
    }) => ordersApi.confirmIntake(orderId, data),
    onSuccess: () => {
      invalidateWorkflowQueries(queryClient);
      appToast.success('toast.orders.intakeConfirmed');
    },
    onError: appToast.fromError,
  });
}

export function useReceiveCustomerIntake() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      orderId,
      lines,
    }: {
      orderId: string;
      lines?: PickupLinePayload[];
      intakeLocation?: string;
    }) => ordersApi.receiveCustomerIntake(orderId, { lines }),
    // Yangi ro'yxat kelguncha «saqlanmoqda» (`useRecordPickupItems` kabi): sex
    // kartasi har saqlashda HAMMA qatorni yuboradi, eski ro'yxatdan keyingi
    // qo'shish hozirgina qo'shilgan buyumni o'chirardi.
    onSuccess: async (_data, vars) => {
      invalidateWorkflowQueries(queryClient);
      await queryClient.invalidateQueries({ queryKey: ['orders', 'intake'] });
      // Qatorlar = qoralama saqlash; qatorlarsiz = sexga topshirish
      // (ko‘pincha darhol «Qabul qildim» bilan ketadi — toast shu yerda emas).
      if (vars.lines?.length) {
        appToast.success('toast.orders.pickupSaved');
      }
    },
    onError: appToast.fromError,
  });
}

/** Sexdagi joyni keyin o'zgartirish (buyumlar boshqa joyga ko'chsa). */
export function useUpdateIntakeLocation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      orderId,
      intakeLocation,
    }: {
      orderId: string;
      intakeLocation: string;
    }) => ordersApi.updateIntakeLocation(orderId, intakeLocation),
    onSuccess: () => {
      invalidateWorkflowQueries(queryClient);
      appToast.success('toast.orders.intakeLocationUpdated');
    },
    onError: appToast.fromError,
  });
}

export function useUpdateOrderServiceLocation(orderId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: {
      address?: string;
      addressDetails?: string;
      locationLat?: number;
      locationLng?: number;
      locationSource?: 'search' | 'map' | 'visit';
    }) => ordersApi.updateServiceLocation(orderId, data),
    onSuccess: () => {
      invalidateWorkflowQueries(queryClient);
      appToast.success('toast.customers.locationUpdated');
    },
    onError: appToast.fromError,
  });
}

export function useConfirmStorage() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      orderId,
      warehouseLocation,
      expectedRetrievalAt,
    }: {
      orderId: string;
      /** Rejimi korxona sozlamasidan — «o'chirilgan» bo'lsa umuman yuborilmaydi. */
      warehouseLocation?: string;
      expectedRetrievalAt?: string;
    }) =>
      ordersApi.confirmStorage(orderId, { warehouseLocation, expectedRetrievalAt }),
    onSuccess: (_data, variables) => {
      invalidateWorkflowQueries(queryClient);
      queryClient.invalidateQueries({
        queryKey: queryKeys.orders.detail(variables.orderId),
      });
      appToast.success('toast.orders.storageConfirmed');
    },
    onError: appToast.fromError,
  });
}

export function useUpdateStorage() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      orderId,
      ...data
    }: {
      orderId: string;
      warehouseLocation?: string;
      storageReason?: string;
      expectedRetrievalAt?: string;
    }) => ordersApi.updateStorage(orderId, data),
    onSuccess: (_data, variables) => {
      invalidateWorkflowQueries(queryClient);
      queryClient.invalidateQueries({
        queryKey: queryKeys.orders.detail(variables.orderId),
      });
      appToast.success('toast.orders.storageUpdated');
    },
    onError: appToast.fromError,
  });
}

export function useAddOrderItems(orderId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (lines: PickupLinePayload[]) => ordersApi.addOrderItems(orderId, lines),
    onSuccess: () => {
      invalidateWorkflowQueries(queryClient);
      queryClient.invalidateQueries({ queryKey: queryKeys.orders.detail(orderId) });
      appToast.success('toast.orders.itemsAdded');
    },
    onError: appToast.fromError,
  });
}

/**
 * Buyurtmaga promokod qo'shish / olib tashlash. Xato — chaqiruvchida (oyna
 * ichida sababi bilan ko'rsatiladi, `promoRejectionOf`), shuning uchun toast yo'q.
 */
export function useOrderPromo(orderId: string) {
  const queryClient = useQueryClient();
  const refresh = (messageKey: string) => () => {
    invalidateWorkflowQueries(queryClient);
    queryClient.invalidateQueries({ queryKey: queryKeys.orders.detail(orderId) });
    appToast.success(messageKey);
  };
  const apply = useMutation({
    mutationFn: (code: string) => promotionsApi.applyToOrder(orderId, code),
    onSuccess: refresh('orderDetail.promo.applied'),
  });
  const remove = useMutation({
    mutationFn: (target?: OrderPromoTarget) => promotionsApi.removeFromOrder(orderId, target),
    onSuccess: refresh('orderDetail.promo.removed'),
    onError: appToast.fromError,
  });
  return { apply, remove };
}
