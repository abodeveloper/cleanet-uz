import {
  COMPANY_FEATURES,
  EntitlementInput,
  resolveEntitlements,
} from './company-entitlements';

const base = (): EntitlementInput => ({
  plan: { code: 'basic', features: COMPANY_FEATURES, overrides: {} },
  channels: { serve: true, newWork: true },
  platform: { smsEnabled: true, instagramApp: true },
  company: {
    aiEnabled: true,
    smsAllowed: true,
    customerSmsEnabled: true,
    smsLoginCodes: true,
    botConfigured: true,
    botOrdering: true,
    botAiEnabled: true,
    instagramConnected: true,
    instagramAiEnabled: true,
    faceLoginRequired: true,
    attendanceEnabled: true,
    telephonyEnabled: true,
    clickOnlineEnabled: true,
    clickConfigured: true,
  },
});

describe('resolveEntitlements', () => {
  it('hammasi yoqilgan faol korxona — har funksiya ishlaydi', () => {
    const { features } = resolveEntitlements(base());
    for (const f of COMPANY_FEATURES) {
      expect({ f, ...features[f] }).toEqual({
        f,
        active: true,
        reason: null,
        allowed: true,
        source: 'plan',
      });
    }
  });

  it('super admin AI o‘chirgani — AI, bot AI, Instagram AI: rahbar tuzata olmaydi', () => {
    const i = base();
    i.company.aiEnabled = false;
    const { features } = resolveEntitlements(i);
    for (const f of [
      'ai_assistant',
      'customer_bot_ai',
      'instagram_ai',
    ] as const) {
      expect(features[f]).toEqual({
        active: false,
        reason: 'not_allowed',
        allowed: false,
        source: 'plan',
      });
    }
  });

  it('muddati tugagan: bot ishlaydi, yangi buyurtma/AI/promo yo‘q', () => {
    const i = base();
    i.channels = { serve: true, newWork: false };
    const { features } = resolveEntitlements(i);
    expect(features.customer_bot.active).toBe(true);
    expect(features.customer_sms.active).toBe(true);
    expect(features.bot_ordering.reason).toBe('subscription');
    expect(features.ai_assistant.reason).toBe('subscription');
    expect(features.promo_sms.reason).toBe('subscription');
  });

  it('rahbar o‘chirgan — `owner_off`, o‘zi yoqa oladi', () => {
    const i = base();
    i.company.instagramAiEnabled = false;
    expect(resolveEntitlements(i).features.instagram_ai).toEqual({
      active: false,
      reason: 'owner_off',
      allowed: true,
      source: 'plan',
    });
  });

  it('Click yoqilgan, kalit yo‘q — `not_configured`', () => {
    const i = base();
    i.company.clickConfigured = false;
    expect(resolveEntitlements(i).features.click_online.reason).toBe(
      'not_configured',
    );
  });

  it('Kabinet: botsiz, lekin SMS kod bilan kirish bor — ishlaydi; ikkisi ham yo‘q — ulanmagan', () => {
    const i = base();
    i.company.botConfigured = false;
    expect(resolveEntitlements(i).features.kabinet.active).toBe(true);
    i.company.smsLoginCodes = false;
    expect(resolveEntitlements(i).features.kabinet.reason).toBe(
      'not_configured',
    );
  });

  it('tarifda yo‘q — `plan`; qo‘shimcha berilgan — ishlaydi; olib qo‘yilgan — `not_allowed`', () => {
    const i = base();
    i.plan = {
      code: 'start',
      features: COMPANY_FEATURES.filter(
        (f) => f !== 'promo_sms' && f !== 'ai_assistant',
      ),
      overrides: { ai_assistant: 'grant', customer_bot: 'revoke' },
    };
    const { features } = resolveEntitlements(i);
    expect(features.promo_sms).toEqual({
      active: false,
      reason: 'plan',
      allowed: false,
      source: 'none',
    });
    expect(features.ai_assistant).toMatchObject({
      active: true,
      source: 'grant',
    });
    expect(features.customer_bot).toEqual({
      active: false,
      reason: 'not_allowed',
      allowed: false,
      source: 'revoke',
    });
  });

  it('yoqish eshigidagi funksiya yoqilgan bo‘lsa tarifdan olinsa ham ishlaydi, lekin rahbar qayta yoqa olmaydi', () => {
    const i = base();
    i.plan = {
      code: 'start',
      features: COMPANY_FEATURES.filter(
        (f) => f !== 'attendance' && f !== 'face_login',
      ),
      overrides: {},
    };
    i.company.faceLoginRequired = false;
    const { features } = resolveEntitlements(i);
    expect(features.attendance).toEqual({
      active: true,
      reason: null,
      allowed: false,
      source: 'none',
    });
    expect(features.face_login).toEqual({
      active: false,
      reason: 'plan',
      allowed: false,
      source: 'none',
    });
  });
});
