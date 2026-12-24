import { keepPreviousData, useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/api';
import { appToast } from '@/lib/app-toast';

export * from './gift-draft';

/**
 * Mijoz bonus dasturi. Qoida backendda — `docs/agents/orders/bonus.md`;
 * bu yerda faqat ko'rsatish. Mobil ham shu modulni ishlatadi — UI import
 * qilinmaydi.
 */
export type BonusKind = 'kabinet' | 'birthday' | 'manual' | 'cashback' | 'referral';

export type BonusProgram = {
  enabled: boolean;
  cashbackPercent: number;
  maxPayPercent: number;
  validMonths: number;
  kabinetGift: number;
  birthdayGift: number;
  /** Server qo'yadi — oxirgi yoqilgan payt. */
  enabledAt: string | null;
  /** Server qo'yadi — keshbek ishlay boshlagan payt. */
  cashbackSince: string | null;
};

/** Rahbar o'zgartiradigan qismi (qolganini server qo'yadi). */
export type BonusProgramInput = Omit<BonusProgram, 'enabledAt' | 'cashbackSince'>;

/** Server chegaralari (`BONUS_LIMITS`) — xato saqlashdan OLDIN maydon ostida. */
export const BONUS_LIMITS = {
  cashbackPercent: { min: 0, max: 20 },
  maxPayPercent: { min: 1, max: 100 },
  validMonths: { min: 1, max: 36 },
  kabinetGift: { min: 0, max: 1_000_000 },
  birthdayGift: { min: 0, max: 1_000_000 },
} as const;

export type BonusHistoryRow = {
  id: string;
  kind: BonusKind;
  amount: number;
  remaining: number;
  expiresAt: string;
  /** Muddati o'tib yonib ketgan qism. */
  burned: number;
  /** Buyurtma puli qaytarilgani uchun qaytib olingani. */
  reclaimed: number;
  reclaimedAt: string | null;
  note: string | null;
  createdAt: string;
};

export type GiftReason = 'unhappy' | 'late' | 'damaged' | 'loyal' | 'other';

/** Xodim bergan sovg'a — mijoz sahifasidagi «Sovg'alar». */
export type CustomerGiftRow = {
  id: string;
  kind: 'discount' | 'bonus';
  bonusLotId: string | null;
  reason: GiftReason;
  rewardType: 'percent' | 'amount';
  rewardValue: number;
  /** Shaxsiy promokod — mijoz o'zi yozadi; `null` — keyingi buyurtmaga o'zi tushadi. */
  code: string | null;
  /** `null` — muddatsiz. */
  expiresAt: string | null;
  createdAt: string;
  note: string | null;
  givenByName: string | null;
  forOrderNumber: number | null;
  /** `waiting` — keyingi buyurtmani kutmoqda; `in_order` — ochiq buyurtmada. */
  status: 'waiting' | 'in_order' | 'used' | 'expired' | 'revoked' | 'bonus';
  usedOrderNumber: number | null;
  /** Mijozga qaysi kanalda aytilgani; `null` — xabarsiz berilgan. */
  notified: { telegram: boolean; app: boolean } | null;
};

/** Aksiya yoki do'st mukofoti amalda qo'llangan buyurtma. */
export type CustomerPromoUse = {
  orderNumber: number;
  kind: string;
  name: string;
  code: string | null;
  referralRole: 'friend' | 'referrer' | null;
  amount: number;
  at: string;
};

export type GiveGiftInput = {
  kind: 'discount' | 'bonus';
  reason: GiftReason;
  rewardType?: 'percent' | 'amount';
  value: number;
  validMonths?: number;
  noExpiry?: boolean;
  /** Shaxsiy promokod (`giftCode`). */
  code?: string;
  orderId?: string;
  note?: string;
  notify: boolean;
};

export type CustomerBonus = {
  /** Dastur yoqilganmi (xodim sozlamani o'qiy olmaydi — shu yerdan biladi). */
  enabled: boolean;
  available: number;
  nextExpiry: { amount: number; at: string } | null;
  history: BonusHistoryRow[];
  spent: { orderNumber: number; amount: number; at: string }[];
  /** Sovg'a chegirmasining eng katta foizi (bonus dasturidagi chegara). */
  maxGiftPercent: number;
  /** Telegram botga ulangan — xabar botga ham boradi. */
  hasTelegram: boolean;
  /** Hozir berilgan bonus qachon yonadi. */
  bonusUntil: string;
  /** Yangi bonus DARHOL tushadigan ochiq buyurtmalar va qancha sig'ishi. */
  openOrders: { orderNumber: number; amount: number }[];
  gifts: CustomerGiftRow[];
  promos: CustomerPromoUse[];
};

/**
 * Kabinetdagi «Bonus» QR'i (backend `customer-qr.ts`). Skaner bizning QR
 * ekanini shu boshlanishdan biladi — begona QR serverga yuborilmaydi.
 */
export const CUSTOMER_QR_PREFIX = 'CLN-C1:';
export function isCustomerQr(raw: string): boolean {
  return raw.trim().startsWith(CUSTOMER_QR_PREFIX);
}

/** Xodim QR'ni skanerladi: kim, bonusi, kutayotgan sovg'asi, ochiq buyurtmalari. */
export type CustomerQrScan = {
  customer: { id: string; fullName: string; phoneNumber: string };
  /** `null` — bonus dasturi o'chiq. */
  bonus: { available: number; nextExpiry: { amount: number; at: string } | null } | null;
  gifts: CustomerGiftRow[];
  orders: {
    id: string;
    orderNumber: number;
    status: string;
    totalAmount: number;
    paidAmount: number;
    bonusAmount: number;
  }[];
};

/** «Bonus» sahifasi tepasi (server `BonusService.summary`). */
export type BonusSummary = {
  outstanding: number;
  customers: number;
  grantedThisMonth: number;
  grantedByKind: Partial<Record<BonusKind, number>>;
  /** Shu oy yakunlangan va hali ochiq buyurtmalarda. */
  spentThisMonth: { amount: number; orders: number };
  burnedThisMonth: number;
  /** `BONUS_EXPIRING_DAYS` kun ichida yonadigani. */
  expiringSoon: { amount: number; customers: number };
};

/** Server bilan bir xil: «30 kunda muddati tugaydi». */
export const BONUS_EXPIRING_DAYS = 30;

/** Kimda qancha bonus bor (`GET /bonus/customers`). */
export type BonusCustomerRow = {
  customerId: string;
  name: string | null;
  phone: string;
  balance: number;
  lastKind: BonusKind;
  lastAt: string;
  nextExpiry: { amount: number; at: string };
};

/** Xodim bergan sovg'a — hamma mijozlar bo'yicha (`GET /bonus/gifts`). */
export type GivenGiftRow = Pick<
  CustomerGiftRow,
  'id' | 'kind' | 'code' | 'rewardType' | 'rewardValue' | 'reason' | 'note' | 'givenByName' | 'createdAt' | 'status' | 'usedOrderNumber'
> & { customerId: string; customerName: string | null; givenByRole: string | null };

type Page<T> = { data: T[]; meta: { total: number; page: number; hasNextPage: boolean } };

/** «Keyingi buyurtmaga 20% chegirma» / «DILNOZA20 promokodi, 20% chegirma» / «Bonus 50 000 so'm»; pul formati tashqaridan (UI import yo'q). */
export function giftTitle(
  g: Pick<CustomerGiftRow, 'kind' | 'code' | 'rewardType' | 'rewardValue'>,
  t: (key: string, params?: Record<string, string | number>) => string,
  money: (value: number) => string,
): string {
  if (g.kind === 'bonus') return t('bonus.gift.bonusRow', { value: money(g.rewardValue) });
  if (g.code) {
    return t(`bonus.gift.${g.rewardType === 'percent' ? 'codePercent' : 'codeAmount'}`, {
      code: g.code,
      value: g.rewardType === 'percent' ? g.rewardValue : money(g.rewardValue),
    });
  }
  return g.rewardType === 'percent'
    ? t('bonus.gift.discountPercent', { value: g.rewardValue })
    : t('bonus.gift.discountAmount', { value: money(g.rewardValue) });
}

/** «24 iyun 2027 gacha» yoki «muddatsiz». */
export function giftUntilText(
  expiresAt: string | null,
  t: (key: string, params?: Record<string, string | number>) => string,
  date: (iso: string) => string,
): string {
  return expiresAt ? t('bonus.gift.until', { date: date(expiresAt) }) : t('bonus.gift.noEnd');
}

export const bonusApi = {
  program: () => api.get<BonusProgram>('/bonus/program').then((r) => r.data),
  updateProgram: (p: BonusProgramInput) => api.put<BonusProgram>('/bonus/program', p).then((r) => r.data),
  summary: () => api.get<BonusSummary>('/bonus/summary').then((r) => r.data),
  customers: (search: string, page: number) =>
    api
      .get<Page<BonusCustomerRow>>('/bonus/customers', { params: { page, ...(search ? { search } : {}) } })
      .then((r) => r.data),
  gifts: (page: number) => api.get<Page<GivenGiftRow>>('/bonus/gifts', { params: { page } }).then((r) => r.data),
  customer: (id: string) => api.get<CustomerBonus>(`/bonus/customers/${id}`).then((r) => r.data),
  giftCode: (id: string, rewardType: 'percent' | 'amount', value: number) =>
    api
      .get<{ code: string }>(`/bonus/customers/${id}/gift-code`, { params: { rewardType, value } })
      .then((r) => r.data.code),
  give: (id: string, input: GiveGiftInput) =>
    api.post<CustomerBonus>(`/bonus/customers/${id}/gifts`, input).then((r) => r.data),
  scan: (code: string) => api.get<CustomerQrScan>('/bonus/scan', { params: { code } }).then((r) => r.data),
  revoke: (giftId: string) => api.post<CustomerBonus>(`/bonus/gifts/${giftId}/revoke`).then((r) => r.data),
};

const keys = {
  all: ['bonus'] as const,
  program: ['bonus', 'program'] as const,
  summary: ['bonus', 'summary'] as const,
  customers: (search: string) => ['bonus', 'customers', search] as const,
  gifts: ['bonus', 'gifts'] as const,
  customer: (id: string) => ['bonus', 'customer', id] as const,
};

export function useBonusProgram(enabled = true) {
  return useQuery({ queryKey: keys.program, queryFn: bonusApi.program, enabled });
}

export function useBonusSummary(enabled = true) {
  return useQuery({ queryKey: keys.summary, queryFn: bonusApi.summary, enabled });
}

const nextPage = <T,>(last: Page<T>) => (last.meta.hasNextPage ? last.meta.page + 1 : undefined);

export function useBonusCustomers(search: string) {
  return useInfiniteQuery({
    queryKey: keys.customers(search),
    queryFn: ({ pageParam }) => bonusApi.customers(search, pageParam),
    initialPageParam: 1,
    getNextPageParam: nextPage,
    placeholderData: keepPreviousData,
  });
}

export function useGivenGifts() {
  return useInfiniteQuery({
    queryKey: keys.gifts,
    queryFn: ({ pageParam }) => bonusApi.gifts(pageParam),
    initialPageParam: 1,
    getNextPageParam: nextPage,
  });
}

export function useUpdateBonusProgram() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: bonusApi.updateProgram,
    onSuccess: (p) => {
      qc.setQueryData(keys.program, p);
      void qc.invalidateQueries({ queryKey: keys.all });
      // Sarlavhadagi «Mijoz QR'i» tugmasi dastur yoqilganiga qaraydi.
      void qc.invalidateQueries({ queryKey: ['company-branding'] });
    },
    onError: appToast.fromError,
  });
}

