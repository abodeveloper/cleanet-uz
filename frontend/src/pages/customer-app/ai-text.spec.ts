import { describe, expect, it } from 'vitest';
import type { CustomerAppOverview } from '@/modules/customer-app';
import { keepSums, parseAiText, suggestionsFor } from './ai-text';

describe('parseAiText', () => {
  it('server qo‘shgan hisob — alohida blok', () => {
    const text = [
      'Yaxshi, ikkalasini ham olib ketamiz.',
      '',
      'Gilam yuvish — taxminan 270 000 so‘m',
      '2 × 3 + 3 × 4 = 18 m² × 15 000 so‘m',
      'Yakuniy summa buyum o‘lchangandan keyin aniqlanadi.',
    ].join('\n');
    expect(parseAiText(text)).toEqual([
      { kind: 'text', text: 'Yaxshi, ikkalasini ham olib ketamiz.' },
      {
        kind: 'estimate',
        service: 'Gilam yuvish',
        total: '270 000 so‘m',
        rest: ['2 × 3 + 3 × 4 = 18 m² × 15 000 so‘m', 'Yakuniy summa buyum o‘lchangandan keyin aniqlanadi.'],
      },
    ]);
  });

  it('ro‘yxat va qalin belgilar', () => {
    expect(parseAiText('Narxlarimiz:\n• **Gilam** — 15 000 so‘m\n- Ko‘rpa — 40 000 so‘m\nNimani yuvdirmoqchisiz?')).toEqual([
      { kind: 'text', text: 'Narxlarimiz:' },
      { kind: 'list', items: ['Gilam — 15 000 so‘m', 'Ko‘rpa — 40 000 so‘m'] },
      { kind: 'text', text: 'Nimani yuvdirmoqchisiz?' },
    ]);
  });
});

describe('keepSums', () => {
  it('summa bir butun, qolgan bo‘shliqlar o‘z holicha', () => {
    expect(keepSums('1 m² uchun 1 250 000 so‘m, 2 ta')).toBe('1 m² uchun 1\u00a0250\u00a0000\u00a0so‘m, 2 ta');
    expect(keepSums('15 000 сум')).toBe('15\u00a0000\u00a0сум');
    expect(keepSums('12 3456')).toBe('12 3456');
  });
});

describe('suggestionsFor', () => {
  const base = { active: [], account: { debt: 0 }, ordering: true, request: null } as unknown as CustomerAppOverview;
  const keys = (o: CustomerAppOverview) => suggestionsFor(o).map((s) => s.key.split('.').pop());

  it('buyurtmasi va qarzi yo‘q — holat va qarz savoli chiqmaydi', () => {
    expect(keys(base)).toEqual(['estimate', 'pickup', 'services']);
  });

  it('faol buyurtma raqami bilan, qarz bo‘lsa — to‘lov', () => {
    const o = { ...base, active: [{ orderNumber: 12 }], account: { debt: 50_000 } } as unknown as CustomerAppOverview;
    expect(suggestionsFor(o)[0]).toEqual({ key: 'customerApp.chat.suggest.status', vars: { number: 12 } });
    expect(keys(o)).toEqual(['status', 'debt', 'estimate', 'pickup']);
  });
});
