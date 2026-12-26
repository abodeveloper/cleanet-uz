import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  EXACT_TIME_GRACE_MINUTES,
  describeTimeWindow,
  draftAsWire,
  orderTimeWindow,
  presetForDay,
  requestWhenDraft,
  timeSlotOptions,
  retrievalDayDraft,
  timeWindowDeadline,
  timeWindowDraftError,
  timeWindowDraftOf,
  timeWindowPayload,
  timeWindowState,
  timeWindowStateLabel,
  isOffHoursWindow,
} from './time-window';

const at = (hhmm: string, day = '2026-10-28') => new Date(`${day}T${hhmm}:00+05:00`);
const NOW = at('09:00');
const t = (key: string, p?: Record<string, string | number>) =>
  p ? `${key}(${Object.entries(p).map(([k, v]) => `${k}=${v}`).join(',')})` : key;

const root = resolve(__dirname, '../../../../..');
const read = (p: string) => readFileSync(resolve(root, p), 'utf8');

describe('kelishilgan vaqt oralig‘i (web/mobil)', () => {
  it('forma → server: «kun davomida», «… gacha», oraliq, aniq', () => {
    expect(timeWindowPayload({ kind: 'day', date: '2026-10-29', from: '', to: '' })).toEqual({
      at: at('12:00', '2026-10-29').toISOString(),
      end: null,
      kind: 'day',
    });
    expect(timeWindowPayload({ kind: 'until', date: '2026-10-28', from: '', to: '14:00' })).toEqual({
      at: null,
      end: at('14:00').toISOString(),
      kind: 'until',
    });
    expect(
      timeWindowPayload({ kind: 'range', date: '2026-10-28', from: '14:00', to: '17:00' }),
    ).toEqual({ at: at('14:00').toISOString(), end: at('17:00').toISOString(), kind: 'range' });
    expect(timeWindowPayload(null)).toEqual({ at: null, end: null, kind: null });
    // Xato forma yuborilmaydi.
    expect(timeWindowPayload({ kind: 'range', date: '2026-10-28', from: '17:00', to: '14:00' })).toBeNull();
  });

  it('forma xatolari — odam tushunadigan sabab', () => {
    const d = { date: '2026-10-28', from: '', to: '' };
    expect(timeWindowDraftError({ ...d, kind: 'day' }, NOW)).toBeNull();
    expect(timeWindowDraftError({ ...d, kind: 'exact' }, NOW)).toBe('timeWindow.errors.time');
    expect(timeWindowDraftError({ ...d, kind: 'range', from: '14:00' }, NOW)).toBe('timeWindow.errors.range');
    expect(timeWindowDraftError({ ...d, kind: 'range', from: '14:00', to: '13:00' }, NOW)).toBe(
      'timeWindow.errors.order',
    );
    expect(timeWindowDraftError({ ...d, kind: 'day', date: '2026-10-27' }, NOW)).toBe('timeWindow.errors.past');
  });

  it('saqlangan → forma → saqlangan (aylanma)', () => {
    const wire = { at: at('14:00').toISOString(), end: at('17:00').toISOString(), kind: 'range' as const };
    expect(draftAsWire(timeWindowDraftOf(wire))).toEqual(wire);
    const until = { at: at('00:00').toISOString(), end: at('14:00').toISOString(), kind: 'until' as const };
    expect(timeWindowDraftOf(until)).toEqual({ kind: 'until', date: '2026-10-28', from: '', to: '14:00' });
  });

  it('turi yo‘q eski yozuv — aniq vaqt', () => {
    expect(orderTimeWindow({ pickupScheduledAt: at('10:00').toISOString() }, 'pickup').kind).toBe('exact');
    expect(orderTimeWindow({}, 'delivery')).toEqual({ at: null, end: null, kind: null });
  });

  it('kechikish oraliq OXIRIDAN, aniq vaqtda — muhlat bilan', () => {
    const range = { at: at('14:00').toISOString(), end: at('17:00').toISOString(), kind: 'range' as const };
    expect(timeWindowDeadline(range)).toEqual(at('17:00'));
    expect(timeWindowState(range, at('13:00'))).toBe('later');
    expect(timeWindowState(range, at('14:30'))).toBe('open');
    expect(timeWindowState(range, at('16:30'))).toBe('closing');
    expect(timeWindowState(range, at('17:01'))).toBe('late');
    const exact = { at: at('14:00').toISOString(), end: null, kind: 'exact' as const };
    expect(timeWindowState(exact, at('14:20'))).toBe('closing');
    expect(timeWindowState(exact, at('14:31'))).toBe('late');
    // «Kun davomida» — ertalab kechikkan EMAS (eski xato aynan shu edi).
    const day = draftAsWire({ kind: 'day', date: '2026-10-28', from: '', to: '' })!;
    expect(timeWindowState(day, at('10:00'))).toBe('open');
    expect(timeWindowState(day, at('23:30'))).toBe('closing');
  });

  it('matn mijoz aytganidek', () => {
    const day = draftAsWire({ kind: 'day', date: '2026-10-29', from: '', to: '' })!;
    expect(describeTimeWindow(t, day, NOW)).toBe(
      'timeWindow.full(day=timeWindow.day.tomorrow,clock=timeWindow.clock.day)',
    );
    const label = timeWindowStateLabel(
      t,
      { at: at('14:00').toISOString(), end: at('17:00').toISOString(), kind: 'range' },
      'delivery',
      (m) => `${Math.round(m)}m`,
      at('17:30'),
    );
    expect(label).toEqual({ text: 'tasks.timing.lateDelivery(time=30m)', tone: 'late' });
  });

  it('bot so‘rovi va ombor taxmini — «kun davomida» taklifi', () => {
    expect(requestWhenDraft('tomorrow', at('20:00').toISOString(), NOW)).toEqual({
      kind: 'day',
      date: '2026-10-29',
      from: '',
      to: '',
    });
    expect(requestWhenDraft('today', at('20:00', '2026-10-26').toISOString(), NOW)).toBeNull();
    expect(requestWhenDraft('agree', at('20:00').toISOString(), NOW)).toBeNull();
    // Yozishmada aytilgan aniq kun va soat — ustun; o'tib ketgani — yo'q.
    const said = (on: string, time?: string) =>
      requestWhenDraft('agree', at('20:00').toISOString(), NOW, { on, time });
    expect(said('2099-01-05', '10:00')).toEqual({
      kind: 'exact',
      date: '2099-01-05',
      from: '10:00',
      to: '',
    });
    expect(said('2099-01-05')).toMatchObject({ kind: 'day' });
    expect(said('2020-01-05', '10:00')).toBeNull();
    expect(retrievalDayDraft(at('10:00', '2026-10-20').toISOString(), NOW)?.date).toBe('2026-10-28');
  });

  it('muhlat backend bilan BIR XIL', () => {
    const backend = read('backend/src/common/utils/time-window.util.ts');
    expect(backend).toContain(`EXACT_TIME_GRACE_MINUTES = ${EXACT_TIME_GRACE_MINUTES};`);
  });

  it('olib kelish/yetkazish vaqti kiritiladigan joylar oraliq maydonini ishlatadi', () => {
    for (const file of [
      'frontend/src/pages/CreateOrderPage.tsx',
      'frontend/src/pages/OrderDetailPage.tsx',
      'frontend/src/pages/tasks/OperatorReadyCard.tsx',
      'frontend/src/pages/tasks/WarehouseCards.tsx',
      'frontend/src/components/orders/OrderAdminEditDialog.tsx',
      'mobile/app/orders/new.tsx',
      'mobile/app/ready-orders.tsx',
      'mobile/app/warehouse.tsx',
    ]) {
      const src = read(file);
      expect(src, file).toContain('<TimeWindowField');
      // Xom soat maydoni qaytib kelmasin — operator yana tasodifiy soat yozardi.
      expect(src, file).not.toMatch(/(pickup|delivery)ScheduledAt\b[^\n]*\n?[^\n]*datetime-local/);
    }
  });
});

