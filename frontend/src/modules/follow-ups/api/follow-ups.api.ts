import { api } from '@/api';
import { timeWindowFields } from '@/modules/orders/utils/time-window';
import { buildDiscountPayload } from '@/modules/orders/lib/discount-payload';
import { fromDatetimeLocalValue } from '@/lib/format-date';
import type { OperatorCallFormData } from '../schemas/operator-call.schema';
import type {
  FollowUpQueueItem,
  FollowUpHistoryResponse,
  FollowUpQueueResponse,
  HandleOperatorCallResponse,
  CustomerCallLogsResponse,
  CompanyCallLogsResponse,
  CompleteFollowUpInput,
  QualityCallResult,
  QualityStats,
} from '../types/follow-up.types';
import { serializeCompleteFollowUp } from '../utils/complete-follow-up';

function serializeNewCustomer(data: OperatorCallFormData) {
  return {
    fullName: data.fullName,
    phoneNumber: data.lookupPhone,
    phoneNumber2: data.phoneNumber2?.trim() || undefined,
    address: data.address?.trim() || undefined,
    addressDetails: data.addressDetails?.trim() || undefined,
    locationLat: data.locationLat,
    locationLng: data.locationLng,
    locationSource: data.locationLat != null ? data.locationSource : undefined,
    segment: data.segment || undefined,
    source: data.source || undefined,
    sourceNote: data.sourceNote?.trim() || undefined,
  };
}

