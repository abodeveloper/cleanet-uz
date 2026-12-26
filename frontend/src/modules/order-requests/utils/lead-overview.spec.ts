import { describe, expect, it } from 'vitest';
import type { InboxTeam, InboxTeamLine, TodoLead } from '../types/order-request.types';
import { lateCount, leadDecisions, minutesLeft, todoName, waitTone } from './lead-overview';

const NOW = Date.parse('2026-12-26T09:20:00Z');
const ago = (min: number) => new Date(NOW - min * 60_000).toISOString();
const t = (k: string, p?: Record<string, string | number>) =>
  `${k.replace('orderRequests.overview.', '').replace('followUps.timeUntil.', '')}${p ? `(${Object.values(p).join('|')})` : ''}`;
const lead = (id: string, kind: TodoLead['kind'], min: number): TodoLead => ({
  id,
  name: id,
  username: null,
  phone: null,
  kind,
  since: ago(min),
  // Muddat 15 daqiqa, operator 10-daqiqada ogohlantiriladi (paytlarni server beradi).
  warnAt: kind === 'waiting' ? ago(min - 10) : null,
  replyBy: kind === 'waiting' ? ago(min - 15) : null,
});
const line = (leads: TodoLead[] = []): InboxTeamLine => ({
  open: leads.length,
  waiting: leads.filter((l) => l.kind === 'waiting').length,
  oldestWaitingSince: leads.find((l) => l.kind === 'waiting')?.since ?? null,
  dueOverdue: leads.filter((l) => l.kind === 'due').length,
  leads,
});
const person = (id: string, leads: TodoLead[], seen: number | null) => ({
  ...line(leads),
  owner: {
    id,
    fullName: id,
    role: 'operator',
    online: seen === 0,
    lastSeenAt: seen === null ? null : ago(seen),
  },
});
const rows = (team: Partial<InboxTeam>, canAssign = true) =>
  leadDecisions(
    { unassigned: line(), members: [], slaMinutes: 15, ...team },
    NOW,
    { canAssign, date: () => '14:00' },
    t,
  );

describe('«Qaror kerak» — rahbar nima qilishi mumkin', () => {
  it('hech kim olmagan mijozlar birinchi va darrov beriladi', () => {
    const [row] = rows({ unassigned: line([lead('Sanjar', 'waiting', 180), lead('Yangi', 'waiting', 5)]) });
    expect(row).toMatchObject({ key: 'free', tone: 'danger', title: 'decision.free(2)' });
    expect(row!.action).toMatchObject({ assign: ['Sanjar', 'Yangi'], owner: null });
    // Endi yozgan bo'lsa — xavf emas, ogohlantirish.
    expect(rows({ unassigned: line([lead('Yangi', 'waiting', 5)]) })[0]!.tone).toBe('warning');
  });

  it('tizimda yo‘q xodim: mijozlari boshqaga beriladi, muddatidan qat’i nazar', () => {
    const [row] = rows({ members: [person('Dilnoza', [lead('Olim', 'waiting', 3)], 125)] });
    // «2 soat 5 daqiqa» emas, «2 soat».
    expect(row!.title).toBe('decision.away(Dilnoza|hours(2)|1)');
    expect(row!.action).toMatchObject({ assign: ['Olim'], owner: 'Dilnoza' });
    expect(rows({ members: [person('Yangi', [lead('Olim', 'waiting', 3)], null)] })[0]!.title).toBe(
      'decision.never(Yangi|1)',
    );
    // Yarim soat oldin tizimda edi — hali ketgan emas.
    expect(rows({ members: [person('Dilnoza', [lead('Olim', 'waiting', 3)], 30)] })).toEqual([]);
  });

  it('ishda o‘tirgan xodim faqat kechiktirsa chiqadi', () => {
    expect(rows({ members: [person('Jasur', [lead('Kamola', 'waiting', 12)], 0)] })).toEqual([]);
    const late = rows({
      members: [person('Jasur', [lead('Kamola', 'waiting', 20), lead('Malika', 'due', 20)], 0)],
    });
    expect(late.map((r) => [r.key, r.tone])).toEqual([
      ['late:Jasur', 'danger'],
      ['calls:Jasur', 'warning'],
    ]);
    // Bitta qo'ng'iroq — o'sha suhbat ochiladi.
    expect(late[1]!.action).toMatchObject({ to: '/order-requests?scope=all&id=Malika' });
  });

  it('berish huquqi yo‘q menejer ro‘yxatni ochadi', () => {
    const [row] = rows({ unassigned: line([lead('Sanjar', 'waiting', 180)]) }, false);
    expect(row!.action).toMatchObject({ to: '/order-requests?scope=unowned' });
  });

  it('uch ismdan keyin — soni', () => {
    const many = ['A', 'B', 'C', 'D', 'E'].map((n) => lead(n, 'waiting', 60));
    expect(rows({ unassigned: line(many) })[0]!.detail).toBe(
      'who.waiting(A (hours(1)), B (hours(1)), C (hours(1)) who.more(2))',
    );
  });

  it('javob muddati o‘chiq bo‘lsa kutish bo‘yicha hukm yo‘q, va’da qilingan qo‘ng‘iroq bo‘yicha bor', () => {
    const off = { ...lead('A', 'waiting', 500), warnAt: null, replyBy: null };
    expect(lateCount(line([off, lead('B', 'due', 1)]), NOW)).toBe(1);
    expect(lateCount(line([lead('A', 'waiting', 500), lead('B', 'due', 1)]), NOW)).toBe(2);
    expect(waitTone(off, NOW)).toBe('ok');
    expect([9, 10, 14, 15].map((m) => waitTone(lead('A', 'waiting', m), NOW))).toEqual(['ok', 'soon', 'soon', 'late']);
    expect([minutesLeft(ago(-3), NOW), minutesLeft(ago(5), NOW)]).toEqual([3, 1]);
  });

  it('ism: bazadagi ism, Instagram nomi, raqam', () => {
    expect(todoName({ name: null, username: 'gilam', phone: '+998901112233' }, t)).toBe('@gilam');
    expect(todoName({ name: null, username: null, phone: '+998901112233' }, t)).toMatch(/90/);
  });
});