describe('soat tanlovi — 15 daqiqa qadam, o\'tgan vaqt yo\'q', () => {
  const now = at('14:07');
  const today = '2026-10-28';

  it('ro\'yxat faqat 15 daqiqalik qadamlar', () => {
    const slots = timeSlotOptions('2026-10-29', 'start', { now });
    expect(slots).toHaveLength(96);
    expect(slots.slice(72, 75)).toEqual(['18:00', '18:15', '18:30']);
  });

  it('bugun o\'tib ketgan soat ro\'yxatda yo\'q', () => {
    expect(timeSlotOptions(today, 'start', { now })[0]).toBe('14:00');
    expect(timeSlotOptions(today, 'end', { now })[0]).toBe('14:15');
    expect(timeSlotOptions(today, 'end', { now, after: '16:00' })[0]).toBe('16:15');
  });

  it('eski qadamsiz qiymat ko\'rinadi, lekin xato beradi', () => {
    expect(timeSlotOptions('2026-10-29', 'start', { now, current: '18:12' })).toContain('18:12');
    expect(
      timeWindowDraftError({ kind: 'range', date: '2026-10-29', from: '18:12', to: '20:12' }, now),
    ).toBe('timeWindow.errors.step');
  });

  it('bugun o\'tib ketgan vaqt / oraliq rad etiladi', () => {
    const err = (d: Partial<Parameters<typeof timeWindowDraftError>[0]>) =>
      timeWindowDraftError({ kind: 'exact', date: today, from: '', to: '', ...d }, now);
    expect(err({ kind: 'exact', from: '13:45' })).toBe('timeWindow.errors.pastTime');
    expect(err({ kind: 'exact', from: '14:00' })).toBeNull();
    expect(err({ kind: 'until', to: '14:00' })).toBe('timeWindow.errors.pastTime');
    expect(err({ kind: 'range', from: '09:00', to: '13:00' })).toBe('timeWindow.errors.pastTime');
    expect(err({ kind: 'range', from: '14:00', to: '17:00' })).toBeNull();
    expect(err({ kind: 'day' })).toBeNull();
  });

  it('tez oraliq bugun kesiladi yoki o\'chadi', () => {
    expect(presetForDay({ from: '09:00', to: '13:00' }, today, now)).toBeNull();
    expect(presetForDay({ from: '13:00', to: '18:00' }, today, now)).toEqual({
      from: '14:00',
      to: '18:00',
    });
    expect(presetForDay({ from: '09:00', to: '13:00' }, '2026-10-29', now)).toEqual({
      from: '09:00',
      to: '13:00',
    });
  });

  it('saqlash (payload) vaqtga bog\'liq emas', () => {
    expect(
      timeWindowPayload({ kind: 'exact', date: '2020-01-01', from: '10:00', to: '' }),
    ).not.toBeNull();
  });
});

