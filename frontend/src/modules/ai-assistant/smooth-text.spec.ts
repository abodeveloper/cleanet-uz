import { describe, expect, it } from 'vitest';
import {
  closeOpenMarkdown,
  continueFrom,
  revealStep,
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
