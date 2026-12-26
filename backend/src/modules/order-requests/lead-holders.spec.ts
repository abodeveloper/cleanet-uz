import { HOLDERS_SHOWN, leadHolders, type OpenLeadRow } from './lead-overview';
import { operatorDays } from './operator-day.service';

const row = (id: string, over: Partial<OpenLeadRow> = {}): OpenLeadRow => ({
  id,
  owner_id: null,
  name: `Mijoz ${id}`,
  username: null,
  phone: null,
  grp: 'working',
  waiting_since: null,
  callback_at: null,
  ...over,
});

describe('ochiq murojaatlar kimda', () => {
  it('AI, hech kim olmagani, keyin xodimlar; yagonasi to‘g‘ridan-to‘g‘ri ochiladi', () => {
    const out = leadHolders([
      row('1', { owner_id: 'a' }),
      row('2', { grp: 'ai' }),
      row('3', { grp: 'waiting' }),
      row('4', { owner_id: 'b' }),
      row('5', { owner_id: 'b', grp: 'due' }),
    ]);
    expect(out).toMatchObject({ open: 5, need: 2, morePeople: 0 });
    expect(
      out.holders.map((h) => [h.kind, h.ownerId, h.open, h.onlyId]),
    ).toEqual([
      ['ai', null, 1, '2'],
      ['nobody', null, 1, '3'],
      ['person', 'b', 2, null],
      ['person', 'a', 1, '1'],
    ]);
  });

  it('katta korxonada xodimlar cheklanadi, qolgani soni bilan', () => {
    const rows = Array.from({ length: 40 }, (_, i) =>
      row(String(i), { owner_id: `u${i}` }),
    );
    const out = leadHolders(rows);
    expect(out.holders).toHaveLength(HOLDERS_SHOWN);
    expect(out.morePeople).toBe(40 - HOLDERS_SHOWN);
  });
});

describe('operatorning ertalabki xulosasi', () => {
  const now = new Date('2026-12-27T04:10:00Z');
  it('o‘z mijozi, bugungi qo‘ng‘irog‘i va buyurtmasi; ishi yo‘q odam chiqmaydi', () => {
    const days = operatorDays(
      ['a', 'b', 'c'],
      [
        row('1', { owner_id: 'a', grp: 'waiting' }),
        row('2', {
          owner_id: 'a',
          grp: 'later',
          callback_at: new Date('2026-12-27T10:00:00Z'),
        }),
        row('3', {
          owner_id: 'a',
          grp: 'later',
          callback_at: new Date('2026-12-28T10:00:00Z'),
        }),
        row('4', { grp: 'waiting' }),
      ],
      new Map([['b', 3]]),
      now,
    );
    expect(days.get('a')).toEqual({ waiting: 1, calls: 1, orders: 0 });
    expect(days.get('b')).toEqual({ waiting: 0, calls: 0, orders: 3 });
    expect(days.has('c')).toBe(false);
  });
});
