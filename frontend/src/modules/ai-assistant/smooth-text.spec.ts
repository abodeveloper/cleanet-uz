import { describe, expect, it } from 'vitest';
import {
  closeOpenMarkdown,
  continueFrom,
  liveRichUi,
  revealLimit,
  revealStep,
  settledAt,
  visibleAnswer,
} from './smooth-text';

describe('javobni tekis ochish', () => {
  it('kam qolganda sekin, ko‘p qolganda tez — lekin oshib ketmaydi', () => {
    const text = 'a'.repeat(300);
    expect(revealStep(0, text)).toBe(30);
    expect(revealStep(298, text)).toBe(300);
    expect(revealStep(299, text)).toBe(300);
    expect(revealStep(300, text)).toBe(300);
    expect(revealStep(0, 'abc')).toBe(2);
  });

  it('emoji yarmidan kesilmaydi', () => {
    const text = 'a😀bcdef';
    expect(revealStep(0, text)).toBe(3);
  });
});

describe('yarim markdown', () => {
  it('ochiq qalin matn vaqtincha yopiladi', () => {
    expect(closeOpenMarkdown('**Qarzdor')).toBe('**Qarzdor**');
    expect(closeOpenMarkdown('**Qarzdorlar** sahifa')).toBe('**Qarzdorlar** sahifa');
  });

  it('oxiridagi chala yulduzcha va bo‘sh qalin ko‘rinmaydi', () => {
    expect(closeOpenMarkdown('Sahifa *')).toBe('Sahifa ');
    expect(closeOpenMarkdown('Sahifa **')).toBe('Sahifa ');
    expect(closeOpenMarkdown('**Bu** va *')).toBe('**Bu** va ');
  });
});

describe('oqimdan yakuniy javobga o‘tish', () => {
  it('yakuniy javob ko‘rsatilgan qismdan davom etadi', () => {
    expect(continueFrom('Salom dunyo', 'Salom dunyo', 6)).toBe(6);
  });

  it('server matnni biroz tuzatgan (kod → nom) — umumiy boshidan, qayta yozilmaydi', () => {
    const streamed = '#2 — sexga qabul kutilmoqda (pending_intake). Mijoz';
    const final = '#2 — sexga qabul kutilmoqda. Mijoz Sardor';
    expect(continueFrom(final, streamed, streamed.length)).toBe(
      '#2 — sexga qabul kutilmoqda'.length,
    );
  });

  it('model qaytadan yozgan bo‘lsa — boshidan', () => {
    expect(continueFrom('Boshqa javob', 'Salom', 5)).toBe(0);
    expect(continueFrom('Salom', '', 0)).toBe(0);
  });
});

describe('yakuniy matn oqimdagidan biroz farq qilsa', () => {
  it('to‘liq ochilgani to‘liq qoladi, ochilmagan qismi saqlanadi', () => {
    expect(settledAt(90, 100, 100)).toBe(90);
    expect(settledAt(90, 100, 70)).toBe(60);
    expect(settledAt(120, 100, 100)).toBe(120);
    expect(settledAt(10, 100, 40)).toBe(0);
  });
});

describe('taklif savollar belgisi oqimda ko‘rinmaydi', () => {
  it('belgidan keyingisi yashiriladi', () => {
    expect(visibleAnswer('Javob.\n\n[[savollar]]\n- Kim?')).toBe('Javob.');
    expect(visibleAnswer('Javob.\n[[sav')).toBe('Javob.');
  });

  it('oxirida yarim kelgan «[» ham chiqmaydi, oddiy matn tegilmaydi', () => {
    expect(visibleAnswer('Javob.\n[')).toBe('Javob.\n');
    expect(visibleAnswer('Narx [taxminan] 10 000')).toBe('Narx [taxminan] 10 000');
  });
});

describe('vizual blok oqimda', () => {
  const RAW = 'Tushum yaxshi.\n\n```openui\nroot = Stack([c])\n```\n\nSabab: dam olish kuni.';

  it('joyi ko‘rinadigan matndagi o‘rni bilan bir xil', () => {
    const at = 'Tushum yaxshi.'.length;
    for (let n = RAW.indexOf('```openui') + 9; n <= RAW.length; n += 1) {
      const part = RAW.slice(0, n);
      expect(liveRichUi(part)?.at).toBe(at);
      expect(visibleAnswer(part).slice(0, at)).toBe('Tushum yaxshi.');
    }
    expect(liveRichUi(RAW)?.source.trim()).toBe('root = Stack([c])');
    expect(liveRichUi('Tushum yaxshi.')).toBeNull();
  });

  it('chizilmagan blokdan keyingi matn kutadi, chizilgach ochiladi', () => {
    expect(revealLimit(5, 100, 14)).toBe(14);
    expect(revealLimit(14, 100, 14)).toBe(14);
    expect(revealLimit(14, 100, null)).toBe(100);
  });

  it('blok oxirida kelsa ochilgan matn ortga qaytmaydi', () => {
    expect(revealLimit(100, 100, 60)).toBe(100);
  });
});
