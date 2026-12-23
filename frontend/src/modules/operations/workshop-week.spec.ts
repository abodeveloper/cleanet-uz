import { describe, expect, it } from 'vitest';
import { uzLatn } from '@/i18n/locales/uz-latn';
import type { ForecastLine, LateReasonRow, WorkshopForecast, WorkshopWeek } from './api/operations.api';
import {
  forecastCalmText,
  forecastProgress,
  forecastWarningText,
  lateOrderText,
  lateReasonText,
  onTimePercent,
  weekVerdict,
} from './workshop-week';

const t = (key: string, params: Record<string, string | number> = {}) => {
  const text = key.split('.').reduce<unknown>((o, k) => (o as Record<string, unknown>)?.[k], uzLatn);
  expect(typeof text, key).toBe('string');
  return (text as string).replace(/\{\{(\w+)\}\}/g, (_, k: string) => {
    expect(params[k], `${key}: ${k}`).toBeDefined();
    return String(params[k]);
  });
};

describe('keyingi kunlar', () => {
  const line = (over: Partial<ForecastLine> = {}): ForecastLine => ({
    id: 'a',
    name: 'Rotor',
    usual: 6,
    daysKnown: 10,
    counts: [4, 8, 5, 3],
    warning: { day: 1, count: 8, excess: 2, kindName: 'Gilam', advice: 'today' },
    ...over,
  });
  const opts = { lineName: 'Rotor', day: 'Ertaga', tomorrow: true };

  it('keyingi kunlar bo‘sh, bugun ortiqcha — «hammasi joyida» deyilmaydi', () => {
    const of = (counts: number[]) => forecastCalmText({ lines: [line({ counts, warning: null })] } as WorkshopForecast, t);
    expect(of([4, 6, 5, 3])).toEqual({ text: 'Keyingi kunlarda ish odatdagidan oshmaydi', calm: true });
    expect(of([22, 6, 5, 0]).calm).toBe(false);
    expect(of([22, 6, 5, 0]).text).toContain('Bugun odatdagidan 16 ta ko‘p');
  });

  it('maketdagi gap', () => {
    expect(forecastWarningText(line(), opts, t)).toEqual({
      title: 'Ertaga Rotorda 8 ta gilam tayyor bo‘lishi kerak, odatda kuniga 6 ta chiqadi',
      detail: 'Bugun ish kamroq. Ertangi gilamlardan 2 tasi bugun tugatilsa, odatdagi tezlikda hammasi ulguradi.',
    });
  });

  it('turlar aralash, bo‘lim bitta, keyingi ish kuni ertaga emas', () => {
    const text = forecastWarningText(
      line({ warning: { ...line().warning!, kindName: null } }),
      { lineName: null, day: '28-dekabr kuni', tomorrow: false },
      t,
    )!;
    expect(text.title).toBe('28-dekabr kuni 8 ta buyum tayyor bo‘lishi kerak, odatda kuniga 6 ta chiqadi');
    expect(text.detail).toContain('Shu kungi buyumlardan 2 tasi');
  });

  it('hamma maslahat matni bor; ogohlantirish yo‘q bo‘lsa — null', () => {
    for (const advice of ['earlier', 'full', 'start'] as const) {
      expect(forecastWarningText(line({ warning: { ...line().warning!, advice } }), opts, t)?.detail).toContain('2 tasi');
    }
    expect(forecastWarningText(line({ warning: null }), opts, t)).toBeNull();
  });

  it('tarix kam: necha kun qolgani, bittasida yetarli bo‘lsa jadval chiqadi', () => {
    const base = { days: [], tomorrow: true, minDays: 10 };
    const thin = line({ usual: null, daysKnown: 6, warning: null });
    expect(forecastProgress({ ...base, lines: [thin, { ...thin, daysKnown: 2 }] })).toEqual({ known: 6, left: 4 });
    expect(forecastProgress({ ...base, lines: [thin, line()] })).toBeNull();
  });
});