export const followUpsApi = {
  getQueue: (params?: Record<string, string | number | undefined>) =>
    api
      .get<FollowUpQueueResponse>('/follow-ups/queue', { params })
      .then((r) => r.data),

  getHistory: (params?: Record<string, string | number | undefined>) =>
    api
      .get<FollowUpHistoryResponse>('/follow-ups/history', { params })
      .then((r) => r.data),

  getPendingSalesForCustomer: (customerId: string) =>
    api
      .get<FollowUpQueueItem | null>(
        `/follow-ups/customer/${customerId}/pending-sales`,
      )
      .then((r) => r.data),

  handleCall: (data: OperatorCallFormData) => {
    const payload: Record<string, unknown> = {
      outcome: data.outcome,
      followUpId: data.followUpId || undefined,
      channel: data.channel || undefined,
    };

    if (data.customerId) {
      payload.customerId = data.customerId;
      // Ismsiz odam — operator gaplashib bilgan ism (server faqat belgisi
      // bor odamga yozadi).
      if (data.customerNameUnknown && data.fullName.trim()) {
        payload.customerName = data.fullName.trim();
      }
      // Manzil qo‘ng‘iroqda yangilanishi mumkin — faqat berilgan maydonlar.
      const customerLocation: {
        address?: string;
        addressDetails?: string;
        locationLat?: number;
        locationLng?: number;
        locationSource?: string;
      } = {};
      if (data.address !== undefined) {
        customerLocation.address = data.address.trim();
      }
      if (data.addressDetails !== undefined) {
        customerLocation.addressDetails = data.addressDetails.trim();
      }
      if (data.locationLat != null && data.locationLng != null) {
        customerLocation.locationLat = data.locationLat;
        customerLocation.locationLng = data.locationLng;
        if (data.locationSource) customerLocation.locationSource = data.locationSource;
      }
      if (Object.keys(customerLocation).length > 0) {
        payload.customerLocation = customerLocation;
      }
    } else {
      payload.newCustomer = serializeNewCustomer(data);
    }

    if (data.outcome === 'order') {
      payload.fulfillmentMode = data.fulfillmentMode;
      if (data.promoSmsConsent) payload.promoSmsConsent = true;
      if (data.fulfillmentMode === 'on_site') {
        payload.onSiteWasherId = data.onSiteWasherId || undefined;
        payload.onSiteNote = data.onSiteNote?.trim() || undefined;
        payload.onSiteScheduledAt =
          fromDatetimeLocalValue(data.onSiteScheduledAt) || undefined;
      } else {
        payload.pickupMode = data.pickupMode;
        payload.deliveryMode = data.deliveryMode;
      }
      if (data.fulfillmentMode === 'workshop' && data.pickupMode === 'driver') {
        payload.driverId = data.driverId || undefined;
        payload.driverNote = data.driverNote?.trim() || undefined;
        // Oraliq (`time-window.ts`); eski mijoz maydoni zaxira.
        Object.assign(
          payload,
          data.pickupWindow
            ? timeWindowFields('pickup', data.pickupWindow)
            : {
                pickupScheduledAt:
                  fromDatetimeLocalValue(data.pickupScheduledAt) || undefined,
              },
        );
      }
      if (data.fulfillmentMode === 'workshop' && data.deliveryMode === 'driver') {
        const deliveryDriverId =
          data.sameAsPickupDriver && data.pickupMode === 'driver'
            ? data.driverId
            : data.deliveryDriverId;
        payload.deliveryDriverId = deliveryDriverId || undefined;
      }
      payload.notes = data.notes || undefined;
      if (data.expectedItems?.length) {
        payload.expectedItems = data.expectedItems.map((i) => ({ ...i, kind: i.kind ?? undefined }));
      }
      // Tur va qo'lda va'da — FAQAT sex oqimida. Joyida yuvishda ikkalasi
      // ham mavjud emas: muddat tashrif vaqtining o'zi. Forma qiymati
      // default bo'lib turgani uchun bu yerda kesib tashlanadi (server ham
      // e'tiborsiz qoldiradi, lekin soxta qiymat yo'lga chiqmagani ma'qul).
      // Tur, shoshilinch va qo'lda va'da — FAQAT sex oqimida. Joyida
      // yuvishda uchalasi ham mavjud emas: muddat va ustuvorlik tashrif
      // vaqtining o'zi. Forma qiymatlari default bo'lib turgani uchun shu
      // yerda kesiladi (server ham rad etadi, lekin soxta qiymat yo'lga
      // chiqmagani ma'qul).
      if (data.fulfillmentMode !== 'on_site') {
        payload.orderType = data.orderType;
        // Bo'sh ro'yxat ham yuboriladi: operator «odatda» ishini olib tashlagan.
        if (data.serviceAddons) payload.serviceAddons = data.serviceAddons;
        const promised = fromDatetimeLocalValue(data.promisedAt);
        if (promised) payload.promisedAt = promised;
        if (data.isUrgent) {
          payload.isUrgent = true;
          if (data.urgentReason?.trim()) {
            payload.urgentReason = data.urgentReason.trim();
          }
        }
      }
      const { discountType: _discountType, ...discount } = buildDiscountPayload(data);
      Object.assign(payload, discount);
      if (data.promoCode?.trim()) payload.promoCode = data.promoCode.trim();
    }

    if (data.outcome === 'follow_up') {
      payload.followUpScheduledAt = fromDatetimeLocalValue(
        data.followUpScheduledAt,
      );
      payload.followUpReasonCategory = data.followUpReasonCategory || undefined;
      if (data.followUpReasonCategory === 'other') {
        payload.followUpNotes = data.followUpNotes.trim() || undefined;
      }
    }

    if (data.outcome === 'declined') {
      payload.declinedReasonCategory = data.declinedReasonCategory || undefined;
      if (data.declinedReasonCategory === 'other') {
        payload.declinedNote = data.declinedNote.trim() || undefined;
      }
    }

    return api
      .post<HandleOperatorCallResponse>('/follow-ups/handle-call', payload)
      .then((r) => r.data);
  },

  complete: (id: string, input: CompleteFollowUpInput) =>
    api
      .patch(`/follow-ups/${id}/complete`, serializeCompleteFollowUp(input))
      .then((r) => r.data),

  completeQuality: (
    id: string,
    result: QualityCallResult,
    note?: string,
    reason?: string,
    extra?: { rating?: number; itemIds?: string[] },
  ) =>
    api
      .patch(`/follow-ups/${id}/complete-quality`, {
        result,
        note,
        ...(reason ? { reason } : {}),
        ...(extra?.rating ? { rating: extra.rating } : {}),
        ...(extra?.itemIds?.length ? { itemIds: extra.itemIds } : {}),
      })
      .then((r) => r.data),

  getQualityStats: () =>
    api.get<QualityStats>('/follow-ups/quality/stats').then((r) => r.data),

  cancel: (id: string, outcomeNote?: string) =>
    api.patch(`/follow-ups/${id}/cancel`, { outcomeNote }).then((r) => r.data),

  reschedule: (id: string, scheduledAt: string, notes?: string) =>
    api
      .patch(`/follow-ups/${id}/reschedule`, {
        scheduledAt: fromDatetimeLocalValue(scheduledAt),
        notes,
      })
      .then((r) => r.data),

  getCustomerLogs: (
    customerId: string,
    params?: Record<string, string | number | undefined>,
  ) =>
    api
      .get<CustomerCallLogsResponse>(`/follow-ups/customer/${customerId}/logs`, {
        params,
      })
      .then((r) => r.data),

  getAllLogs: (params?: Record<string, string | number | undefined>) =>
    api
      .get<CompanyCallLogsResponse>('/follow-ups/logs', { params })
      .then((r) => r.data),
};
