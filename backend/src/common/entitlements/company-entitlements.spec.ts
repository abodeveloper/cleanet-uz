import {
  COMPANY_FEATURES,
  COMPANY_PLANS,
  EntitlementInput,
  resolveEntitlements,
} from './company-entitlements';

const base = (): EntitlementInput => ({
  plan: 'basic',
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
  it('«Asosiy» tarif hamma funksiyani o‘z ichiga oladi (1-bosqich: bugungi xatti-harakat)', () => {
    expect([...COMPANY_PLANS.basic.features].sort()).toEqual(
      [...COMPANY_FEATURES].sort(),
    );
  });

  it('hammasi yoqilgan faol korxona — har funksiya ishlaydi', () => {
    const { features } = resolveEntitlements(base());
    for (const f of COMPANY_FEATURES) {
      expect({ f, ...features[f] }).toEqual({
        f,
        active: true,
        reason: null,
        allowed: true,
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
});
