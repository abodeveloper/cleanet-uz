import type { PaginatedResponse } from '@/api/types';
import type { CustomerSegment } from '@/modules/customers/constants';
import type { Order } from '@/modules/orders';

export type FollowUpUrgency = 'overdue' | 'today' | 'upcoming';

export type FollowUpKind = 'sales' | 'quality';

export type CustomerSatisfaction = 'satisfied' | 'neutral' | 'dissatisfied';

export type QualityCallResult =
  | 'satisfied'
  | 'neutral'
  | 'dissatisfied'
  | 'unreachable';

export const QUALITY_CALL_RESULTS = [
  'satisfied',
  'neutral',
  'dissatisfied',
] as const satisfies readonly QualityCallResult[];

export type FollowUpQueueItem = {
  id: string;
  kind: FollowUpKind;
  scheduledAt: string;
  notes: string | null;
  reasonCategory: string | null;
  urgency: FollowUpUrgency;
  customer: {
    id: string;
    fullName: string;
    phoneNumber: string;
    phoneNumber2: string | null;
    address: string | null;
    segment: CustomerSegment | null;
  } | null;
  operator: { id: string; fullName: string } | null;
  order: {
    id: string;
    orderNumber: number;
    deliveredAt: string | null;
    fulfillmentMode?: 'workshop' | 'on_site';
    /** Sifat qo'ng'irog'i: mijoz botda qo'ygan baho va izoh. */
    customerRating?: number | null;
    customerRatingComment?: string | null;
    customerRatingReason?: string | null;
  } | null;
  createdAt: string;
};

export type QualityStats = {
  queue: {
    overdue: number;
    today: number;
    upcoming: number;
    total: number;
  };
  satisfied: number;
  neutral: number;
  dissatisfied: number;
  unreachable: number;
  rated: number;
  satisfactionRate: number | null;
};

export type FollowUpQueueResponse = PaginatedResponse<FollowUpQueueItem> & {
  counts: {
    overdue: number;
    today: number;
    upcoming: number;
    total: number;
  };
};

export type FollowUpHistoryItem = {
  id: string;
  kind: FollowUpKind;
  status: 'completed' | 'cancelled' | 'converted';
  scheduledAt: string;
  completedAt: string | null;
  notes: string | null;
  reasonCategory: string | null;
  outcomeNote: string | null;
  satisfaction: CustomerSatisfaction | null;
  hasComplaint: boolean;
  customer: {
    id: string;
    fullName: string;
    phoneNumber: string;
    segment: CustomerSegment | null;
  } | null;
  operator: { id: string; fullName: string } | null;
  order: {
    id: string;
    orderNumber: number;
    fulfillmentMode?: 'workshop' | 'on_site';
    /** Sifat qo'ng'irog'i: mijoz botda qo'ygan baho va izoh. */
    customerRating?: number | null;
    customerRatingComment?: string | null;
    customerRatingReason?: string | null;
  } | null;
  createdAt: string;
};

export type FollowUpHistoryResponse = PaginatedResponse<FollowUpHistoryItem> & {
  counts: {
    completed: number;
    cancelled: number;
    converted: number;
    total: number;
  };
};

export type OperatorCallOutcome = 'order' | 'follow_up' | 'declined';

export type HandleOperatorCallResponse = {
  outcome: OperatorCallOutcome;
  customerId: string;
  order?: Order;
  followUp?: { id: string };
};

export type CustomerCallLogType =
  | 'order_created'
  | 'follow_up_scheduled'
  | 'declined'
  | 'follow_up_completed'
  | 'follow_up_cancelled'
  | 'follow_up_rescheduled'
  | 'follow_up_no_order'
  | 'follow_up_declined_after_call'
  | 'follow_up_unreachable'
  | 'quality_satisfied'
  | 'quality_neutral'
  | 'quality_complaint'
  | 'quality_unreachable';

export type FollowUpCallResult = 'call_later' | 'declined' | 'unreachable';

export const FOLLOW_UP_CALL_RESULTS = [
  'call_later',
  'declined',
  'unreachable',
] as const satisfies readonly FollowUpCallResult[];

/** Rejalashtirilgan qo'ng'iroqni yakunlash — buyurtma formasiga o'tish ham shu ro'yxatda. */
export type FollowUpCompleteResult = FollowUpCallResult | 'order';

export const FOLLOW_UP_COMPLETE_RESULTS = [
  'order',
  'call_later',
  'declined',
  'unreachable',
] as const satisfies readonly FollowUpCompleteResult[];

export type CompleteFollowUpInput = {
  result: FollowUpCompleteResult;
  followUpScheduledAt?: string;
  followUpReasonCategory?: string;
  followUpNotes?: string;
  declinedReasonCategory?: string;
  declinedNote?: string;
  retryScheduledAt?: string;
  outcomeNote?: string;
};

export type CustomerCallLog = {
  id: string;
  type: CustomerCallLogType;
  phoneNumber: string;
  notes: string | null;
  reasonCategory: string | null;
  scheduledAt: string | null;
  createdAt: string;
  operator: { id: string; fullName: string } | null;
  order: { id: string; orderNumber: number } | null;
  followUp: {
    id: string;
    status: string;
    scheduledAt: string;
  } | null;
};

export type CustomerCallLogsResponse = PaginatedResponse<CustomerCallLog>;

export type CompanyCallLog = CustomerCallLog & {
  customer?: {
    id: string;
    fullName: string;
    phoneNumber: string;
  };
};

export type CallLogTypeCounts = {
  total: number;
  order_created: number;
  follow_up_scheduled: number;
  declined: number;
  follow_up_completed: number;
  follow_up_cancelled: number;
  follow_up_rescheduled: number;
  follow_up_no_order: number;
  follow_up_declined_after_call: number;
  follow_up_unreachable: number;
  quality_satisfied: number;
  quality_neutral: number;
  quality_complaint: number;
  quality_unreachable: number;
};

export type CompanyCallLogsResponse = PaginatedResponse<CompanyCallLog> & {
  counts: CallLogTypeCounts;
};

export type PhoneCheckCustomer = {
  id: string;
  fullName: string;
  phoneNumber: string;
  phoneNumber2: string | null;
  address: string | null;
  segment: CustomerSegment | null;
  source: string;
  sourceNote: string | null;
};
