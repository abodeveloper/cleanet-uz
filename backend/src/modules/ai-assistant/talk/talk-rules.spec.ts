import {
  TALK_BEAT_SECONDS,
  TALK_LOST_SECONDS,
  TALK_SESSION_MAX_SECONDS,
  talkCostUsd,
  NEW_ORDER_LEAD,
  talkInstruction,
  talkLanguage,
  talkQuota,
  talkSecondsLeft,
  talkSeed,
  talkSessionLeft,
  talkVoice,
} from './talk-rules';

describe('ovozli suhbat qoidalari', () => {
  it('orqa fondagi varaq (daqiqada bitta belgi) yo‘qolgan sanalmaydi', () => {
    expect(TALK_LOST_SECONDS).toBeGreaterThan(60 + TALK_BEAT_SECONDS);
  });

  it('narx: har tur tokeni o‘z narxida', () => {
    // 10 daqiqa: 0.75 + 0.30 + 0.45... — 1 mln matn kirish = $0.75
    expect(
      talkCostUsd(
        { textIn: 100_000, audioIn: 20_000, textOut: 5_000, audioOut: 6_000 },
        600,
      ),
    ).toBeCloseTo(0.075 + 0.06 + 0.0225 + 0.072, 6);
  });

  it('brauzer kam yoki xato ko‘p aytsa — vaqt bo‘yicha chegaralanadi', () => {
    expect(talkCostUsd(null, 60)).toBeCloseTo(0.012, 6);
    expect(talkCostUsd({ audioOut: 99_000_000 }, 60)).toBeCloseTo(0.12, 6);
    expect(talkCostUsd({ audioOut: -5, textIn: NaN }, 60)).toBeCloseTo(
      0.012,
      6,
    );
    expect(talkCostUsd(null, 0)).toBe(0);
  });

  it('qolgan vaqt: kunlik chegara va bitta suhbat uzog‘idan kichigi', () => {
    expect(talkSecondsLeft(10, 540)).toBe(60);
    expect(talkSecondsLeft(10, 900)).toBe(0);
    expect(talkSessionLeft(60, 0)).toBe(60);
    expect(talkSessionLeft(99_999, 100)).toBe(TALK_SESSION_MAX_SECONDS - 100);
    expect(talkSessionLeft(99_999, TALK_SESSION_MAX_SECONDS + 5)).toBe(0);
  });

  it('Google chegarasi: qachon ochilishi va kunlikmi', () => {
    const now = 1_000_000;
    expect(
      talkQuota(
        'Rate limit exceeded for model gemini-live-1 (limit: 20 requests per day on Free Tier). Please retry in 11h45m9s or upgrade',
        now,
      ),
    ).toEqual({ until: now + (11 * 3600 + 45 * 60 + 9) * 1000, daily: true });
    expect(talkQuota('Please retry in 12.5s', now)).toEqual({
      until: now + 60_000,
      daily: false,
    });
    expect(talkQuota('', now).until).toBe(now + 60_000);
  });

  it('til va ovoz: notanish qiymat — o‘zbekcha va standart ovoz', () => {
    expect(talkLanguage('uz-cyrl').code).toBe('uz');
    expect(talkLanguage('ru').code).toBe('ru');
    expect(talkLanguage('de').code).toBe('uz');
    expect(talkVoice('Puck')).toBe('Puck');
    expect(talkVoice('uz-UZ-MadinaNeural')).toBe('Kore');
  });

  it('oldingi suhbat: oxirgi 24 tasi, qisqartirilgan; bo‘sh — yuborilmaydi', () => {
    expect(talkSeed([])).toBeNull();
    const seed = talkSeed(
      Array.from({ length: 30 }, (_, i) => ({
        role: 'user' as const,
        text: `s${i} ${'x'.repeat(900)}`,
      })),
    )!;
    expect(seed).not.toContain('s5 ');
    expect(seed).toContain('s6 ');
    expect(seed.length).toBeLessThan(11_000);
  });

  it('ko‘rsatma: raqam faqat yordamchidan, amal faqat ekranda', () => {
    const text = talkInstruction('uz-latn', {
      name: 'Abbos Ibragimov',
      role: 'korxona rahbari',
      company: 'Chisto',
      memories: [],
    });
    // «Ismimni bilmaydi», «xavfsizlik uchun ko'rsatmaydi» (egasi, 2026-12-25).
    expect(text).toContain('Abbos Ibragimov');
    expect(text).toMatch(/never ask again for a name/);
    expect(text).toContain('ask_cleanet');
    expect(text).toMatch(/Never state a number/);
    expect(text).toMatch(/cannot perform or confirm/);
    // Rad etilganda sabab to'qigan, aytilmagan «bekor qil» yuborgan (2026-12-25).
    expect(text).toMatch(/never invent a condition/);
    expect(text).toMatch(/only when the person clearly asked/);
    // Yozuvda «Tsex», ovozda «sex» (egasi, 2026-12-29).
    expect(text).toMatch(/NEVER pronounce "ts"/);
    // Yangi buyurtma bir xil shaklda uzatiladi (2026-12-27).
    expect(text).toContain(`must start exactly with "${NEW_ORDER_LEAD.uz}"`);
  });
});
