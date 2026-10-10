import type { RewashPenaltyMode, WorkRole } from './types';

/** Qayta yuvish jarimasi faqat sex (yuvuvchi/qadoqlovchi) uchun. */
export function isRewashRole(role: string | null | undefined): boolean {
  return role === 'washer' || role === 'packager';
}

export function rewashApplicableForRole(
  role: WorkRole | string | null | undefined,
  flag?: boolean | null,
): boolean {
  if (typeof flag === 'boolean') return flag;
  return isRewashRole(role);
}

// ─── «Qayta yuvish» sahifasi (`/rewash`) ───────────────────────────
// Backend `rewash-overview.ts` bilan bir xil shakl. Sahifa oynasi — KALENDAR
// OYI (hisobot). Limit esa oyga emas, ISHGA bog'liq: xodimning oxirgi N ta
// ishida K tagacha qaytish bepul (`windowSize`, `freeQuota`).

export type RewashMode = RewashPenaltyMode;

export interface RewashRule {
  /** Versiya id va kuchga kirgan payt (`/payroll/rewash/rule`). */
  versionId?: string | null;
  effectiveFrom?: string;
  enabled: boolean;
  mode: RewashMode;
  amount: number;
  freeQuota: number;
  /** «Limit + jarima» oynasi — xodimning oxirgi N ta ishi. */
  windowSize: number;
  internalWasherPercent: number;
  clientWasherPercent: number;
}

/** Xodim oynasining HOZIRGI holati: oxirgi `window` ta ishida `used` ta qaytish. */
export type RewashLimit = {
  kind: 'window';
  quota: number;
  window: number;
  used: number;
  remaining: number;
};

/** Nega jarima yozildi / yozilmadi (backend `rewashChargeStatus`). */
export type RewashChargeStatus = 'charged' | 'free' | 'no_share' | 'cancelled' | 'off' | 'none';

export interface RewashCharge {
  workerId: string;
  name: string;
  role: string;
  penalty: number;
  payBack: number;
  status: RewashChargeStatus;
}

export interface RewashWorkerRow {
  workerId: string;
  name: string;
  role: string;
  returns: number;
  /** Shu oyda ishlagan gilamlari; ma'lumot yo'q — null. */
  handled: number | null;
  /** Qaytish ulushi, %. */
  rate: number | null;
  penalty: number;
  payBack: number;
  total: number;
  limit: RewashLimit | null;
}

export interface RewashEvent {
  orderItemId: string;
  orderId: string;
  orderNumber: number | null;
  shortId: string | null;
  serviceName: string | null;
  /** Buyumning HOZIRGI holati — qayta yuvish bajarildimi. */
  itemStatus: string | null;
  returnedAt: string;
  source: 'client' | 'shop';
  returnedByRole: string | null;
  returnedByName: string | null;
  reason: string | null;
  category: string | null;
  charges: RewashCharge[];
}

export interface RewashOverview {
  month: string;
  rule: RewashRule;
  totals: {
    returns: number;
    client: number;
    shop: number;
    handled: number;
    rate: number | null;
    penalty: number;
    payBack: number;
    total: number;
  };
  reasons: { category: string; count: number }[];
  workers: RewashWorkerRow[];
  events: RewashEvent[];
  /** Qoida shu oy ICHIDA kuchga kirgan bo'lsa — o'sha payt (ISO). */
  ruleFrom?: string | null;
  /** Kelajakdagi (keyingi oydan) o'zgarish — faqat joriy oyda. */
  pending?: RewashRule | null;
}

/** Limit ustuni faqat «Limit + jarima» da bor (eski «Bir martalik» ham shunga o'qiladi). */
export function rewashHasLimit(mode: RewashMode): boolean {
  return mode === 'free_quota' || mode === 'flat_if_any';
}

/** Xodim tanlangan bo'lsa — faqat u ushlanma olgan qaytarishlar. */
export function rewashEventsOf(events: RewashEvent[], workerId: string | null): RewashEvent[] {
  return workerId ? events.filter((e) => e.charges.some((c) => c.workerId === workerId)) : events;
}


/**
 * Ushlanma qatorining izohi — web va mobil BIR XIL o'qisin. Jarima
 * yozilmagan qatorda SABAB aytiladi (limit ichida / ulushi 0% / bekor
 * qilingan / o'chiq); aks holda «—» rahbarni taxmin qilishga majbur qilardi.
 */
export function rewashChargeNoteKey(status: RewashChargeStatus): string | null {
  switch (status) {
    case 'free':
      return 'rewashPage.charge.free';
    case 'no_share':
      return 'rewashPage.charge.noShare';
    case 'cancelled':
      return 'rewashPage.charge.cancelled';
    case 'off':
      return 'rewashPage.charge.off';
    default:
      return null;
  }
}

