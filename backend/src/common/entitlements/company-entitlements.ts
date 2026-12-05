import type { CustomerChannelAccess } from '../subscription/customer-channels';
import { aiBlockReason, smsOffReason } from './feature-rules';
import { COMPANY_FEATURES, type CompanyFeature } from './features';
import {
  featureSource,
  type FeatureSource,
  type PlanAccess,
} from './plan-features';

/**
 * Korxona imkoniyatlari (entitlements) — har funksiya shu korxonada ISHLAYDIMI
 * va ishlamasa NEGA, BITTA sof funksiyada (`resolveEntitlements`;
 * `resolveSubscription`, `buildPortfolio` kabi). Rationale: ADR 0011.
 *
 * Bu ko'rinish: haqiqiy eshiklar o'z joyida qoladi, lekin qarorning sof qismi
 * (`smsOffReason`, `aiBlockReason`, `customerChannelAccess`) BIR XIL — bu
 * yerda nusxa yozilmaydi. Mosligi: `company-entitlements-parity.spec.ts`.
 */

export { COMPANY_FEATURES, type CompanyFeature } from './features';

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
  /** Tarifdan, qo'shimcha berilgan, olib qo'yilgan yoki tarifda yo'q. */
  source: FeatureSource;
}

export interface EntitlementInput {
  plan: PlanAccess;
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
  plan: string;
  features: Record<CompanyFeature, FeatureEntitlement>;
};

/**
 * Tarif faqat YOQISHNI to'sadigan funksiyalar (`CompanyFeaturesService.assert`
 * yoqish joyida). Allaqachon yoqilgani tarifdan olinsa ham ishlayveradi:
 * yuz bilan kirishni jim o'chirish xavfsizlikni pasaytiradi, davomatni oy
 * o'rtasida uzish ish haqi hisobini buzadi, telefoniya/Click/Instagram —
 * korxonaning o'z hisoblari (Cleanet puli ketmaydi). ADR 0011.
 */
const SWITCH_GATED: Partial<
  Record<CompanyFeature, (c: EntitlementInput['company']) => boolean>
> = {
  face_login: (c) => c.faceLoginRequired === true,
  attendance: (c) => c.attendanceEnabled === true,
  telephony: (c) => c.telephonyEnabled === true,
  click_online: (c) => c.clickOnlineEnabled === true,
  instagram: (c) => c.instagramConnected,
};

/** Ketma-ket to'siqlar: birinchi rost bo'lgani — sabab. */
type Check = [blocked: boolean, reason: EntitlementReason];

function first(checks: Check[]): EntitlementReason | null {
  for (const [blocked, reason] of checks) if (blocked) return reason;
  return null;
}

const AI_REASON = {
  switch: 'not_allowed',
  plan: 'plan',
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
  // Tarif bosqichi alohida (`featureSource`), shuning uchun bu yerda `entitled`.
  const ai = aiBlockReason({
    aiEnabled: c.aiEnabled,
    entitled: true,
    newWork: ch.newWork,
  });
  const aiReason: Check = [ai !== null, ai ? AI_REASON[ai] : 'not_allowed'];
  const sms = smsOffReason({
    platformOn: p.smsEnabled,
    smsAllowed: c.smsAllowed,
    customerSmsEnabled: c.customerSmsEnabled,
  });
  const smsReason: Check = [sms !== null, sms ? SMS_REASON[sms] : 'owner_off'];
  // Aksiya SMS'i rahbarning «Mijozlarga SMS» o'chirgichiga bog'liq emas
  // (owner 2026-12-06) — faqat platforma va Cleanet ruxsati (`promoOff`).
  const promoSms = smsOffReason({
    platformOn: p.smsEnabled,
    smsAllowed: c.smsAllowed,
    customerSmsEnabled: true,
  });
  const promoReason: Check = [
    promoSms !== null,
    promoSms ? SMS_REASON[promoSms] : 'owner_off',
  ];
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
    promo_sms: [promoReason, newWork],
    face_login: [[!c.faceLoginRequired, 'owner_off']],
    attendance: [[!c.attendanceEnabled, 'owner_off']],
    telephony: [[!c.telephonyEnabled, 'owner_off']],
    click_online: [
      [!c.clickOnlineEnabled, 'owner_off'],
      [!c.clickConfigured, 'not_configured'],
    ],
  };

  const features = {} as Record<CompanyFeature, FeatureEntitlement>;
  for (const f of COMPANY_FEATURES) {
    const source = featureSource(input.plan, f);
    const blocked = source === 'revoke' || source === 'none';
    // Yoqish eshigidagi funksiya allaqachon yoqilgan bo'lsa — rahbar
    // o'chirmaguncha ishlaydi (`SWITCH_GATED`), faqat qayta yoqa olmaydi.
    const stillOn = blocked && SWITCH_GATED[f]?.(c) === true;
    // Olib qo'yilgani — super admin qarori (`not_allowed`), tarifda yo'q — `plan`.
    const reason =
      blocked && !stillOn
        ? source === 'revoke'
          ? 'not_allowed'
          : 'plan'
        : first(rules[f]);
    features[f] = {
      active: reason === null,
      reason,
      allowed: !blocked && OWNER_FIXABLE.has(reason),
      source,
    };
  }
  return { plan: input.plan.code, features };
}
