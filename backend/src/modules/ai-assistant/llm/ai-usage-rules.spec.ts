import { UserRole } from '../../../common/enums';
import {
  aiBudgetCrossed,
  aiLimitBlock,
  DEFAULT_AI_ROLE_LIMITS,
  personDailyLimit,
  resolveAiRoleLimits,
  sanitizeAiRoleLimits,
} from './ai-usage-rules';
import { estimateCostUsd, priceFor } from './llm-pricing';
import { currentLlmUsage, recordLlmUsage, withLlmMeter } from './llm-meter';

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
  it('Claude narxi jadvaldan, sozlama undan ustun', () => {
    expect(priceFor('claude-opus-5-5', null)).toEqual({
      inputPerM: 4,
      outputPerM: 20,
    });
    expect(
      priceFor('claude-opus-5-5', { inputPerM: 1, outputPerM: 2 }),
    ).toEqual({ inputPerM: 1, outputPerM: 2 });
  });

  it('Gemini narxi qotirilmagan — sozlamasiz noma’lum', () => {
    expect(priceFor('gemini-3.6-flash', null)).toBeNull();
    expect(
      estimateCostUsd({ inputTokens: 100, outputTokens: 100 }, null),
    ).toBeNull();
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

  it('hisoblagichsiz — jim', () => {
    recordLlmUsage({ inputTokens: 1, outputTokens: 1 });
    expect(currentLlmUsage()).toBeNull();
  });
});
