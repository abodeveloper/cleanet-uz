import { DEFAULT_HEALTH_RULES, resolveHealthRules } from './health-rules';

describe('biznes tahlili chegaralari', () => {
  it('bo‘sh sozlama — bugungi qotirilgan raqamlar', () => {
    expect(resolveHealthRules({})).toEqual(DEFAULT_HEALTH_RULES);
    expect(resolveHealthRules(null)).toEqual(DEFAULT_HEALTH_RULES);
  });

  it('berilgan qism olinadi, qolgani default', () => {
    const r = resolveHealthRules({ rewashPct: { warn: 3, crit: 8 } });
    expect(r.rewashPct).toEqual({ warn: 3, crit: 8 });
    expect(r.latePct).toEqual(DEFAULT_HEALTH_RULES.latePct);
  });

  it('jiddiy chegara e’tibordan kichik bo‘lolmaydi', () => {
    expect(
      resolveHealthRules({ latePct: { warn: 40, crit: 20 } }).latePct,
    ).toEqual({ warn: 40, crit: 40 });
  });

  it('1–100 oralig‘iga qisiladi, noto‘g‘ri qiymat — default', () => {
    expect(
      resolveHealthRules({ cancelPct: { warn: 0, crit: 500 } }).cancelPct,
    ).toEqual({ warn: 1, crit: 100 });
    expect(
      resolveHealthRules({ cancelPct: { warn: 'x', crit: null } }).cancelPct,
    ).toEqual({ warn: 10, crit: 20 });
  });
});
