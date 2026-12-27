import { parseWhen, parseWindow, readEither } from './action-when';
import { askText, directCommandOf } from './direct-command';
import {
  EMPTY_DETAILS,
  allPhones,
  fixMissing,
  fixRequestOf,
  lostParts,
  mergeDetails,
  ruleDetails,
  sameDay,
} from './order-intake-rules';

const NOW = new Date('2026-12-25T08:00:00Z'); // Toshkent 13:00, juma
const local = (d?: Date | null) =>
  d ? new Date(d.getTime() + 5 * 3_600_000).toISOString().slice(5, 16) : null;
const at = (text: string, asked = true) =>
  local(parseWindow(text, NOW, asked).window?.at);

describe('odam aytgan vaqt (owner 2026-12-25)', () => {
  it.each([
    ['ertaga obedga soat 1larda haydovchi borsin', '12-26T13:00'],
    ['ertaga obedga soat 1:00 larda', '12-26T13:00'],
    ['ertaga obedga soat 01:00 da', '12-26T13:00'],
    ['ertaga obedda soat birlarda', '12-26T13:00'],
    ['ertaga soat birda', '12-26T13:00'],
    ['ertaga soat o‘n birda', '12-26T11:00'],
    ['ertaga soat bir yarimda', '12-26T13:30'],
    ['ertaga soat 2:30 da', '12-26T14:30'],
    ['ertaga kunduzi 1 da', '12-26T13:00'],
    ['ertaga tushki 1 da', '12-26T13:00'],
    ['ertaga kechqurun 6:30 da', '12-26T18:30'],
    ['ertaga kechki 7 da', '12-26T19:00'],
    ['ertaga ertalab soat 6:00 da', '12-26T06:00'],
    ['ertaga soat 7 larda', '12-26T07:00'],
    ['ertaga soat 8:30 da', '12-26T08:30'],
    ['ertaga kechasi soat 1 da', '12-26T01:00'],
    ['ertaga 01:00 emas 13:00', '12-26T13:00'],
    ['завтра в обед в час', '12-26T13:00'],
    ['завтра к 1:00', '12-26T13:00'],
    ['ertaga soat 14:00 da', '12-26T14:00'],
    ['ertaga soat 12 larda', '12-26T12:00'],
  ])('«%s» → %s', (text, want) => {
    expect(at(text)).toBe(want);
  });

  it('soat aytilmasa — oraliq: obed 13–18, obedgacha 9–13', () => {
    const w = (t: string) => {
      const { window } = parseWindow(t, NOW);
      return [local(window?.at), local(window?.end)];
    };
    expect(w('ertaga obed payti')).toEqual(['12-26T13:00', '12-26T18:00']);
    expect(w('ertaga obedgacha')).toEqual(['12-26T09:00', '12-26T13:00']);
    expect(w('ertaga obeddan keyin')).toEqual(['12-26T13:00', '12-26T18:00']);
    expect(w('ertaga tushlikdan keyin')).toEqual([
      '12-26T13:00',
      '12-26T18:00',
    ]);
  });

  it('eslatma: «1:00» — kunduz, «05:30» esa aynan yozilgani', () => {
    const t = (s: string) => readEither(s, (x) => parseWhen(x, NOW)).when?.time;
    expect(t('ertaga soat 1:00 da eslat')).toBe('13:00');
    expect(t('obedda eslat')).toBe('13:00');
    expect(t('ertaga 05:30 da eslat')).toBe('05:30');
    expect(t('ertaga soat 3 da eslat')).toBe('15:00');
    expect(t('kechqurun 6:30 da eslat')).toBe('18:30');
  });

  it('manzil va boshqa son vaqtga aylanmaydi', () => {
    expect(at('Chilonzor 10 da turadi', false)).toBeNull();
    expect(at('2 ta gilam, 1 ta ko‘rpa', false)).toBeNull();
    expect(parseWindow('Obod mahallasi', NOW).rest).toBe('Obod mahallasi');
  });
});

