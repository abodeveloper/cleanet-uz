import { botButtons } from '../announcements/announcement-rules';
import { ARTICLE_AI_INSTRUCTION, articleLanguage, cleanSections, parseArticleDraft, readMinutes } from './article-rules';

describe('maqola qoidalari', () => {
  it('bo‘sh qismlar tashlanadi, matn tozalanadi', () => {
    expect(
      cleanSections([{ title: ' A ', text: 'b  c' }, { title: '', text: ' ' }, { photo: 'x' }], (u) => `ok:${u}`),
    ).toEqual([
      { title: 'A', text: 'b c', photo: null },
      { title: '', text: '', photo: 'ok:x' },
    ]);
  });

  it('o‘qish vaqti — kamida bir daqiqa', () => {
    expect(readMinutes({ summary: '', sections: [] })).toBe(1);
    expect(readMinutes({ summary: '', sections: [{ title: '', text: 'so‘z '.repeat(390), photo: null }] })).toBe(3);
  });

  it('AI javobi: JSON o‘qiladi, chala yoki buzilgani — null', () => {
    const ok = { title: 'T', summary: 'S', sections: [{ title: 'a', text: 'b' }, { title: 'c', text: 'd' }] };
    expect(parseArticleDraft('```json\n' + JSON.stringify(ok) + '\n```')).toEqual(ok);
    expect(parseArticleDraft('Kechirasiz')).toBeNull();
    expect(parseArticleDraft('{"title":"T","sections":[{"text":"bitta"}]}')).toBeNull();
    expect(parseArticleDraft('{"title":"T","sections":[null,1,{"text":5}]}')).toBeNull();
    expect(parseArticleDraft('{buzuq}')).toBeNull();
    expect(ARTICLE_AI_INSTRUCTION).toContain('YOZMANG');
  });

  it('AI matnidagi tutuq belgisi mijoz matnlaridagidek', () => {
    const d = parseArticleDraft(`{"title":"Dog'ni o'chirish","sections":[{"text":"Ma'lum bo'ldi"},{"text":"G'ijim"}]}`);
    expect(d?.title).toBe('Dog‘ni o‘chirish');
    expect(d?.sections.map((s) => s.text)).toEqual(['Ma’lum bo‘ldi', 'G‘ijim']);
  });

  it('maqola tili: ruscha mavzu — ruscha, kirill o‘zbekcha — o‘zbekcha', () => {
    expect(articleLanguage('Gilamga choy to‘kilsa', 'ru')).toBe('uz');
    expect(articleLanguage('Чистка дивана', 'uz-latn')).toBe('ru');
    expect(articleLanguage('Гиламга чой тўкилса', 'ru')).toBe('uz');
    expect(articleLanguage('Диван тозалаш', 'uz-cyrl')).toBe('uz');
  });

  it('bot xabari: bitta «O‘qish» tugmasi va voz kechish', () => {
    const rows = botButtons(
      { id: 'A1', button: 'details', serviceId: null, articleId: 'M1' },
      'https://app.cleanet.uz/tg/co',
      'uz',
    );
    expect(rows[0]).toHaveLength(1);
    expect(rows[0][0]).toMatchObject({ text: 'O‘qish', web_app: { url: 'https://app.cleanet.uz/tg/co/articles/M1' } });
    expect(rows[1][0].callback_data).toBe('an:off:A1');
  });
});
