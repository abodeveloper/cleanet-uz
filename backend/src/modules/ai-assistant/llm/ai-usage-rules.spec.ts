import { UserRole } from '../../../common/enums';
import {
  aiBudgetCrossed,
  aiLimitBlock,
  DEFAULT_AI_ROLE_LIMITS,
  personDailyLimit,
  resolveAiRoleLimits,
  sanitizeAiRoleLimits,
} from './ai-usage-rules';
import {
  estimateCostUsd,
  priceFor,
  pricesAfterProviderChange,
} from './llm-pricing';
import {
  currentEmbedTokens,
  currentLlmUsage,
  estimateEmbedTokens,
  recordEmbedUsage,
  recordLlmUsage,
  withLlmMeter,
} from './llm-meter';

describe('AI sarfi chegaralari', () => {
  const zero = { staffToday: 0, userToday: 0, companyMonthUsd: 0 };
  const staff = {
    isOwner: false,
    personDaily: 15,
    staffDailyCompany: 100,
    monthlyUsd: 5,
  };
  const owner = { ...staff, isOwner: true, personDaily: 30 };

  it('chegaradan past — ruxsat', () => {
    expect(aiLimitBlock(staff, zero)).toBeNull();
  });

  it('xodimning o‘z chegarasi birinchi', () => {
    expect(
      aiLimitBlock(staff, { ...zero, userToday: 15, staffToday: 100 }),
    ).toBe('user_daily');
  });

  it('rol chegarasi 0 — shu rolga AI yo‘q', () => {
    expect(aiLimitBlock({ ...staff, personDaily: 0 }, zero)).toBe('role_off');
  });

  it('xodimlar korxona kunlik jami va oylik hisobi', () => {
    expect(aiLimitBlock(staff, { ...zero, staffToday: 100 })).toBe(
      'company_daily',
    );
    expect(aiLimitBlock(staff, { ...zero, companyMonthUsd: 5.01 })).toBe(
      'company_monthly',
    );
  });

  it('rahbarni xodimlar sarfi va tugagan oylik hisob to‘smaydi', () => {
    expect(
      aiLimitBlock(owner, {
        userToday: 3,
        staffToday: 9999,
        companyMonthUsd: 9999,
      }),
    ).toBeNull();
  });

  it('rahbar ham platformaning kunlik maksimumiga bo‘ysunadi', () => {
    // Narxi noma'lum modelda va o'z kalitida oylik $ ishlamaydi — faqat shu qoladi.
    expect(aiLimitBlock(owner, { ...zero, userToday: 30 })).toBe('user_daily');
  });

  it('0 — cheklanmagan (platforma raqamlari)', () => {
    expect(
      aiLimitBlock(
        {
          isOwner: false,
          personDaily: null,
          staffDailyCompany: 0,
          monthlyUsd: 0,
        },
        { staffToday: 9999, userToday: 9999, companyMonthUsd: 9999 },
      ),
    ).toBeNull();
  });
});

describe('rol bo‘yicha chegara', () => {
  const roles = resolveAiRoleLimits({});

  it('defaultlar: menejerga ko‘p, sex va yo‘ldagilarga kam', () => {
    expect(roles[UserRole.MANAGER]).toBeGreaterThan(roles[UserRole.OPERATOR]);
    expect(roles[UserRole.OPERATOR]).toBeGreaterThan(roles[UserRole.DRIVER]);
  });

  it('rahbar rol chegarasiga kirmaydi — faqat platforma maksimumi', () => {
    expect(personDailyLimit(UserRole.COMPANY_ADMIN, roles, 30)).toBe(30);
    expect(personDailyLimit(UserRole.COMPANY_ADMIN, roles, 0)).toBeNull();
  });

  it('rol chegarasi platforma maksimumidan oshmaydi', () => {
    const big = resolveAiRoleLimits({ manager: 200 });
    expect(personDailyLimit(UserRole.MANAGER, big, 50)).toBe(50);
    expect(personDailyLimit(UserRole.MANAGER, big, 0)).toBe(200);
  });

  it('saqlashda faqat defaultdan farqi qoladi, noto‘g‘ri qiymat tashlanadi', () => {
    expect(
      sanitizeAiRoleLimits({
        manager: DEFAULT_AI_ROLE_LIMITS[UserRole.MANAGER],
        driver: 0,
        operator: -3,
        company_admin: 5,
        super_admin: 5,
        cashier: 'x',
      }),
    ).toEqual({ driver: 0 });
  });
});

describe('oylik hisob ogohlantirishi', () => {
  it('80% va 100% chegarasini KESIB o‘tganda bir marta', () => {
    expect(aiBudgetCrossed(3.9, 4.1, 5)).toBe('warn');
    expect(aiBudgetCrossed(4.1, 4.5, 5)).toBeNull();
    expect(aiBudgetCrossed(4.9, 5.1, 5)).toBe('exhausted');
    expect(aiBudgetCrossed(3, 6, 5)).toBe('exhausted');
    expect(aiBudgetCrossed(1, 9, 0)).toBeNull();
  });
});

