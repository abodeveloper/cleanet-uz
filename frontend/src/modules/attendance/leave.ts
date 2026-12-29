import type { AttendanceDayLeave, AttendanceLeavePreview } from './types';

export const ATTENDANCE_LEAVE_KINDS = ['vacation', 'sick', 'permission'] as const;
export type AttendanceLeaveKind = (typeof ATTENDANCE_LEAVE_KINDS)[number];

interface Line {
  key: string;
  params?: Record<string, string | number>;
  /** Pul — ekran o'zi formatlaydi. */
  amount?: number;
}

/**
 * Saqlashdan oldingi natija SO'Z bilan. Pul serverdan; menejerga summa
 * kelmaydi (`amount: null`) — unda faqat ma'nosi aytiladi.
 *
 * `wasPaid` — o'zgartirishdagi eski javob: qisqarganda qaytadigan pul faqat
 * ikkalasi ham haqsiz (yoki ikkalasi ham haqli) bo'lsa solishtiriladi.
 */
export function leaveResult(
  p: AttendanceLeavePreview,
  paid: boolean | null,
  wasPaid: boolean | null,
): { title: Line; lines: Line[]; tone: 'warn' | 'plain' } {
  const lines: Line[] = [];
  const allWork = p.days === p.workDays;
  const title: Line = allWork
    ? { key: 'attendance.leave.result.days', params: { count: p.days } }
    : {
        key: 'attendance.leave.result.daysWork',
        params: { count: p.days, work: p.workDays },
      };

  if (paid === false && p.basis === 'every') {
    lines.push(
      p.amount === null
        ? { key: 'attendance.leave.result.unpaidNoSum', params: { count: p.days } }
        : {
            key: allWork
              ? 'attendance.leave.result.unpaid'
              : 'attendance.leave.result.unpaidWithOff',
            params: { count: p.days },
            amount: p.amount,
          },
    );
  }
  if (paid === true && p.basis === 'worked') {
    lines.push(
      p.amount === null
        ? { key: 'attendance.leave.result.paidNoSum', params: { count: p.workDays } }
        : {
            key: 'attendance.leave.result.paid',
            params: { count: p.workDays },
            amount: p.amount,
          },
    );
  }
  if (paid === true && p.basis === 'every') {
    lines.push({ key: 'attendance.leave.result.noChange' });
  }

  // Qisqardi yoki uzaydi: eski holatdan farqi — rahbar shuni so'raydi.
  if (p.before && p.before.days !== p.days) {
    const diff = p.days - p.before.days;
    lines.unshift({
      key: diff < 0 ? 'attendance.leave.result.shorter' : 'attendance.leave.result.longer',
      params: { count: Math.abs(diff) },
    });
    if (
      paid === false &&
      wasPaid === false &&
      p.basis === 'every' &&
      p.amount !== null &&
      p.before.amount !== null &&
      p.before.amount > p.amount
    ) {
      lines.push({
        key: 'attendance.leave.result.writtenBack',
        amount: p.before.amount - p.amount,
      });
    }
  }
  return { title, lines, tone: paid === false && p.basis === 'every' ? 'warn' : 'plain' };
}

/** Kun holatida: kelgan odamda ta'til matni chiqmaydi — u ishda. */
export function shownLeave(day: {
  leave?: AttendanceDayLeave | null;
  state: string;
}): AttendanceDayLeave | null {
  return day.state === 'excused' ? (day.leave ?? null) : null;
}
