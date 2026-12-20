import { describe, expect, it } from 'vitest';
import { uzLatn } from '@/i18n/locales/uz-latn';
import type { LineSignal, OrderSignal, WorkshopOrderRow } from './api/operations.api';
import { cellBadge, lineSignalRow, orderSignalRow } from './workshop-attention';

/** Haqiqiy matn: kalit yoki o'rin yetishmasa shu yerda ko'rinadi. */
const t = (key: string, params: Record<string, string | number> = {}) => {
  const text = key.split('.').reduce<unknown>((o, k) => (o as Record<string, unknown>)?.[k], uzLatn);
  if (typeof text !== 'string') throw new Error(`kalit yo‘q: ${key}`);
  return text.replace(/\{\{(\w+)\}\}/g, (_, k: string) => String(params[k] ?? `{{${k}}}`));
};

const waiting: LineSignal = {
  type: 'waiting',
  job: 'work',
  workName: 'Dazmol',
  stepKey: 'work:dazmol',
  kindName: 'Parda',
  count: 3,
  oldestMinutes: 190,
  usualMinutes: 50,
  staff: { absent: ['Zulfiya Karimova'], busy: [{ name: 'Umid Qodirov', doing: 'wash', workName: null }], free: [] },
};

describe('bo‘lim signali matni', () => {
  it('nima, qancha, nega va kim', () => {
    const row = lineSignalRow(waiting, 'nozik', true, t);
    expect(row.title).toBe('3 ta parda dazmolni kutib qoldi');
    expect(row.detail).toBe(
      'Eng uzog‘i 3 soat 10 daqiqadan beri, odatda 50 daqiqa. Zulfiya Karimova hozir ishda yo‘q, Umid Qodirov yuvishda band',
    );
    expect(row.action).toEqual({ label: 'Xodim tayinlash', to: '/workshop/line/nozik/work%3Adazmol' });
    // Tayinlay olmaydigan odamga tayinlash tugmasi va'da qilinmaydi.
    expect(lineSignalRow(waiting, 'nozik', false, t).action.label).toBe('Navbatni ochish');
  });

  it('tarix bo‘lmasa «odatda» deyilmaydi', () => {
    const row = lineSignalRow(
      { type: 'active', job: 'wash', workName: null, stepKey: 'wash', kindName: 'Yostiq', shortId: '151-2', orderId: 'o1', minutes: 130, usualMinutes: null, workers: ['Umid Qodirov'] },
      'nozik',
      true,
      t,
    );
    expect(`${row.title} ${row.detail}`).not.toContain('odatda');
    expect(row.detail).toBe('2 soat 10 daqiqa bo‘ldi. Umid Qodirov yuvyapti');
  });

  it('hamma tur signalda bo‘sh o‘rin qolmaydi', () => {
    const jobs = (['wash', 'pack', 'dry', 'work'] as const).flatMap((job): LineSignal[] => [
      { ...waiting, job },
      { type: 'active', job, workName: 'Dazmol', stepKey: 'wash', kindName: 'Parda', shortId: '1', orderId: 'o', minutes: 100, usualMinutes: 40, workers: ['A'] },
    ]);
    const rest: LineSignal[] = [
      { type: 'unheld', job: 'wash', shortIds: ['1', '2', '3', '4'] },
      { type: 'inactive', job: 'pack', worker: 'A', reason: 'blocked', count: 2 },
      { type: 'inactive', job: 'pack', worker: 'A', reason: 'no_access', count: 2 },
    ];
    for (const signal of [...jobs, ...rest]) {
      const row = lineSignalRow(signal, 'l', true, t);
      expect(`${row.title}${row.detail}${row.action.label}`).not.toContain('{{');
    }
  });
});

describe('buyurtma signali matni', () => {
  const order = (signal: OrderSignal): WorkshopOrderRow => ({
    orderId: 'o1',
    orderNumber: 148,
    customerName: 'Dilnoza',
    orderType: 'standard',
    isUrgent: false,
    deadlineAt: null,
    urgency: null,
    partial: true,
    lineCount: 2,
    cells: [],
    signal,
  });
  const now = Date.parse('2026-12-20T10:00:00Z');
  const opts = { canSplit: true, date: () => 'Bugun 18:00', now };
  const partial = (waitingKind: string): OrderSignal => ({
    type: 'partial',
    ready: [{ kindName: 'Gilam', count: 2 }],
    readySince: '2026-12-19T09:00:00Z',
    waiting: [{ kindName: waitingKind, count: 1, step: 'after_work', workName: 'Dazmol' }],
    overdue: false,
  });

  it('tayyori kutyapti: alohida yetkazish tugmasi', () => {
    const row = orderSignalRow(order(partial('Parda')), opts, t)!;
    expect(row.title).toBe('№\u00a0148: gilam tayyor, parda ushlab turibdi');
    expect(row.detail).toBe('2 ta gilam 1 kun 1 soatdan beri tayyor. 1 ta parda: dazmol kutyapti');
    expect(row.action).toEqual({ label: 'Tayyorini yetkazish', to: '/orders/o1?split=1' });
    expect(orderSignalRow(order(partial('Parda')), { ...opts, canSplit: false }, t)!.action.to).toBe('/orders/o1');
    expect(orderSignalRow(order(partial('Gilam')), opts, t)!.title).toContain('bir qismi tayyor');
  });

  it('ulgurmasligi mumkin', () => {
    const row = orderSignalRow(
      order({ type: 'risk', deadline: '', kindName: 'Gilam', step: 'wash_queue', workName: null, readyAt: '2026-12-20T14:00:00Z' }),
      opts,
      t,
    )!;
    expect(row.title).toBe('№\u00a0148 bugun 18:00 gacha ulgurmasligi mumkin');
    expect(row.detail).toBe('Gilam: yuvish navbatida. Eng ertasi bilan bugun 18:00 da tayyor bo‘ladi');
  });
});

it('katak belgisi: tayyor — yashil, kechikkani — sariq, ishda — ko‘k', () => {
  const status = (s: string) => s;
  const step = { type: 'step', step: 'after_work', workName: 'Dazmol', started: false, late: true } as const;
  expect(cellBadge({ type: 'ready', place: 'A2' }, status, t)).toEqual({ text: 'Tayyor, javonda A2', tone: 'success' });
  expect(cellBadge(step, status, t)).toEqual({ text: 'Dazmol kutyapti', tone: 'warning' });
  expect(cellBadge({ ...step, step: 'washing', late: false }, status, t).tone).toBe('blue');
  expect(cellBadge({ type: 'status', status: 'pending_intake' }, status, t)).toEqual({ text: 'pending_intake', tone: 'muted' });
});
