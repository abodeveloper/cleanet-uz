import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/api';
import { appToast } from '@/lib/app-toast';

/**
 * Aksiyalar (promokod, kanal bonusi). Qoida backendda —
 * `docs/agents/orders/promotions.md`; bu yerda faqat ko'rsatish.
 */
export type PromotionKind = 'code' | 'channel' | 'referral';
export type PromotionRewardType = 'percent' | 'amount';
export type PromotionChannel = 'bot' | 'app';
export type PromotionStatus = 'active' | 'paused' | 'scheduled' | 'ended' | 'limit_reached';

export type PromotionRejection =
  | 'not_found'
  | 'inactive'
  | 'not_started'
  | 'expired'
  | 'limit_reached'
  | 'customer_limit'
  | 'not_new_customer'
  /** Shaxsiy promokod boshqa mijozniki. */
  | 'other_customer'
  | 'order_closed'
  | 'already_applied';

export type Promotion = {
  id: string;
  name: string;
  kind: PromotionKind;
  code: string | null;
  rewardType: PromotionRewardType;
  rewardValue: string;
  maxDiscount: string | null;
  minOrderAmount: string | null;
  startsAt: string | null;
  endsAt: string | null;
  totalLimit: number | null;
  perCustomerLimit: number | null;
  newCustomersOnly: boolean;
  channels: PromotionChannel[] | null;
  /** «Do'st tavsiyasi»: taklif qilganga summa va necha kun amal qilishi. */
  referrerRewardAmount: string | null;
  referrerValidDays: number | null;
  isActive: boolean;
  createdAt: string;
  status: PromotionStatus;
  stats: {
    orders: number;
    completed: number;
    discountGiven: number;
    /** Limitni band qilgani (server `PromotionsService.usage` qoidasi). */
    used?: number;
    /** Bog'langan buyurtmalar (qo'llanmagani ham) — qoida shundan keyin qulf. */
    attached?: number;
    /** Oxirgi qo'llangan buyurtma ochilgan vaqt; hech qachon — `null`. */
    lastUsedAt?: string | null;
  };
};

export type PromotionInput = {
  name: string;
  kind?: PromotionKind;
  code?: string;
  rewardType: PromotionRewardType;
  rewardValue: number;
  maxDiscount: number | null;
  minOrderAmount: number | null;
  startsAt: string | null;
  endsAt: string | null;
  totalLimit: number | null;
  perCustomerLimit: number | null;
  newCustomersOnly: boolean;
  channels?: PromotionChannel[];
  referrerRewardAmount?: number | null;
  referrerValidDays?: number;
  isActive?: boolean;
};

/** Buyurtma sahifasidagi aksiya (`findOne` → `promotion` va `otherPromotions`). */
export type OrderPromotionView = {
  /** Xodim sovg'asida `null` — `gift` to'la. */
  promotionId: string | null;
  name: string;
  code: string | null;
  kind: PromotionKind | 'gift';
  rewardType: PromotionRewardType;
  rewardValue: string;
  maxDiscount: string | null;
  minOrderAmount: string | null;
  source: 'operator' | 'bot' | 'app';
  appliedByName: string | null;
  appliedAmount: number;
  potentialAmount: number;
  /** `other_bigger` — buyurtmadagi boshqa aksiya kattaroq (qo'shilmaydi). */
  notAppliedReason: 'manual_bigger' | 'other_bigger' | 'min_not_met' | 'not_measured' | null;
  /** «Do'st tavsiyasi»: kim taklif qilgan (`friend`) yoki kim uchun mukofot (`referrer`). */
  referral?: { role: 'friend' | 'referrer'; personName: string | null } | null;
  /** Xodim bergan sovg'a (norozi mijozga uzr): kim, nima uchun, qaysi buyurtma uchun. */
  gift?: { id: string; reason: string; givenByName: string | null; forOrderNumber: number | null } | null;
};

