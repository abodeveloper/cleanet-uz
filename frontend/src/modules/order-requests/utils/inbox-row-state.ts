import type { InboxView } from '../types/order-request.types';

/** AI shuncha daqiqa javob bermasa — «Javob kutmoqda» (backend bilan bir xil). */
export const AI_REPLY_GRACE_MINUTES = 3;

/** Holat nuqtasi rangi — tab va qatorda bir xil. */
export const INBOX_VIEW_DOT: Record<Exclude<InboxView, 'closed'>, string> = {
  waiting: 'bg-red-500',
  due: 'bg-amber-500',
  later: 'bg-indigo-500',
  ai: 'bg-violet-500',
  working: 'bg-sky-500',
};

/** Kutish vaqti rangi (`waitTone`) — ro'yxat, «Bosqichlar» va bosh sahifada bitta. */
export const WAIT_TONE = {
  late: 'font-medium text-destructive',
  soon: 'font-medium text-amber-700 dark:text-amber-400',
  ok: 'text-muted-foreground',
} as const;

/**
 * Ro'yxat qatoridagi holat — TABNING O'ZI bilan bir qoida (backend
 * `inboxViewWhere`, 2026-11-21): ochiq murojaat aynan bitta holatda.
 * Ilgari qatorda bosqich so'zi («Ishlanmoqda») turardi va «Javob kutmoqda»
 * tabida tab nomiga zid ko'rinardi.
 */
export function inboxRowState(
  r: {
    status: string;
    callbackAt?: string | null;
    inbox: { waitingSince?: string | null; aiActive?: boolean };
  },
  now: number,
): Exclude<InboxView, 'closed'> | null {
  if (r.status !== 'pending') return null;
  const since = r.inbox.waitingSince ? new Date(r.inbox.waitingSince).getTime() : null;
  const waiting =
    since != null &&
    (!r.inbox.aiActive || now - since >= AI_REPLY_GRACE_MINUTES * 60_000);
  if (waiting) return 'waiting';
  if (r.callbackAt) return new Date(r.callbackAt).getTime() <= now ? 'due' : 'later';
  return r.inbox.aiActive ? 'ai' : 'working';
}