/** Limit holati — badge matni va ohangi (web/mobil). */
export function rewashLimitView(
  limit: RewashLimit | null,
): { key: string; params: Record<string, number>; tone: 'muted' | 'warning' | 'danger' } | null {
  // Eski javob (oylik limit davri) — boshqa shakl; ko'rsatilmaydi.
  if (!limit || limit.kind !== 'window') return null;
  const window = limit.window;
  if (limit.used > limit.quota) {
    return {
      key: 'rewashPage.limit.over',
      params: { count: limit.used - limit.quota, window },
      tone: 'danger',
    };
  }
  if (limit.used === limit.quota) {
    return { key: 'rewashPage.limit.used', params: { quota: limit.quota, window }, tone: 'warning' };
  }
  return {
    key: 'rewashPage.limit.free',
    params: { used: limit.used, quota: limit.quota, window },
    tone: 'muted',
  };
}

// ─── Qoida versiyalari (`/payroll/rewash/rule`) ────────────────────

export interface RewashRuleHistoryRow extends RewashRule {
  createdAt: string;
  createdByName: string | null;
  cancelledAt: string | null;
}

export interface RewashRuleState {
  current: RewashRule;
  pending: RewashRule | null;
  /** Joriy qoida bo'yicha qaytish bo'lganmi — bo'lmasa o'zgarish darhol kuchga kiradi. */
  locked: boolean;
  history: RewashRuleHistoryRow[];
}

export type RewashRuleInput = Pick<
  RewashRule,
  | 'enabled'
  | 'mode'
  | 'amount'
  | 'freeQuota'
  | 'windowSize'
  | 'internalWasherPercent'
  | 'clientWasherPercent'
>;

/** Oyna — backend `DEFAULT_REWASH_WINDOW` / `MAX_REWASH_WINDOW` bilan bir xil. */
export const DEFAULT_REWASH_WINDOW = 100;
export const MAX_REWASH_WINDOW = 1000;

/**
 * Limit sozlamasi to'g'rimi: oyna 1…1000, bepul son oynadan KICHIK
 * («100 ta ishda 100 tasi bepul» — jarima hech qachon tushmaydi). Server
 * ham shu qoidani tekshiradi.
 */
export function rewashLimitInvalid(input: Pick<RewashRuleInput, 'mode' | 'freeQuota' | 'windowSize'>): boolean {
  if (input.mode !== 'free_quota') return false;
  const window = Math.floor(input.windowSize);
  return window < 1 || window > MAX_REWASH_WINDOW || Math.floor(input.freeQuota) >= window;
}

const TASHKENT_OFFSET_MS = 5 * 3600 * 1000;

/** Keyingi biznes oyining boshi (Toshkent 1-kun 00:00) — backend `nextMonthStart` ko'zgusi. */
export function rewashNextMonthStart(now: Date): Date {
  const local = new Date(now.getTime() + TASHKENT_OFFSET_MS);
  return new Date(Date.UTC(local.getUTCFullYear(), local.getUTCMonth() + 1, 1) - TASHKENT_OFFSET_MS);
}

/** Xodim foydasiga o'zgarishmi — backend `isRewashChangeFavourable` ko'zgusi. */
export function isRewashChangeFavourable(current: RewashRuleInput, next: RewashRuleInput): boolean {
  if (!current.enabled || !next.enabled || current.mode !== next.mode) return false;
  if (Math.abs(current.internalWasherPercent - next.internalWasherPercent) >= 0.0005) return false;
  if (Math.abs(current.clientWasherPercent - next.clientWasherPercent) >= 0.0005) return false;
  if (next.amount > current.amount + 0.004) return false;
  if (next.mode !== 'per_return') {
    if (next.freeQuota < current.freeQuota) return false;
    // Katta oynada ko'proq qaytish to'planadi — og'irroq.
    if (next.windowSize > current.windowSize) return false;
  }
  return true;
}

export type RewashEffectiveReason = 'off' | 'enable' | 'fresh' | 'favourable' | 'scheduled';

/**
 * Qachondan kuchga kiradi — backend `rewashEffectiveFrom` bilan BIR XIL:
 * o'chirish, o'chiqdan yoqish, hali qaytish bo'lmagan qoida va xodim
 * foydasiga o'zgarish — darhol; aks holda keyingi oy boshidan. Oyna faqat
 * aytadi (sababi bilan), qaror serverda.
 */
export function rewashEffectiveNote(
  current: RewashRuleInput,
  next: RewashRuleInput,
  now: Date,
  locked = true,
): { immediate: boolean; from: Date; reason: RewashEffectiveReason } {
  if (!next.enabled) return { immediate: true, from: now, reason: 'off' };
  if (!current.enabled) return { immediate: true, from: now, reason: 'enable' };
  if (!locked) return { immediate: true, from: now, reason: 'fresh' };
  if (isRewashChangeFavourable(current, next)) return { immediate: true, from: now, reason: 'favourable' };
  return { immediate: false, from: rewashNextMonthStart(now), reason: 'scheduled' };
}

