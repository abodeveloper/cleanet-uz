import {
  businessDateKey,
  businessTime,
} from '../../../common/utils/business-time.util';
import { isActionRequest } from './assistant-actions';
import { parseComplaintClose, parseOrderChange } from './order-change-rules';

const NOW = new Date('2026-12-24T07:00:00Z'); // Toshkent 12:00
const change = (q: string) => parseOrderChange(q, NOW);

describe('muddat va tur', () => {
  it.each([
    ['№ 12 muddatini 28-dekabrga sur', 'day', '2026-12-28 00:00'],
    ['№ 12 ning muddatini ertaga ko‘chir', 'day', '2026-12-25 00:00'],
    ['№ 12 муддатини эртага кўчир', 'day', '2026-12-25 00:00'],
    ['перенеси срок заказа № 12 на 28 декабря', 'day', '2026-12-28 00:00'],
    [
      '№ 12 tayyor bo‘lish muddatini ertaga soat 15 ga qo‘y',
      'exact',
      '2026-12-25 15:00',
    ],
  ])('«%s»', (q, kind, at) => {
    const r = change(q);
    if (r?.kind !== 'deadline') throw new Error('muddat emas');
    expect(r.window?.kind).toBe(kind);
    expect(
      `${businessDateKey(r.window!.at)} ${businessTime(r.window!.at)}`,
    ).toBe(at);
    expect(isActionRequest(q)).toBe(true);
  });

  it('sana aytilmasa — so‘raladi, taxmin qilinmaydi', () => {
    expect(change('№ 12 muddatini uzaytir')).toMatchObject({ window: null });
  });

  it.each([
    ['№ 12 ni tezkor qil', 'express'],
    ['№ 12 ни тезкорга ўтказ', 'express'],
    ['№ 12 ni oddiyga o‘tkaz', 'standard'],
    ['№ 12 dan tezkorlikni olib tashla', 'standard'],
  ])('«%s» — %s', (q, to) => {
    expect(change(q)).toEqual({ kind: 'type', to });
    expect(isActionRequest(q)).toBe(true);
  });

  it.each([
    '№ 12 qachon tezkor qilingan',
    '№ 12 muddati qachon',
    '№ 12 ni shoshilinch qil',
    '№ 12 ni ertaga soat 15 ga ko‘chir',
    'Alining qarz muddatini ertaga sur',
    '№ 12 izohiga yoz: tezkor qil',
  ])('«%s» — boshqa narsa', (q) => {
    expect(change(q)).toBeNull();
  });
});

describe('shikoyatni yopish', () => {
  it.each([
    ['№ 5 shikoyatini yop: qayta yuvib berdik', 'rewash', 'qayta yuvib berdik'],
    ['№ 5 shikoyati hal bo‘ldi, chegirma berdik', 'discount', null],
    ['№ 5 шикоятини ёп: узр сўрадик', 'apology', 'узр сўрадик'],
    ['закрой жалобу по № 5: необоснованная', 'unfounded', 'необоснованная'],
    ['№ 5 shikoyatini yop', null, null],
  ])('«%s»', (q, resolution, note) => {
    expect(parseComplaintClose(q)).toEqual({ resolution, note });
  });

  it.each(['№ 5 shikoyati yopilganmi', '№ 5 shikoyati nima', '№ 5 ni yop'])(
    '«%s» — buyruq emas',
    (q) => expect(parseComplaintClose(q)).toBeNull(),
  );
});
