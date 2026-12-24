import { describe, expect, it } from 'vitest';
import { createVad, stepSpeech } from './step-talk';

/** Ketma-ketlikni 50 ms qadam bilan beradi, hodisalar vaqti bilan. */
function run(parts: Array<[level: number, ms: number]>) {
  const vad = createVad();
  const out: string[] = [];
  let now = 1000;
  for (const [level, ms] of parts)
    for (let t = 0; t < ms; t += 50) {
      const e = vad.feed(level, now);
      if (e) out.push(`${e}@${now - 1000}`);
      now += 50;
    }
  return out;
}
const names = (x: string[]) => x.map((e) => e.split('@')[0]);

describe('zaxira suhbat: gapni jimlikdan ajratish', () => {
  it('gap boshlanadi va bir soniya jimlikdan keyin tugaydi', () => {
    expect(names(run([[0.01, 500], [0.4, 1500], [0.01, 1500]]))).toEqual(['start', 'end']);
  });
  it('taqillash — gap emas; o‘ylab to‘xtash gapni kesmaydi', () => {
    expect(run([[0.01, 500], [0.6, 100], [0.01, 2000]])).toEqual([]);
    expect(
      names(run([[0.01, 500], [0.4, 800], [0.01, 700], [0.4, 800], [0.01, 1500]])),
    ).toEqual(['start', 'end']);
  });
  it('tsex shovqini: mashina tovushi gap deb olinmaydi, ustidan aytilgani — olinadi', () => {
    expect(run([[0.05, 6000]])).toEqual([]);
    expect(names(run([[0.05, 6000], [0.35, 1500], [0.05, 1500]]))).toEqual(['start', 'end']);
  });
  it('juda uzun gap ham tugatiladi', () => {
    expect(names(run([[0.01, 500], [0.4, 46_000]])).slice(0, 2)).toEqual(['start', 'end']);
  });
});

describe('zaxira suhbat: ovozda aytiladigani', () => {
  const p = { card: 'Tugmani bosing.', more: 'Qolgani ekranda.', failed: 'x' };
  it('faqat birinchi xulosa, qolgani ekranda', () => {
    const text = 'Bugun 10 ta buyurtma kechikkan.\n\n- № 1: 9 kun, yuvish navbatida\n- № 2: 7 kun, yuvilmoqda';
    expect(stepSpeech(text, false, p)).toBe('Bugun 10 ta buyurtma kechikkan. Qolgani ekranda.');
    expect(stepSpeech('Qarz yo‘q.', false, p)).toBe('Qarz yo‘q.');
  });
  it('karta bo‘lsa — tugma aytiladi, jadval belgisi o‘qilmaydi', () => {
    expect(stepSpeech('Karta tayyor.\n(the table is on the screen)', true, p)).toBe(
      'Karta tayyor. Tugmani bosing.',
    );
  });
  it('uzun birinchi gap so‘z o‘rtasida kesilmaydi', () => {
    const said = stepSpeech(`${'Bu yaxshi gap edi. '.repeat(40)}`, false, p);
    expect(said.length).toBeLessThan(350);
    expect(said).toMatch(/edi\. Qolgani ekranda\.$/);
  });
});