it('soat maydonlari erkin kiritish emas — qadamli ro\'yxat', () => {
  for (const f of [
    '../../../components/orders/TimeWindowField.tsx',
    '../../../../../mobile/src/features/orders/TimeWindowField.tsx',
  ]) {
    const src = readFileSync(resolve(__dirname, f), 'utf8');
    expect(src).toContain('timeSlotOptions(');
    expect(src).not.toMatch(/type="time"|<TimeField/);
  }
});

describe('kechki oraliq', () => {
  const draft = { kind: 'range' as const, date: '2026-11-02', from: '22:00', to: '01:00' };

  it('yarim tundan o‘tadi va oxiri ertangi kun', () => {
    const p = timeWindowPayload(draft);
    expect(p?.end).toBe(new Date('2026-11-03T01:00:00+05:00').toISOString());
  });

  it('kunduzgi teskari oraliq hamon xato', () => {
    expect(timeWindowPayload({ ...draft, from: '10:00', to: '09:00' })).toBeNull();
  });

  it('kechki oraliq oxiri ro‘yxatda', () => {
    const now = new Date('2026-10-01T10:00:00+05:00');
    expect(timeSlotOptions('2026-11-02', 'end', { now, after: '22:00' })).toContain('01:00');
    expect(timeSlotOptions('2026-11-02', 'end', { now, after: '10:00' })).not.toContain('01:00');
  });

  it('kechki buyurtma belgisi', () => {
    const at = new Date('2026-11-02T22:00:00+05:00').toISOString();
    const early = new Date('2026-11-02T06:00:00+05:00').toISOString();
    expect(isOffHoursWindow({ at, end: null, kind: 'exact' }, '08:00', '21:00')).toBe(true);
    expect(isOffHoursWindow({ at: early, end: null, kind: 'exact' }, '08:00', '21:00')).toBe(true);
    expect(isOffHoursWindow({ at, end: null, kind: 'day' }, '08:00', '21:00')).toBe(false);
    expect(isOffHoursWindow({ at, end: null, kind: 'exact' }, '08:00', '23:00')).toBe(false);
  });
});
