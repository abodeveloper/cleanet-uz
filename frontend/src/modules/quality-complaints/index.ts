import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/api';
import { appToast } from '@/lib/app-toast';
import { itemNameFromService } from '@/modules/item-labels/item-name';

/** Past baho / shikoyat sabablari — backend `RATING_REASONS` bilan bir xil (guard). */
export const RATING_REASONS = ['late', 'stain', 'damaged', 'service', 'price', 'other'] as const;
export type RatingReason = (typeof RATING_REASONS)[number];

/** Shikoyat yechimlari — backend `COMPLAINT_RESOLUTIONS` bilan bir xil. */
export const COMPLAINT_RESOLUTIONS = ['rewash', 'discount', 'apology', 'unfounded'] as const;
export type ComplaintResolution = (typeof COMPLAINT_RESOLUTIONS)[number];

export interface ComplaintLogEntry {
  at: string;
  kind: 'bot' | 'call' | 'handover' | 'manual' | 'items' | 'assigned' | 'resolved' | 'reopened' | 'note';
  byId: string | null;
  byName: string | null;
  text?: string | null;
  rating?: number | null;
}

export interface QualityComplaint {
  id: string;
  status: 'open' | 'resolved';
  createdAt: string;
  reason: RatingReason | null;
  botRating: number | null;
  botComment: string | null;
  fromBot: boolean;
  fromCall: boolean;
  fromStaff: boolean;
  /** Muammoli buyumlar; bo'sh — butun buyurtma. */
  itemIds: string[];
  /** Topshirishda «Hammasi joyida» deyilgan, keyin shikoyat chiqdi. */
  handoverSaidOk: boolean;
  log: ComplaintLogEntry[];
  owner: { id: string; fullName: string } | null;
  resolution: ComplaintResolution | null;
  resolutionNote: string | null;
  resolvedAt: string | null;
  order: { id: string; orderNumber: number | null };
  customer: { id: string; fullName: string; phoneNumber: string | null } | null;
  staff?: ComplaintStaff;
}

export interface ComplaintStaff {
  items: {
    id: string;
    shortId: string;
    name: string | null;
    problem: boolean;
    /** `share` — rol ichidagi ulush, foizda. */
    workers: { role: string; id: string; name: string; share: number }[];
  }[];
  drivers: { role: 'driver' | 'delivery_driver'; id: string; name: string }[];
}

export type StaffGroup = 'wash' | 'pack' | 'driver';

export interface ComplaintStaffRow {
  id: string;
  name: string;
  group: StaffGroup;
  worked: number;
  complaints: number;
  rate: number | null;
  topReason: string | null;
  topReasonCount: number;
  hidden: number;
}

export interface ComplaintStats {
  total: number;
  open: number;
  resolved: number;
  medianResolveHours: number | null;
  reasons: { reason: string; count: number }[];
  resolutions: { resolution: string; count: number }[];
  staff: ComplaintStaffRow[];
  staffTeam: Record<StaffGroup, number | null>;
  satisfaction: {
    rated: number;
    satisfied: number;
    neutral: number;
    dissatisfied: number;
    unreachable: number;
    rate: number | null;
    average: number | null;
    byScore: { score: number; count: number }[];
  };
}

const KEY = ['quality-complaints'] as const;

export function useQualityComplaints(status: 'open' | 'resolved' | 'all') {
  return useQuery({
    queryKey: [...KEY, 'list', status],
    queryFn: () =>
      api
        .get<QualityComplaint[]>('/quality-complaints', { params: { status } })
        .then((r) => r.data),
    placeholderData: (prev) => prev,
    refetchInterval: 60_000,
  });
}

export function useQualityComplaintCounts(enabled = true) {
  return useQuery({
    enabled,
    queryKey: [...KEY, 'counts'],
    queryFn: () =>
      api
        .get<{ open: number; unowned: number }>('/quality-complaints/counts')
        .then((r) => r.data),
    refetchInterval: 60_000,
  });
}

export function useQualityComplaint(id: string | null) {
  return useQuery({
    queryKey: [...KEY, 'one', id],
    queryFn: () => api.get<QualityComplaint>(`/quality-complaints/${id}`).then((r) => r.data),
    enabled: !!id,
  });
}

/** Bildirishnoma havolasi buyurtma bo'yicha keladi (`?order=`). */
export function useComplaintByOrder(orderId: string | null) {
  return useQuery({
    queryKey: [...KEY, 'by-order', orderId],
    queryFn: () =>
      api
        .get<{ id: string | null }>(`/quality-complaints/by-order/${orderId}`)
        .then((r) => r.data),
    enabled: !!orderId,
  });
}

export function useComplaintStats(range: { period?: string; dateFrom?: string; dateTo?: string }) {
  const params: Record<string, string> = {};
  if (range.period) params.period = range.period;
  if (range.period === 'custom') {
    if (range.dateFrom) params.dateFrom = range.dateFrom;
    if (range.dateTo) params.dateTo = range.dateTo;
  }
  return useQuery({
    queryKey: [...KEY, 'stats', params],
    queryFn: () =>
      api
        .get<ComplaintStats>('/quality-complaints/stats', { params })
        .then((r) => r.data),
    placeholderData: (prev) => prev,
  });
}

function useComplaintMutation<V>(fn: (v: V) => Promise<unknown>, toastKey: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: KEY });
      appToast.success(toastKey);
    },
    onError: appToast.fromError,
  });
}

export function useAssignComplaint() {
  return useComplaintMutation(
    (v: { id: string; ownerId?: string }) =>
      api.post(`/quality-complaints/${v.id}/assign`, v.ownerId ? { ownerId: v.ownerId } : {}),
    'qualityComplaints.toast.assigned',
  );
}

export function useResolveComplaint() {
  return useComplaintMutation(
    (v: { id: string; resolution: ComplaintResolution; note?: string; reason?: string }) =>
      api.post(`/quality-complaints/${v.id}/resolve`, {
        resolution: v.resolution,
        ...(v.note ? { note: v.note } : {}),
        ...(v.reason ? { reason: v.reason } : {}),
      }),
    'qualityComplaints.toast.resolved',
  );
}

export function useReopenComplaint() {
  return useComplaintMutation(
    (v: { id: string; note: string }) =>
      api.post(`/quality-complaints/${v.id}/reopen`, { note: v.note }),
    'qualityComplaints.toast.reopened',
  );
}

/** Shikoyat tanlovi uchun buyumlar: faqat tirik, nomi xizmatdan («Gilam yuvish» → «Gilam»). */
export function complaintPickItems(
  items:
    | {
        id: string;
        shortId: string;
        itemStatus: string;
        serviceName?: string | null;
        service?: { name?: string | null } | null;
      }[]
    | undefined,
) {
  return (items ?? [])
    .filter((i) => i.itemStatus !== 'lost' && i.itemStatus !== 'cancelled')
    .sort((a, b) => a.shortId.localeCompare(b.shortId, undefined, { numeric: true }))
    .map((i) => ({
      id: i.id,
      shortId: i.shortId,
      name: itemNameFromService(i.serviceName ?? i.service?.name ?? null),
    }));
}

export function useOpenStaffComplaint() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: {
      orderId: string;
      kind: 'handover' | 'manual';
      reason?: string;
      note?: string;
      itemIds: string[];
    }) => api.post('/quality-complaints/staff', v).then((r) => r.data),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: KEY });
      appToast.success('qualityComplaints.toast.opened');
    },
    onError: appToast.fromError,
  });
}