/** Buyurtmadan olib tashlash uchun: aksiya yoki sovg'a. */
export type OrderPromoTarget = { promotionId?: string; giftId?: string };

export function orderPromoTarget(p: Pick<OrderPromotionView, 'promotionId' | 'gift'>): OrderPromoTarget {
  return p.gift ? { giftId: p.gift.id } : { promotionId: p.promotionId ?? undefined };
}

export function orderPromoKey(p: Pick<OrderPromotionView, 'promotionId' | 'gift'>): string {
  return p.gift ? `gift:${p.gift.id}` : (p.promotionId ?? '');
}

/** «Aksiyalar nima berdi?» davri (server `PROMOTION_REPORT_PERIODS`). */
export const PROMOTION_REPORT_PERIODS = ['thisMonth', 'lastMonth', 'last90', 'all'] as const;
export type PromotionReportPeriod = (typeof PROMOTION_REPORT_PERIODS)[number];

export type PromotionReportNumbers = {
  orders: number;
  newCustomers: number;
  discount: number;
  /** Shundan yopilgan buyurtmalardagisi — tushum bilan solishtirish uchun. */
  discountCompleted: number;
  /** Faqat rahbar va menejerga — boshqa rolda server `null` yuboradi. */
  revenue: number | null;
};

export type PromotionReportRow = PromotionReportNumbers & {
  promotionId: string;
  sources: { operator: number; bot: number; app: number; sms: number };
  /** Boshqa chegirma kattaroq chiqqan buyurtmalar. */
  lost: number;
  /** Eng kam summaga yetmagan buyurtmalar. */
  belowMin: number;
  /** «Do'st tavsiyasi»: taklif qilganlar mukofotini ishlatgan (`orders` ga kirmaydi). */
  rewards: number;
};

export type PromotionReport = {
  period: PromotionReportPeriod;
  from: string;
  to: string;
  totals: PromotionReportNumbers;
  rows: PromotionReportRow[];
};

/** Aksiya qo'llangan buyurtma (`GET /promotions/:id/orders`). */
export type PromotionOrderRow = {
  orderId: string;
  orderNumber: number;
  status: string;
  fulfillmentMode: string | null;
  createdAt: string;
  source: 'operator' | 'bot' | 'app';
  /** Mijoz aksiya SMS'ini olgandan keyin kelgan. */
  viaSms: boolean;
  /** O'lchanmagan buyurtmada 0. */
  discount: number;
  customerId: string;
  /** Ismi noma'lum mijozda `null`. */
  customerName: string | null;
  newCustomer: boolean;
  /** Taklif qilganning mukofoti — aksiya olib kelgan buyurtma emas. */
  referrerReward: boolean;
};

export type PromotionOrders = { total: number; orders: PromotionOrderRow[] };

/**
 * Serverning rad etish javobidan sabab kodi (`code: 'promo_rejected'`). Javob
 * `body` da: `axios-instance` xatoni o'z `Error`iga almashtiradi, `response` u
 * yerda yo'q — shuning uchun sabab hech qachon ko'rinmasdi (2026-12-25).
 */
export function promoRejectionOf(error: unknown): PromotionRejection | null {
  const data = (error as { body?: { code?: string; reason?: string } } | null)?.body;
  return data?.code === 'promo_rejected' ? ((data.reason as PromotionRejection) ?? null) : null;
}

/** Buyurtma ochilishidan oldingi javob — `POST /follow-ups/check-promo`. */
export type OrderPromoCheck =
  | {
      ok: true;
      offer: Pick<Promotion, 'rewardType' | 'rewardValue' | 'maxDiscount' | 'minOrderAmount'> & {
        code: string;
        /** Shaxsiy promokodda yo'q. */
        name: string | null;
      };
    }
  | { ok: false; reason: PromotionRejection };