export function useCustomerBonus(customerId: string | undefined) {
  return useQuery({
    queryKey: keys.customer(customerId ?? ''),
    queryFn: () => bonusApi.customer(customerId!),
    enabled: !!customerId,
  });
}

/** Bo'sh shaxsiy promokod — berishdan oldin ko'rinadi va AYNAN o'zi yuboriladi. */
export function useGiftCode(customerId: string, rewardType: 'percent' | 'amount', value: number, enabled: boolean) {
  return useQuery({
    queryKey: ['bonus', 'gift-code', customerId, rewardType, value] as const,
    queryFn: () => bonusApi.giftCode(customerId, rewardType, value),
    enabled,
  });
}

export function useGiveGift(customerId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: GiveGiftInput) => bonusApi.give(customerId, input),
    onSuccess: (view) => {
      qc.setQueryData(keys.customer(customerId), view);
      void qc.invalidateQueries({ queryKey: keys.all });
    },
    onError: (err) => {
      appToast.fromError(err);
      // Kod oraliqda band bo'lgan bo'lishi mumkin — oyna yangisini ko'rsatsin.
      void qc.invalidateQueries({ queryKey: ['bonus', 'gift-code', customerId] });
    },
  });
}

export function useRevokeGift(customerId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: bonusApi.revoke,
    onSuccess: (view) => {
      qc.setQueryData(keys.customer(customerId), view);
      void qc.invalidateQueries({ queryKey: keys.gifts });
    },
    onError: appToast.fromError,
  });
}

/** Xato skaner oynasida ko'rsatiladi — toast shart emas. */
export function useScanCustomerQr() {
  return useMutation({ mutationFn: bonusApi.scan });
}
