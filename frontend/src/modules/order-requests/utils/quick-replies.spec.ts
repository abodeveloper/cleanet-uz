import { describe, expect, it } from 'vitest';
import {
  customerLang,
  fillQuickReply,
  QUICK_REPLY_SAMPLES,
  searchQuickReplies,
  sortByUse,
} from './quick-replies';

const vars = { company: 'Toza Gilam', phone: '+998 90 123 45 67', hours: { uz: 'Du–Sha · 09:00–18:00', ru: 'Пн–Сб · 09:00–18:00' } };
const r = { id: 'a', title: 'Salom', text: 'Assalomu alaykum, {ism}! {korxona} · {ish vaqti}', textRu: 'Здравствуйте, {ism}! {ish vaqti}' };

describe('tez javoblar', () => {
  it('so‘zlar to‘ldiriladi, mijoz tilida', () => {
    expect(fillQuickReply(r, { lang: 'uz', name: 'Ali', vars })).toBe(
      'Assalomu alaykum, Ali! Toza Gilam · Du–Sha · 09:00–18:00',
    );
    expect(fillQuickReply(r, { lang: 'ru', name: 'Ali', vars })).toBe(
      'Здравствуйте, Ali! Пн–Сб · 09:00–18:00',
    );
  });

  it('ism noma‘lum — vergul bilan tushadi; kiritilmagan qiymat qoladi', () => {
    expect(fillQuickReply(r, { lang: 'uz', name: null, vars: { ...vars, hours: null } })).toBe(
      'Assalomu alaykum! Toza Gilam · {ish vaqti}',
    );
  });

  it('ruscha matn yo‘q — o‘zbekchasi', () => {
    expect(fillQuickReply({ ...r, textRu: '' }, { lang: 'ru', name: 'Ali', vars })).toContain('Assalomu');
  });

  it('til: rus, o‘zbek kirili, lotin', () => {
    expect(customerLang('Сколько стоит?')).toBe('ru');
    expect(customerLang('Қанча туради?')).toBe('uz');
    expect(customerLang('Necha pul?')).toBe('uz');
  });

  it('ko‘p ishlatilgani birinchi, qidiruv nomi va matni bo‘yicha', () => {
    const items = [r, { id: 'b', title: 'Narx', text: 'narx' }];
    expect(sortByUse(items, { b: 3 }).map((x) => x.id)).toEqual(['b', 'a']);
    expect(searchQuickReplies(items, 'nar').map((x) => x.id)).toEqual(['b']);
  });

  it('namunalarda narx va muddat va’dasi yo‘q', () => {
    for (const s of QUICK_REPLY_SAMPLES) {
      expect(s.text).not.toMatch(/\d/);
      expect(s.textRu ?? '').not.toMatch(/\d/);
    }
  });
});
