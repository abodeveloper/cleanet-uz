import type { CustomerChannelAccess } from '../subscription/customer-channels';
import { aiBlockReason, smsOffReason } from './feature-rules';

/**
 * Korxona imkoniyatlari (entitlements) — har funksiya shu korxonada ISHLAYDIMI
 * va ishlamasa NEGA, BITTA sof funksiyada (`resolveEntitlements`;
 * `resolveSubscription`, `buildPortfolio` kabi). Rationale: ADR 0011.
 *
 * Bu ko'rinish: haqiqiy eshiklar o'z joyida qoladi, lekin qarorning sof qismi
 * (`smsOffReason`, `aiBlockReason`, `customerChannelAccess`) BIR XIL — bu
 * yerda nusxa yozilmaydi. Mosligi: `company-entitlements-parity.spec.ts`.
 */

/** Funksiyalar katalogi. Yangisi: shu ro'yxat + `resolveEntitlements` qoidasi + 4 tilda nom. */
export const COMPANY_FEATURES = [
  'ai_assistant',
  'customer_bot',
  'bot_ordering',
  'customer_bot_ai',
  'kabinet',
  'instagram',
  'instagram_ai',
  'customer_sms',
  'promo_sms',
  'face_login',
  'attendance',
  'telephony',
  'click_online',
] as const;
export type CompanyFeature = (typeof COMPANY_FEATURES)[number];

/**
 * Tariflar. 1-bosqichda bitta — «Asosiy», hamma funksiya bilan: bugungi
 * xatti-harakat o'zgarmaydi. Ustun (`companies.plan_code`) va boshqa tariflar
 * — 2-bosqich; shu sababli `companyPlanOf` hozir doim `basic`.
 */
export const COMPANY_PLANS = {
  basic: { features: COMPANY_FEATURES as readonly CompanyFeature[] },
} as const;
export type CompanyPlanCode = keyof typeof COMPANY_PLANS;
export const DEFAULT_COMPANY_PLAN: CompanyPlanCode = 'basic';

export function companyPlanOf(): CompanyPlanCode {
  return DEFAULT_COMPANY_PLAN;
}

/**
 * Nega ishlamaydi. Tartib = kim tuzata oladi:
 * `plan` — tarifda yo'q; `platform_off` — Cleanet platformasida o'chiq;
 * `not_allowed` — super admin bu korxonaga o'chirgan; `subscription` — obuna;
 * `not_configured` — korxona ulamagan (token, hisob); `owner_off` — rahbar o'chirgan.
 */
export const ENTITLEMENT_REASONS = [
  'plan',
  'platform_off',
  'not_allowed',
  'subscription',
  'not_configured',
  'owner_off',
] as const;
export type EntitlementReason = (typeof ENTITLEMENT_REASONS)[number];

/** Rahbar o'zi tuzata oladigan sabablar — qolganida «Cleanet bilan bog'laning». */
const OWNER_FIXABLE: ReadonlySet<EntitlementReason | null> = new Set([
  null,
  'not_configured',
  'owner_off',
]);

export interface FeatureEntitlement {
  /** Hozir ishlaydimi. */
  active: boolean;
  /** Ishlamasa — nega (birinchi to'siq). */
  reason: EntitlementReason | null;
  /** Rahbar o'zi yoqa oladimi (tarif, platforma, super admin, obuna to'smagan). */
  allowed: boolean;
}

export interface EntitlementInput {
  plan: CompanyPlanCode;
  channels: CustomerChannelAccess;
  platform: {
    smsEnabled: boolean;
    /** Meta (Instagram) ilovasi platformada sozlangan. */
    instagramApp: boolean;
  };
  company: {
    aiEnabled: boolean | null;
    smsAllowed: boolean | null;
    customerSmsEnabled: boolean | null;
    /** «Kirish kodlari» SMS guruhi tanlangan (`enabledSmsGroups`). */
    smsLoginCodes: boolean;
    /** Mijoz boti tokeni va nomi bor (`companyHasCustomerBot`). */
    botConfigured: boolean;
    botOrdering: boolean;
    botAiEnabled: boolean;
    instagramConnected: boolean;
    instagramAiEnabled: boolean | null;
    faceLoginRequired: boolean | null;
    attendanceEnabled: boolean | null;
    telephonyEnabled: boolean | null;
    clickOnlineEnabled: boolean | null;
    /** Click kalitlari to'liq. */
    clickConfigured: boolean;
  };
}