describe('AI narxi', () => {
  const p1 = { inputPerM: 1, outputPerM: 2 };
  const p2 = { inputPerM: 0.3, outputPerM: 0.6 };

  it('Claude narxi jadvaldan; asosiy provayder narxi undan ustun', () => {
    expect(priceFor('claude-opus-5-5', null)).toEqual({
      inputPerM: 4,
      outputPerM: 20,
    });
    expect(
      priceFor('claude-opus-5-5', {
        provider: 'anthropic',
        main: p1,
        gemini: null,
      }),
    ).toEqual(p1);
  });

  it('Gemini narxi qotirilmagan — sozlamasiz noma’lum', () => {
    expect(priceFor('gemini-3.6-flash', null)).toBeNull();
    expect(
      estimateCostUsd({ inputTokens: 100, outputTokens: 100 }, null),
    ).toBeNull();
  });

  it('asosiy narx BOSHQA oila modeliga qo‘llanmaydi (Claude asosiy, ovoz Gemini)', () => {
    const prices = { provider: 'anthropic' as const, main: p1, gemini: null };
    // Ilgari ovoz Claude narxi bilan hisoblanardi.
    expect(priceFor('gemini-3.6-flash', prices)).toBeNull();
    expect(priceFor('gemini-3.6-flash', { ...prices, gemini: p2 })).toEqual(p2);
    // DeepInfra modeli — o‘z jadvalidan, Claude narxidan emas.
    expect(priceFor('deepseek-ai/DeepSeek-V4-Flash', prices)).toEqual({
      inputPerM: 0.06,
      outputPerM: 0.18,
    });
  });

  it('Gemini asosiy bo‘lsa — uning narxi zaxira Gemini modellariga ham', () => {
    const prices = { provider: 'gemini' as const, main: p2, gemini: null };
    expect(priceFor('gemini-2.5-flash', prices)).toEqual(p2);
    // Korxonaning o‘z Claude kaliti — Gemini narxi emas, rasmiy jadval.
    expect(priceFor('claude-sonnet-5', prices)).toEqual({
      inputPerM: 2,
      outputPerM: 10,
    });
  });

  it('provayder almashsa asosiy narx yangi modelga o‘tmaydi', () => {
    // Gemini → Claude: Gemini narxi ovoz maydoniga, Claude — rasmiy jadval.
    expect(
      pricesAfterProviderChange(
        { main: p2, gemini: null },
        'gemini',
        'anthropic',
      ),
    ).toEqual({ main: null, gemini: p2 });
    // Ovoz narxi allaqachon bor — u saqlanadi.
    expect(
      pricesAfterProviderChange(
        { main: p2, gemini: p1 },
        'gemini',
        'deepinfra',
      ),
    ).toEqual({ main: null, gemini: p1 });
    // Claude → Gemini: ovoz narxi asosiyga, Claude narxi tashlanadi.
    expect(
      pricesAfterProviderChange(
        { main: p1, gemini: p2 },
        'anthropic',
        'gemini',
      ),
    ).toEqual({ main: p2, gemini: null });
    // O‘zgarmagan — tegilmaydi.
    expect(
      pricesAfterProviderChange(
        { main: p1, gemini: p2 },
        'anthropic',
        'anthropic',
      ),
    ).toEqual({ main: p1, gemini: p2 });
  });

  it('narx 1 mln token uchun', () => {
    expect(
      estimateCostUsd(
        { inputTokens: 10_000, outputTokens: 1_000 },
        { inputPerM: 4, outputPerM: 20 },
      ),
    ).toBeCloseTo(0.06, 6);
  });

  it('arzon token narxi (0.03 $/1M) nolga yaxlitlanmasin', () => {
    expect(
      estimateCostUsd(
        { inputTokens: 100_000, outputTokens: 20_000 },
        { inputPerM: 0.03, outputPerM: 0.03 },
      ),
    ).toBeCloseTo(0.0036, 6);
  });
});

describe('token hisoblagichi', () => {
  it('bir savoldagi hamma chaqiruvni yig‘adi', async () => {
    const total = await withLlmMeter(async () => {
      recordLlmUsage({ inputTokens: 100, outputTokens: 10 });
      await Promise.resolve();
      recordLlmUsage({ inputTokens: 50, outputTokens: 5 });
      return currentLlmUsage();
    });
    expect(total).toEqual({ inputTokens: 150, outputTokens: 15, calls: 2 });
  });

  it('qidiruv tokenlari ALOHIDA — javob modeli sarfiga qo‘shilmaydi', async () => {
    const out = await withLlmMeter(async () => {
      recordLlmUsage({ inputTokens: 100, outputTokens: 10 });
      recordEmbedUsage(estimateEmbedTokens(['abcdef', 'abcd']));
      await Promise.resolve();
      return { llm: currentLlmUsage(), embed: currentEmbedTokens() };
    });
    expect(out.llm).toEqual({ inputTokens: 100, outputTokens: 10, calls: 1 });
    // 6/3 + ceil(4/3) = 2 + 2
    expect(out.embed).toBe(4);
  });

  it('embedding modeli Gemini oilasi narxi bilan', () => {
    expect(
      priceFor('gemini-embedding-001', {
        provider: 'anthropic',
        main: { inputPerM: 4, outputPerM: 20 },
        gemini: { inputPerM: 0.1, outputPerM: 0.4 },
      }),
    ).toEqual({ inputPerM: 0.1, outputPerM: 0.4 });
  });

  it('hisoblagichsiz — jim', () => {
    recordLlmUsage({ inputTokens: 1, outputTokens: 1 });
    expect(currentLlmUsage()).toBeNull();
  });
});
