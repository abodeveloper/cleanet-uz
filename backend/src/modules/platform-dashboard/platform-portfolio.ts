import { SubscriptionState } from '../../common/enums';
import {
  SubscriptionDefaults,
  resolveSubscription,
} from '../../common/subscription/subscription-access';

/**
 * Platforma portfelini hisoblaydigan SOF qism.
 *
 * Ilgari har bir ko'rsatkich alohida `COUNT(*)` bilan olinardi va har biri
 * o'z qoidasini yozardi: «Faol obunalar» xom `subscription_status` ni,
 * doiraviy diagramma esa `resolveSubscription` hisoblagan holatni sanardi.
 * Natijada bitta ekranda ikki xil haqiqat chiqardi (4 ta faol / 3 ta faol).
 * Endi hamma raqam SHU funksiyadan, bitta o'tishda va bitta qoida bilan
 * chiqadi — yangi ko'rsatkich qo'shilsa ham ular bir-biriga zid bo'lmaydi.
 */

export type WorklistReason =
  'no_admin' | 'expired' | 'grace' | 'suspended' | 'expiring' | 'purge_ready';

/**
 * Ish navbati tartibi — «bugun nima qilish kerak» bo'yicha.
 * Rahbari yo'q korxona birinchi: u umuman ishlay olmayapti, ya'ni mijoz
 * jimgina yo'qolyapti. Tozalash (purge) esa shoshilinch emas — oxirida.
 */
const WORKLIST_PRIORITY: Record<WorklistReason, number> = {
  no_admin: 0,
  expired: 1,
  grace: 2,
  suspended: 3,
  expiring: 4,
  purge_ready: 5,
};

/** Hisob uchun kerak bo'ladigan korxona maydonlari. */
export interface PortfolioCompany {
  id: string;
  name: string;
  isActive: boolean;
  subscriptionStatus: string;
  subscriptionExpiresAt: Date | null;
  isUnlimited: boolean;
  suspendedAt: Date | null;
  graceDays: number | null;
  archivedAt: Date | null;
  monthlyFee: string | null;
}

export interface PortfolioInput {
  defaults: SubscriptionDefaults;
  now: Date;
  /** Shu sanadan oldin arxivlanganlar tozalashga tayyor. */
  purgeThreshold: Date;
  /** Korxonada faol rahbar bormi. */
  hasAdmin: (companyId: string) => boolean;
}

export interface WorklistItem {
  companyId: string;
  name: string;
  state: SubscriptionState;
  reason: WorklistReason;
  expiresAt: Date | null;
  monthlyFee: string | null;
}

/** Pul to'layotgan mijozlar: muddati bor yoki imtiyozli muhlatda. */
const PAYING_STATES = new Set<SubscriptionState>([
  SubscriptionState.ACTIVE,
  SubscriptionState.EXPIRING_SOON,
  SubscriptionState.GRACE,
]);

/** Shu holatlardagi daromad keyingi kunlarda yo'qolishi mumkin. */
const AT_RISK_STATES = new Set<SubscriptionState>([
  SubscriptionState.EXPIRING_SOON,
  SubscriptionState.GRACE,
]);

export function buildPortfolio(
  companies: PortfolioCompany[],
  input: PortfolioInput,
) {
  const { defaults, now, purgeThreshold, hasAdmin } = input;

  const distribution = new Map<SubscriptionState, number>();
  for (const state of Object.values(SubscriptionState)) {
    distribution.set(state, 0);
  }

  const counts = {
    total: companies.length,
    active: 0,
    trial: 0,
    unlimited: 0,
    expiringSoon: 0,
    grace: 0,
    expired: 0,
    suspended: 0,
    cancelled: 0,
    archived: 0,
    purgeReady: 0,
    noAdmin: 0,
  };

  let mrr = 0;
  let mrrAtRisk = 0;
  const worklist: WorklistItem[] = [];
  /** Har bir korxonaning hisoblangan holati — ro'yxatlar shundan oladi. */
  const states = new Map<string, SubscriptionState>();

  for (const company of companies) {
    const snap = resolveSubscription(company as never, defaults, now);
    const state = snap.state;
    states.set(company.id, state);
    distribution.set(state, (distribution.get(state) ?? 0) + 1);

    const fee = company.monthlyFee ? Number(company.monthlyFee) : 0;
    if (PAYING_STATES.has(state)) {
      mrr += fee;
      if (AT_RISK_STATES.has(state)) mrrAtRisk += fee;
    }

    if (state === SubscriptionState.ACTIVE) counts.active += 1;
    if (state === SubscriptionState.TRIAL) counts.trial += 1;
    if (state === SubscriptionState.EXPIRING_SOON) counts.expiringSoon += 1;
    if (state === SubscriptionState.GRACE) counts.grace += 1;
    if (state === SubscriptionState.EXPIRED) counts.expired += 1;
    if (state === SubscriptionState.SUSPENDED) counts.suspended += 1;
    if (state === SubscriptionState.CANCELLED) counts.cancelled += 1;
    if (state === SubscriptionState.ARCHIVED) counts.archived += 1;
    // Arxivlangan korxonada muddat kuchda emas — «cheksiz» deb sanalmaydi.
    if (snap.isUnlimited && company.isActive) counts.unlimited += 1;

    const purgeReady =
      !company.isActive &&
      company.archivedAt !== null &&
      company.archivedAt.getTime() <= purgeThreshold.getTime();
    if (purgeReady) counts.purgeReady += 1;

    // Rahbarsizlik faqat ishlayotgan korxonada muammo — arxivda emas.
    const missingAdmin = company.isActive && !hasAdmin(company.id);
    if (missingAdmin) counts.noAdmin += 1;

    const reason: WorklistReason | null = missingAdmin
      ? 'no_admin'
      : purgeReady
        ? 'purge_ready'
        : state === SubscriptionState.EXPIRED
          ? 'expired'
          : state === SubscriptionState.GRACE
            ? 'grace'
            : state === SubscriptionState.SUSPENDED
              ? 'suspended'
              : state === SubscriptionState.EXPIRING_SOON
                ? 'expiring'
                : null;

    if (reason) {
      worklist.push({
        companyId: company.id,
        name: company.name,
        state,
        reason,
        expiresAt: snap.expiresAt,
        monthlyFee: company.monthlyFee,
      });
    }
  }

  worklist.sort((a, b) => {
    const p = WORKLIST_PRIORITY[a.reason] - WORKLIST_PRIORITY[b.reason];
    if (p !== 0) return p;
    const aExp = a.expiresAt?.getTime() ?? Number.POSITIVE_INFINITY;
    const bExp = b.expiresAt?.getTime() ?? Number.POSITIVE_INFINITY;
    return aExp - bExp;
  });

  return {
    counts,
    states,
    mrr,
    mrrAtRisk,
    distribution: Object.values(SubscriptionState).map((state) => ({
      state,
      count: distribution.get(state) ?? 0,
    })),
    worklist,
  };
}
