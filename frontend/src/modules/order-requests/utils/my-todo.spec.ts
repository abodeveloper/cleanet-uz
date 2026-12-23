import { describe, expect, it } from 'vitest';
import type { InboxItem } from '../types/order-request.types';
import { myTodoRows, myTodoSince } from './my-todo';

const lead = (id: string, over: Partial<InboxItem> = {}) =>
  ({
    id,
    source: 'missed_call',
    callbackAt: null,
    customer: { phoneNumber: '+998901112233' },
    inbox: { waitingSince: '2026-12-23T05:00:00Z', aiActive: false, lastMessage: null },
    ...over,
  }) as InboxItem;
const isToday = (iso: string) => iso.startsWith('2026-12-23');

describe('operatorning «Hozir qilish kerak» ro‘yxati', () => {
  it('kutayotganlar, vaqti o‘tganlar (eng uzog‘i tepada), bugungi kelgusilar', () => {
    const rows = myTodoRows(
      {
        waiting: [lead('w')],
        due: [lead('d2', { callbackAt: '2026-12-23T06:00:00Z' }), lead('d1', { callbackAt: '2026-12-22T06:00:00Z' })],
        later: [
          lead('ertaga', { callbackAt: '2026-12-24T06:00:00Z' }),
          lead('l', { callbackAt: '2026-12-23T10:00:00Z' }),
        ],
      },
      isToday,
    );
    expect(rows.map((r) => r.item.id)).toEqual(['w', 'd1', 'd2', 'l']);
    expect(myTodoSince(rows[0]!)).toBe('2026-12-23T05:00:00Z');
    expect(myTodoSince(rows[1]!)).toBe('2026-12-22T06:00:00Z');
  });

  it('amal: yozishmada — yozish, raqami bor — qo‘ng‘iroq, raqamsiz — ochish', () => {
    const [chat, call, bare] = myTodoRows(
      {
        waiting: [
          lead('a', { source: 'instagram' }),
          lead('b', { source: 'telegram' }),
          lead('c', { customer: { phoneNumber: '' } as InboxItem['customer'] }),
        ],
      },
      isToday,
    );
    expect([chat!.action, call!.action, bare!.action]).toEqual(['write', 'call', 'open']);
    expect(myTodoRows({}, isToday)).toEqual([]);
  });
});