export type CompanyEntitlements = {
  plan: CompanyPlanCode;
  features: Record<CompanyFeature, FeatureEntitlement>;
};

/** Ketma-ket to'siqlar: birinchi rost bo'lgani — sabab. */
type Check = [blocked: boolean, reason: EntitlementReason];

function first(checks: Check[]): EntitlementReason | null {
  for (const [blocked, reason] of checks) if (blocked) return reason;
  return null;
}

const AI_REASON = {
  switch: 'not_allowed',
  subscription: 'subscription',
} as const;
const SMS_REASON = {
  platform: 'platform_off',
  not_allowed: 'not_allowed',
  company: 'owner_off',
} as const;

export function resolveEntitlements(
  input: EntitlementInput,
): CompanyEntitlements {
  const { channels: ch, platform: p, company: c } = input;
  const ai = aiBlockReason({ aiEnabled: c.aiEnabled, newWork: ch.newWork });
  const aiReason: Check = [ai !== null, ai ? AI_REASON[ai] : 'not_allowed'];
  const sms = smsOffReason({
    platformOn: p.smsEnabled,
    smsAllowed: c.smsAllowed,
    customerSmsEnabled: c.customerSmsEnabled,
  });
  const smsReason: Check = [sms !== null, sms ? SMS_REASON[sms] : 'owner_off'];
  const serve: Check = [!ch.serve, 'subscription'];
  const newWork: Check = [!ch.newWork, 'subscription'];
  const bot: Check = [!c.botConfigured, 'not_configured'];

  const rules: Record<CompanyFeature, Check[]> = {
    ai_assistant: [aiReason],
    customer_bot: [serve, bot],
    bot_ordering: [newWork, bot, [!c.botOrdering, 'owner_off']],
    customer_bot_ai: [aiReason, bot, [!c.botAiEnabled, 'owner_off']],
    // Kabinet: bot orqali yoki SMS kod bilan kiriladi (`webLoginAvailable`).
    kabinet: [
      serve,
      [
        !c.botConfigured && !(sms === null && c.smsLoginCodes),
        'not_configured',
      ],
    ],
    instagram: [
      [!p.instagramApp, 'platform_off'],
      serve,
      [!c.instagramConnected, 'not_configured'],
    ],
    instagram_ai: [
      [!p.instagramApp, 'platform_off'],
      aiReason,
      [!c.instagramConnected, 'not_configured'],
      [!c.instagramAiEnabled, 'owner_off'],
    ],
    // Xizmat SMS'i: `policy` → `claim` dagi tartib.
    customer_sms: [smsReason, serve],
    promo_sms: [smsReason, newWork],
    face_login: [[!c.faceLoginRequired, 'owner_off']],
    attendance: [[!c.attendanceEnabled, 'owner_off']],
    telephony: [[!c.telephonyEnabled, 'owner_off']],
    click_online: [
      [!c.clickOnlineEnabled, 'owner_off'],
      [!c.clickConfigured, 'not_configured'],
    ],
  };

  const inPlan = new Set(COMPANY_PLANS[input.plan].features);
  const features = {} as Record<CompanyFeature, FeatureEntitlement>;
  for (const f of COMPANY_FEATURES) {
    const reason = inPlan.has(f) ? first(rules[f]) : 'plan';
    features[f] = {
      active: reason === null,
      reason,
      allowed: OWNER_FIXABLE.has(reason),
    };
  }
  return { plan: input.plan, features };
}
