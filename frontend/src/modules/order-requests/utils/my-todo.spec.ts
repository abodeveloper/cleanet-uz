import { describe, expect, it } from 'vitest';
import type { InboxItem } from '../types/order-request.types';
import { myTodoRows, myTodoSince } from './my-todo';

const lead = (id: string, group: string, over: Record<string, unknown> = {}, inbox = {}) =>
  ({
    id,
    source: 'missed_call',
    callbackAt: null,
    chatId: null,
    customer: { phoneNumber: '+998901112233' },
    inbox: { waitingSince: '2026-12-23T05:00:00Z', aiActive: false, group, lastMessage: null, ...inbox },
    ...over,
  }) as unknown as InboxItem;
const isToday = (iso: string) => iso.startsWith('2026-12-23');

describe('operatorning bosh sahifasidagi ish ro‘yxati', () => {
  it('eng uzoq kutgani tepada, bugungi kelgusilar oxirida; ertangisi, ishlanayotgani va AI yo‘q', () => {
    const rows = myTodoRows(
      [
        lead('w', 'waiting'),
        lead('l', 'later', { callbackAt: '2026-12-23T10:00:00Z' }),
        lead('d2', 'due', { callbackAt: '2026-12-23T06:00:00Z' }),
        lead('ish', 'working'),
        lead('d1', 'due', { callbackAt: '2026-12-22T06:00:00Z' }),
        lead('ai', 'ai'),
        lead('ertaga', 'later', { callbackAt: '2026-12-24T06:00:00Z' }),
      ],
      isToday,
    );
    expect(rows.map((r) => r.item.id)).toEqual(['d1', 'w', 'd2', 'l']);
    expect(myTodoSince(rows[0]!)).toBe('2026-12-22T06:00:00Z');
    expect(myTodoSince(rows[1]!)).toBe('2026-12-23T05:00:00Z');
  });

  it('amal: yozib kutayotganga — yozish, raqami borga — qo‘ng‘iroq, raqamsizga — ochish', () => {
    const wrote = { lastMessage: { direction: 'in', text: 'Salom', byAi: false, at: '', hasAttachment: false } };
    const action = (i: InboxItem) => myTodoRows([i], isToday)[0]!.action;
    expect(action(lead('a', 'waiting', { source: 'instagram' }))).toBe('write');
    // Ilovadan so'rov yuborgan, lekin hech narsa yozmagan — qo'ng'iroq qilinadi.
    expect(action(lead('b', 'waiting', { source: 'telegram', chatId: '7' }))).toBe('call');
    expect(action(lead('c', 'waiting', { source: 'telegram', chatId: '7' }, wrote))).toBe('write');
    // Brauzer Kabineti: chatga yozib bo'lmaydi.
    expect(action(lead('d', 'waiting', { source: 'telegram' }, wrote))).toBe('call');
    expect(action(lead('e', 'due', { source: 'instagram', callbackAt: '2026-12-23T04:00:00Z' }))).toBe('call');
    expect(action(lead('f', 'waiting', { customer: { phoneNumber: '' } }))).toBe('open');
    expect(myTodoRows([], isToday)).toEqual([]);
  });
});
