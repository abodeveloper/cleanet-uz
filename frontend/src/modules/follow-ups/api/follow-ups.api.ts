import { api } from '@/api';
import { buildDiscountPayload } from '@/modules/orders/lib/discount-payload';
import { fromDatetimeLocalValue } from '@/lib/format-date';
import type { OperatorCallFormData } from '../schemas/operator-call.schema';
import type {
  FollowUpQueueResponse,
  FollowUpHistoryResponse,
  HandleOperatorCallResponse,
  CustomerCallLogsResponse,
  CompanyCallLogsResponse,
  FollowUpCallResult,
  QualityCallResult,
  QualityStats,
} from '../types/follow-up.types';

function serializeNewCustomer(data: OperatorCallFormData) {
  return {
    fullName: data.fullName,
    phoneNumber: data.lookupPhone,
    phoneNumber2: data.phoneNumber2?.trim() || undefined,
    address: data.address?.trim() || undefined,
    locationLat: data.locationLat,
    locationLng: data.locationLng,
    segment: data.segment,
    source: data.source,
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

  handleCall: (data: OperatorCallFormData) => {
    const payload: Record<string, unknown> = {
      outcome: data.outcome,
      followUpId: data.followUpId || undefined,
    };

    if (data.customerId) {
      payload.customerId = data.customerId;
    } else {
      payload.newCustomer = serializeNewCustomer(data);
    }

    if (data.outcome === 'order') {
      payload.fulfillmentMode = data.fulfillmentMode;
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
        payload.pickupScheduledAt =
          fromDatetimeLocalValue(data.pickupScheduledAt) || undefined;
      }
      if (data.fulfillmentMode === 'workshop' && data.deliveryMode === 'driver') {
        const deliveryDriverId =
          data.sameAsPickupDriver && data.pickupMode === 'driver'
            ? data.driverId
            : data.deliveryDriverId;
        payload.deliveryDriverId = deliveryDriverId || undefined;
      }
      payload.notes = data.notes || undefined;
      payload.priority = data.priority;
      if (data.priority === 'express' && data.priorityReason?.trim()) {
        payload.priorityReason = data.priorityReason.trim();
      }
      const promised = fromDatetimeLocalValue(data.promisedAt);
      if (promised) payload.promisedAt = promised;
      const { discountType: _discountType, ...discount } = buildDiscountPayload(data);
      Object.assign(payload, discount);
    }

    if (data.outcome === 'follow_up') {
      payload.followUpScheduledAt = fromDatetimeLocalValue(
        data.followUpScheduledAt,
      );
      payload.followUpNotes = data.followUpNotes || undefined;
    }

    if (data.outcome === 'declined') {
      payload.declinedNote = data.declinedNote || undefined;
    }

    return api
      .post<HandleOperatorCallResponse>('/follow-ups/handle-call', payload)
      .then((r) => r.data);
  },

  complete: (id: string, result: FollowUpCallResult, outcomeNote: string) =>
    api
      .patch(`/follow-ups/${id}/complete`, { result, outcomeNote })
      .then((r) => r.data),

  completeQuality: (id: string, result: QualityCallResult, note?: string) =>
    api
      .patch(`/follow-ups/${id}/complete-quality`, { result, note })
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
