import { describe, expect, it } from 'vitest';
import { historyOf, STOPPED_NOTE } from './ask-history';

describe('modelga beriladigan suhbat', () => {
  it('to‘xtatilgan savol javobsiz qolmaydi', () => {
    expect(
      historyOf([
        { role: 'user', text: 'Bugun nechta buyurtma bor?' },
        { role: 'assistant', text: '', stopped: true },
      ]),
    ).toEqual([
      { role: 'user', text: 'Bugun nechta buyurtma bor?' },
      { role: 'assistant', text: STOPPED_NOTE },
    ]);
  });

  it('yarim aytilgan javob o‘zicha qoladi, xato va bo‘sh xabar kirmaydi', () => {
    expect(
      historyOf([
        { role: 'assistant', text: 'Tsexda 10 ta', stopped: true },
        { role: 'assistant', text: 'Xato', isError: true },
        { role: 'assistant', text: ' ' },
      ]),
    ).toEqual([{ role: 'assistant', text: 'Tsexda 10 ta' }]);
  });

  it('oxirgi 24 tasi, havola nomlari bilan', () => {
    const out = historyOf(
      Array.from({ length: 32 }, (_, i) => ({
        role: 'user' as const,
        text: `s${i}`,
        links: [{ label: `Buyurtma № ${i}` }],
      })),
    );
    expect(out).toHaveLength(24);
    expect(out[0]).toEqual({ role: 'user', text: 's8', refs: ['Buyurtma № 8'] });
  });

  it('uzun javobdan keyingi savol rad etilmaydi', () => {
    const [t] = historyOf([{ role: 'assistant', text: 'x'.repeat(5000) }]);
    expect(t.text).toHaveLength(2000);
  });

  it('karta bosilgani AI ga boradi: «yaratildimi?» shundan javob oladi', () => {
    const turn = (actions: Parameters<typeof historyOf>[0][0]['actions']) =>
      historyOf([{ role: 'assistant', text: 'Karta tayyor', actions }])[0].cards;
    expect(turn([{ state: 'done', note: 'Buyurtma № 45 ochildi' }])).toEqual([
      { state: 'done', text: 'Buyurtma № 45 ochildi' },
    ]);
    expect(turn([{}])).toEqual([{ state: 'pending' }]);
    expect(turn([{ state: 'running' }])).toEqual([{ state: 'pending' }]);
    expect(turn(undefined)).toBeUndefined();
  });
});