describe('hafta yakuni', () => {
  const week = (flow: Partial<WorkshopWeek['flow']>, onTime: [number, number][]) =>
    ({
      flow: { days: [], before: 29, after: 37, arrived: 62, finished: 54, removed: 0, ...flow },
      onTime: onTime.map(([total, n]) => ({ week: '', to: '', total, onTime: n })),
    }) as unknown as WorkshopWeek;

  it('maketdagi gap', () => {
    expect(weekVerdict(week({}, [[25, 19], [33, 27]]), 'O‘tgan hafta', t)).toEqual({
      title: 'O‘tgan hafta 8 ta buyum to‘planib qoldi',
      text: '62 ta buyum keldi, 54 tasi tayyor bo‘ldi. Buyurtmalarning 82 foizi vaqtida tayyor bo‘ldi, undan oldingi haftada 76 foiz edi.',
    });
  });

  it('kamaygan, teng, bo‘sh hafta', () => {
    expect(weekVerdict(week({ after: 20 }, []), 'Bu hafta', t).title).toBe('Bu hafta to‘planib qolgan ish 9 taga kamaydi');
    expect(weekVerdict(week({ after: 29 }, []), 'Bu hafta', t).title).toBe('Bu hafta ish to‘planib qolmadi');
    expect(weekVerdict(week({ arrived: 0, finished: 0, after: 29 }, [[0, 0]]), 'Bu hafta', t)).toEqual({
      title: 'Bu hafta tsexda ish bo‘lmagan',
      text: '',
    });
  });

  it('solishtiradigan hafta bo‘lmasa solishtirilmaydi; bekor qilingani aytiladi', () => {
    const { text } = weekVerdict(week({ removed: 2 }, [[0, 0], [10, 10]]), 'Bu hafta', t);
    expect(text).toContain('2 tasi bekor qilingan yoki yo‘qolgan.');
    expect(text).toContain('100 foizi vaqtida tayyor bo‘ldi.');
    expect(text).not.toContain('oldingi haftada');
  });

  it('bittasi kechiksa 100 foiz emas', () => {
    expect(onTimePercent({ total: 400, onTime: 399 })).toBe(99);
    expect(onTimePercent({ total: 0, onTime: 0 })).toBeNull();
  });
});

describe('nega kechikdi', () => {
  const row = (over: Partial<LateReasonRow>, orders = 1): LateReasonRow => ({
    type: 'wait',
    job: 'pack',
    workName: null,
    kindName: 'Gilam',
    minutes: 540,
    usual: 120,
    orders: Array.from({ length: orders }, () => ({
      orderId: '1',
      orderNumber: '396',
      customerName: 'Rustam',
      lateMinutes: 300,
      open: false,
      kindName: 'Gilam',
      shortId: '396-2',
      minutes: 540,
    })),
    ...over,
  });

  it('maketdagi gaplar', () => {
    expect(lateReasonText(row({}, 3), t)).toEqual({
      title: 'Qadoqlash navbatida turib qolgan',
      detail: 'O‘rtacha 9 soat kutgan, odatda 2 soat',
    });
    expect(lateReasonText(row({ type: 'short', job: null, minutes: 1440, usual: 2880 }), t)).toEqual({
      title: 'Muddat qisqa berilgan',
      detail: '1 kun berilgan, gilam uchun odatda 2 kun ketadi',
    });
    expect(lateOrderText(row({}), row({}).orders[0]!, t)).toEqual({
      item: 'Gilam 396-2 navbatda 9 soat turgan',
      late: '5 soat kechikdi',
    });
  });

  it('har sababning matni bor, odatdagisi noma’lum bo‘lsa aytilmaydi', () => {
    const jobs = ['wash', 'pack', 'work'] as const;
    for (const n of [1, 2]) {
      for (const job of jobs) {
        for (const type of ['wait', 'slow'] as const) {
          const text = lateReasonText(row({ type, job, workName: 'Dazmol', usual: null }, n), t);
          expect(text.detail).not.toContain('odatda');
        }
      }
      lateReasonText(row({ job: 'dry', usual: null }, n), t);
      lateReasonText(row({ type: 'short', job: null }, n), t);
      for (const type of ['arrived_late', 'rewash', 'unknown'] as const) {
        lateReasonText(row({ type, job: null, minutes: null, usual: null }, n), t);
      }
    }
    const plain = { ...row({}).orders[0]!, kindName: null, shortId: null, minutes: null, open: true };
    expect(lateOrderText({ type: 'unknown', job: null }, plain, t)).toEqual({
      item: null,
      late: '5 soat kechikdi, hali tayyor emas',
    });
  });
});
