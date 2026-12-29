import { describe, expect, it } from 'vitest';
import { leaveResult } from './leave';
import type { AttendanceLeavePreview } from './types';

const every = (o: Partial<AttendanceLeavePreview> = {}): AttendanceLeavePreview => ({
  days: 10,
  workDays: 9,
  basis: 'every',
  amount: 1_200_000,
  before: null,
  returnsOn: '2027-01-15',
  ...o,
});
const keys = (r: ReturnType<typeof leaveResult>) =>
  r.lines.map((l) => l.key.replace('attendance.leave.result.', ''));

describe('ta’til oynasidagi natija', () => {
  it('haqsiz: dam olish kuni ham kirgani va summa aytiladi', () => {
    const r = leaveResult(every(), false, null);
    expect(keys(r)).toEqual(['unpaidWithOff']);
    expect(r.lines[0].amount).toBe(1_200_000);
    expect(r.tone).toBe('warn');
  });

  it('haqli: har kuni maoshda o‘zgarish yo‘q, ishlagan kunida summa qo‘shiladi', () => {
    expect(keys(leaveResult(every(), true, null))).toEqual(['noChange']);
    const r = leaveResult(every({ basis: 'worked', amount: 1_080_000 }), true, null);
    expect(r.lines[0]).toMatchObject({ params: { count: 9 }, amount: 1_080_000 });
  });

  it('haq tanlanmaguncha pul haqida gap yo‘q; menejerga summa chiqmaydi', () => {
    expect(leaveResult(every(), null, null).lines).toEqual([]);
    expect(keys(leaveResult(every({ amount: null }), false, null))).toEqual(['unpaidNoSum']);
  });

  it('qisqarganda qaytadigan pul — faqat avval ham haqsiz bo‘lsa', () => {
    const p = every({ days: 7, workDays: 6, amount: 840_000, before: { days: 10, amount: 1_200_000 } });
    const r = leaveResult(p, false, false);
    expect(keys(r)).toEqual(['shorter', 'unpaidWithOff', 'writtenBack']);
    expect(r.lines[2].amount).toBe(360_000);
    expect(keys(leaveResult(p, false, true))).not.toContain('writtenBack');
  });
});