describe('kartani tuzatish', () => {
  const COMMAND =
    '93lik 522-76-40 raqamiga buyurtma yarat, ertaga obedga soat 1 larda haydovchi borsin';
  const READY = askText({ id: 'create_ready' }, 'uz-latn');
  const FIX_TIME = askText({ id: 'create_fix_time' }, 'uz-latn');
  const card = [
    { role: 'user' as const, text: COMMAND },
    { role: 'assistant' as const, text: READY },
  ];

  it('«93lik», «90 talik» — operator kodi', () => {
    for (const t of [
      COMMAND,
      '93 lik 522 76 40',
      '93-lik 522 76 40',
      '93 522 76 40',
    ]) {
      expect(allPhones(t)).toEqual(['+998935227640']);
    }
    expect(allPhones('90talik 123 45 67')).toEqual(['+998901234567']);
  });

  it.each([
    ["Vaqtni o'zgartir", 'time'],
    ['vaqti noto‘g‘ri', 'time'],
    ['Вақтни ўзгартир', 'time'],
    ['измени время', 'time'],
    ["manzilni o'zgartirish kerak", 'address'],
    ['raqami xato', 'phone'],
    ['xato', 'any'],
  ])('«%s» — qiymat yo‘q, aniq savol (%s), modelga bormaydi', (text, field) => {
    expect(fixMissing(text, NOW)).toBe(field);
    expect(directCommandOf(text, card)?.kind).toBe('create_order');
  });

  it.each([
    "vaqtni 13:00 ga o'zgartirish kerak",
    "vaqtini 13 ga o'zgartir",
    'manzil xato, Chilonzor 5 bo‘lsin',
    'raqami xato, 90 123 45 67',
  ])('«%s» — qiymat bor, savolsiz yangi karta', (text) => {
    expect(fixMissing(text, NOW)).toBeNull();
    expect(directCommandOf(text, card)?.answers).toHaveLength(1);
  });

  it.each(["13:00 ga o'zgartir", '13:00', '13 ga', 'kunduzgi 1 da', 'obedda'])(
    'ikki qadamda: «vaqtni o‘zgartir» → «%s»',
    (text) => {
      const chain = directCommandOf(text, [
        ...card,
        { role: 'user', text: "Vaqtni o'zgartir" },
        { role: 'assistant', text: FIX_TIME },
      ]);
      expect(chain?.command).toBe(COMMAND);
      expect(chain?.answers.map((a) => a.ask)).toEqual([
        'create_ready',
        'create_fix_time',
      ]);
    },
  );

  it('kun aytilmagan tuzatishda oldingi KUN qoladi', () => {
    const first = ruleDetails('indinga soat 10 da', { now: NOW });
    const fix = ruleDetails("vaqtni 13:00 ga o'zgartirish kerak", { now: NOW });
    expect(local(mergeDetails([first, fix], NOW).window?.at)).toBe(
      '12-27T13:00',
    );
    const day = ruleDetails('ertaga 15:00 bo‘lsin', { now: NOW });
    expect(local(mergeDetails([first, day], NOW).window?.at)).toBe(
      '12-26T15:00',
    );
  });

  it('vaqt tuzatilgach manzil tuzatilsa — kun yana saqlanadi', () => {
    const step = (t: string) => ruleDetails(t, { now: NOW });
    const fixes = mergeDetails([
      step("15:00 ga o'zgartirish kerak"),
      step('manzili Yunusobod 7'),
    ]);
    expect(fixes.dayNamed).toBe(false);
    expect(
      local(sameDay(fixes, step('indinga soat 10 da').window, NOW)?.at),
    ).toBe('12-27T15:00');
  });

  it('izohga faqat yo‘qolgan bo‘lak tushadi, butun buyruq emas', () => {
    const text =
      'raqamiga buyurtma yarat, 2 ta gilam, Chilonzor 5. 3-podyezd kodi 77';
    const d = { ...EMPTY_DETAILS, items: '2 ta gilam', address: 'Yunusobod 7' };
    expect(lostParts(text, d, true)).toEqual(['3-podyezd kodi 77']);
    expect(lostParts(text, d, false)).toEqual([
      'Chilonzor 5',
      '3-podyezd kodi 77',
    ]);
  });

  it('boshqa ish tuzatish deb olinmaydi', () => {
    for (const t of [
      '№ 12 vaqtini o‘zgartir',
      'buyurtmani o‘zgartir',
      'bugun nechta buyurtma bor',
      'chiqimni tuzat',
    ]) {
      expect(fixRequestOf(t)).toBeNull();
    }
  });
});