export const orderPromoCheck = (code: string, customerId: string) => ({
  queryKey: ['order-promo-check', code, customerId] as const,
  queryFn: () =>
    api
      .post<OrderPromoCheck>('/follow-ups/check-promo', { code, customerId: customerId || undefined })
      .then((r) => r.data),
});

/** Qo'shilgan kodning holati: mijoz almashsa yangisiga qayta so'raladi. */
export const useOrderPromoCheck = (code: string, customerId: string) =>
  useQuery({ ...orderPromoCheck(code, customerId), enabled: !!code, staleTime: 60_000 });

const keys = {
  all: ['promotions'] as const,
  report: (period: PromotionReportPeriod) => ['promotions', 'report', period] as const,
  one: (id: string) => ['promotions', id] as const,
  orders: (id: string) => ['promotions', id, 'orders'] as const,
};

export const promotionsApi = {
  list: () => api.get<Promotion[]>('/promotions').then((r) => r.data),
  report: (period: PromotionReportPeriod) =>
    api.get<PromotionReport>('/promotions/report', { params: { period } }).then((r) => r.data),
  get: (id: string) => api.get<Promotion>(`/promotions/${id}`).then((r) => r.data),
  orders: (id: string) => api.get<PromotionOrders>(`/promotions/${id}/orders`).then((r) => r.data),
  create: (input: PromotionInput) => api.post<Promotion>('/promotions', input).then((r) => r.data),
  update: (id: string, input: Partial<PromotionInput>) =>
    api.patch<Promotion>(`/promotions/${id}`, input).then((r) => r.data),
  applyToOrder: (orderId: string, code: string) =>
    api.post(`/orders/${orderId}/promo`, { code }).then((r) => r.data),
  /** Nishon yo'q — barchasi (kod, bonus, sovg'a) olib tashlanadi. */
  removeFromOrder: (orderId: string, target?: OrderPromoTarget) =>
    api.delete(`/orders/${orderId}/promo`, { params: target }).then((r) => r.data),
};

export function usePromotions() {
  return useQuery({ queryKey: keys.all, queryFn: promotionsApi.list });
}

export function usePromotionReport(period: PromotionReportPeriod) {
  return useQuery({ queryKey: keys.report(period), queryFn: () => promotionsApi.report(period) });
}

export function usePromotion(id: string | undefined) {
  return useQuery({
    queryKey: keys.one(id ?? ''),
    queryFn: () => promotionsApi.get(id!),
    enabled: !!id,
  });
}

export function usePromotionOrders(id: string | undefined) {
  return useQuery({
    queryKey: keys.orders(id ?? ''),
    queryFn: () => promotionsApi.orders(id!),
    enabled: !!id,
  });
}

export function useSavePromotion() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id?: string; input: PromotionInput }) =>
      id ? promotionsApi.update(id, input) : promotionsApi.create(input),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: keys.all });
      appToast.success('promotions.saved');
    },
    onError: appToast.fromError,
  });
}

export function useTogglePromotion() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, isActive }: { id: string; isActive: boolean }) =>
      promotionsApi.update(id, { isActive }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: keys.all }),
    onError: appToast.fromError,
  });
}

/**
 * Ekran so'z bilan aytadigan qism: «20% chegirma, ko'pi bilan 100 000 so'm».
 * `t` va pul formati tashqaridan — bu fayl UI import qilmaydi (mobil ham
 * shu modulni ishlatadi).
 */
export function promotionRewardText(
  p: Pick<Promotion, 'rewardType' | 'rewardValue' | 'maxDiscount'>,
  t: (key: string, params?: Record<string, string | number>) => string,
  money: (value: number) => string,
): string {
  const value = Number(p.rewardValue) || 0;
  if (p.rewardType === 'amount') return t('promotions.reward.amount', { amount: money(value) });
  const percent = t('promotions.reward.percent', { value: Number(value.toFixed(2)) });
  return p.maxDiscount
    ? t('promotions.reward.percentCapped', { percent, cap: money(Number(p.maxDiscount)) })
    : percent;
}