/** Qoidaning bir jumlali ma'nosi (i18n kaliti + parametrlar). */
export function rewashRuleSentence(
  rule: Pick<RewashRule, 'enabled' | 'mode' | 'freeQuota'> & { windowSize?: number | null },
): { key: string; params: Record<string, number> } {
  if (!rule.enabled) return { key: 'rewashPage.sentence.off', params: {} };
  // Eski «Bir martalik» ham limit kabi o'qiladi (backend `effectiveRewashMode`).
  if (rule.mode === 'free_quota' || rule.mode === 'flat_if_any') {
    // Oynasiz eski xabar (oylik limit davri) — oynani o'ylab topmaymiz.
    if (rule.freeQuota > 0 && rule.windowSize) {
      return {
        key: 'rewashPage.sentence.quota',
        params: { quota: rule.freeQuota, next: rule.freeQuota + 1, window: rule.windowSize },
      };
    }
    if (rule.freeQuota > 0) return { key: 'rewashPage.sentence.limited', params: {} };
  }
  return { key: 'rewashPage.sentence.each', params: {} };
}

export type RewashRuleField =
  | 'enabled'
  | 'mode'
  | 'amount'
  | 'freeQuota'
  | 'windowSize'
  | 'internalWasherPercent'
  | 'clientWasherPercent';

/** Ikki qoida farqi — kutilayotgan o'zgarish kartasida «eski → yangi». */
export function rewashRuleDiff(a: RewashRuleInput, b: RewashRuleInput): RewashRuleField[] {
  const out: RewashRuleField[] = [];
  if (a.enabled !== b.enabled) out.push('enabled');
  if (a.mode !== b.mode) out.push('mode');
  if (Math.abs(a.amount - b.amount) >= 0.005) out.push('amount');
  if (a.freeQuota !== b.freeQuota) out.push('freeQuota');
  if (a.windowSize !== b.windowSize) out.push('windowSize');
  if (Math.abs(a.internalWasherPercent - b.internalWasherPercent) >= 0.0005) {
    out.push('internalWasherPercent');
  }
  if (Math.abs(a.clientWasherPercent - b.clientWasherPercent) >= 0.0005) {
    out.push('clientWasherPercent');
  }
  return out;
}


/**
 * Tarix yozuvi nimani o'zgartirgani — o'zidan OLDIN amal qilgan versiyaga
 * nisbatan. Har yozuvda to'liq jumlani takrorlash tarixni o'qib
 * bo'lmaydigan qilardi («3 ta… 4 ta…» ikki uzun jumla yonma-yon) — rahbar
 * farqni o'zi qidirardi. `prev = null` — dastlabki qoida.
 */
export function rewashHistoryChanges(
  rows: RewashRuleHistoryRow[],
): Map<string, { prev: RewashRuleHistoryRow | null; fields: RewashRuleField[] }> {
  const at = (r: RewashRuleHistoryRow) => new Date(r.effectiveFrom ?? 0).getTime();
  const created = (r: RewashRuleHistoryRow) => new Date(r.createdAt).getTime();
  const live = rows.filter((r) => !r.cancelledAt);
  const out = new Map<string, { prev: RewashRuleHistoryRow | null; fields: RewashRuleField[] }>();
  for (const r of rows) {
    if (!r.versionId) continue;
    // Shu yozuvdan oldin kiritilgan va undan oldin kuchga kirgan eng so'nggi amaldagi versiya.
    const prev =
      live
        .filter((p) => p.versionId !== r.versionId && created(p) < created(r) && at(p) <= at(r))
        .sort((a, b) => at(b) - at(a) || created(b) - created(a))[0] ?? null;
    out.set(r.versionId, { prev, fields: prev ? rewashRuleDiff(prev, r) : [] });
  }
  return out;
}

// ─── Xodimning o'z ko'rinishi (`/payroll/rewash/me`) ────────────────

export interface MyRewash {
  month: string;
  rule: RewashRule;
  pending: RewashRule | null;
  me: {
    returns: number;
    handled: number | null;
    rate: number | null;
    penalty: number;
    payBack: number;
    total: number;
    limit: RewashLimit | null;
  };
  /** O'z qaytishlari — har birida faqat o'zining ushlanmasi. */
  events: RewashEvent[];
}

/** Qayta yuvish jarimasi tushishi mumkin bo'lgan rollar (backend `rewash/me` bilan bir xil). */
export function hasRewashExposure(role: string | null | undefined): boolean {
  return role === 'washer' || role === 'packager' || role === 'on_site_washer' || role === 'manager';
}

