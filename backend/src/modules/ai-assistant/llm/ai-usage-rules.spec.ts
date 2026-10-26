import { aiLimitBlock, DEFAULT_AI_LIMITS } from './ai-usage-rules';
import { estimateCostUsd, priceFor } from './llm-pricing';
import { currentLlmUsage, recordLlmUsage, withLlmMeter } from './llm-meter';

describe('AI sarfi chegaralari', () => {
  const zero = { companyToday: 0, userToday: 0, companyMonthUsd: 0 };

  it('chegaradan past — ruxsat', () => {
    expect(aiLimitBlock(DEFAULT_AI_LIMITS, zero)).toBeNull();
  });

  it('xodim chegarasi korxonanikidan oldin tekshiriladi', () => {
    expect(
      aiLimitBlock(DEFAULT_AI_LIMITS, {
        ...zero,
        userToday: 30,
        companyToday: 100,
      }),
    ).toBe('user_daily');
  });

  it('korxona kunlik va oylik chegarasi', () => {
    expect(
      aiLimitBlock(DEFAULT_AI_LIMITS, { ...zero, companyToday: 100 }),
    ).toBe('company_daily');
    expect(
      aiLimitBlock(DEFAULT_AI_LIMITS, { ...zero, companyMonthUsd: 5.01 }),
    ).toBe('company_monthly');
  });

  it('0 — cheklanmagan', () => {
    expect(
      aiLimitBlock(
        { dailyCompany: 0, dailyUser: 0, monthlyCompanyUsd: 0 },
        { companyToday: 9999, userToday: 9999, companyMonthUsd: 9999 },
      ),
    ).toBeNull();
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
