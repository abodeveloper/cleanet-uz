import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/api';
import { appToast } from '@/lib/app-toast';

/** Reklama kanali — backenddagi `MARKETING_CHANNELS` bilan bir xil. */
export const MARKETING_CHANNELS = [
  'instagram',
  'telegram',
  'facebook',
  'offline',
  'other',
] as const;
export type MarketingChannel = (typeof MARKETING_CHANNELS)[number];

export interface CampaignRow {
  id: string;
  name: string;
  channel: MarketingChannel;
  code: string;
  phoneNumber: string | null;
  archived: boolean;
  /** Bog'langan Meta reklama ID lari. */
  adIds: string[];
  /** `t.me/<bot>?start=c_<code>`; bot ulanmagan bo'lsa — null. */
  link: string | null;
  visits: number;
  requests: number;
  converted: number;
  revenue: number;
  spend: number;
  costPerOrder: number | null;
}

export interface CampaignsReport {
  from: string;
  to: string;
  botUsername: string | null;
  campaigns: CampaignRow[];
  /** `revenue` menejerga kelmaydi (`null`): bu korxona puli. */
  organic: { requests: number; converted: number; revenue: number | null };
}

export interface CampaignSpend {
  id: string;
  spentOn: string;
  amount: string;
  note: string | null;
}

export type DateRangeParams = { period?: string; dateFrom?: string; dateTo?: string };

const KEY = ['marketing'] as const;

const clean = (p: DateRangeParams) =>
  Object.fromEntries(Object.entries(p).filter(([, v]) => v));

export function useCampaigns(range: DateRangeParams) {
  return useQuery({
    queryKey: [...KEY, 'campaigns', range],
    queryFn: () =>
      api
        .get<CampaignsReport>('/marketing/campaigns', { params: clean(range) })
        .then((r) => r.data),
  });
}

export function useCampaignSpends(id: string | null) {
  return useQuery({
    queryKey: [...KEY, 'spends', id],
    queryFn: () =>
      api.get<CampaignSpend[]>(`/marketing/campaigns/${id}/spends`).then((r) => r.data),
    enabled: !!id,
  });
}

function useInvalidate() {
  const qc = useQueryClient();
  return () => qc.invalidateQueries({ queryKey: KEY });
}

/** Instagram reklamasidan kelgan, reklamaga bog'lanmagan Direct'lar (Meta ID). */
export type UnlinkedAd = { adId: string; requests: number; firstAt: string; lastAt: string };

export function useUnlinkedAds() {
  return useQuery({
    queryKey: [...KEY, 'unlinked-ads'],
    queryFn: () => api.get<UnlinkedAd[]>('/marketing/unlinked-ads').then((r) => r.data),
  });
}

/** Meta reklama ID sini reklamaga bog'lash (rahbar). */
export function useLinkAd() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: ({ campaignId, adId }: { campaignId: string; adId: string }) =>
      api.post(`/marketing/campaigns/${campaignId}/ads`, { adId }).then((r) => r.data),
    onSuccess: () => void invalidate(),
    onError: (e) => appToast.fromError(e),
  });
}

/** Xato bog'langan Meta reklama ID sini ajratish (rahbar). */
export function useUnlinkAd() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: ({ campaignId, adId }: { campaignId: string; adId: string }) =>
      api
        .delete(`/marketing/campaigns/${campaignId}/ads/${encodeURIComponent(adId)}`)
        .then((r) => r.data),
    onSuccess: () => void invalidate(),
    onError: (e) => appToast.fromError(e),
  });
}

export function useSaveCampaign() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: ({
      id,
      ...body
    }: {
      id?: string;
      name?: string;
      channel?: MarketingChannel;
      phoneNumber?: string | null;
      archived?: boolean;
    }) =>
      (id
        ? api.patch(`/marketing/campaigns/${id}`, body)
        : api.post('/marketing/campaigns', body)
      ).then((r) => r.data),
    onSuccess: () => void invalidate(),
    onError: (e) => appToast.fromError(e),
  });
}

export function useAddSpend() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: ({
      id,
      ...body
    }: {
      id: string;
      spentOn: string;
      amount: number;
      note?: string;
    }) => api.post(`/marketing/campaigns/${id}/spends`, body).then((r) => r.data),
    onSuccess: () => void invalidate(),
    onError: (e) => appToast.fromError(e),
  });
}

export function useRemoveSpend() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: ({ id, spendId }: { id: string; spendId: string }) =>
      api.delete(`/marketing/campaigns/${id}/spends/${spendId}`).then((r) => r.data),
    onSuccess: () => void invalidate(),
    onError: (e) => appToast.fromError(e),
  });
}

/** Hamma reklama yig'indisi — sahifa xulosasi uchun. */
export function campaignsTotals(rows: CampaignRow[]) {
  return rows.reduce(
    (acc, r) => ({
      visits: acc.visits + r.visits,
      requests: acc.requests + r.requests,
      converted: acc.converted + r.converted,
      revenue: acc.revenue + r.revenue,
      spend: acc.spend + r.spend,
    }),
    { visits: 0, requests: 0, converted: 0, revenue: 0, spend: 0 },
  );
}
