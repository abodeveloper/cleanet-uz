import type { Announcement, AnnouncementPhase } from './announcements.api';

/** Ro'yxat tablari — holat sanalardan (server `phase`). */
export const ANNOUNCEMENT_TABS: AnnouncementPhase[] = ['active', 'scheduled', 'draft', 'ended'];

export type AnnouncementTotals = {
  active: number;
  views: number;
  clicks: number;
  requests: number;
  optedOut: number;
};

/** Tepadagi xulosa raqamlari — amaldagi va tugagan e'lonlar bo'yicha (qoralama yo'q). */
export function announcementTotals(items: Announcement[]): AnnouncementTotals {
  const shown = items.filter((a) => a.phase === 'active' || a.phase === 'ended');
  return {
    active: items.filter((a) => a.phase === 'active').length,
    views: shown.reduce((s, a) => s + a.stats.views, 0),
    clicks: shown.reduce((s, a) => s + a.stats.clicks, 0),
    requests: shown.reduce((s, a) => s + a.stats.requests, 0),
    optedOut: items.reduce((s, a) => s + a.bot.optedOut, 0),
  };
}

export type BotLineKey =
  | 'none'
  | 'scheduled'
  | 'sending'
  | 'sent'
  | 'cancelled'
  | 'draftPlanned';

/** Botdagi holat qaysi matn bilan aytiladi. */
export function botLineKey(a: Announcement): BotLineKey {
  if (a.bot.status === 'scheduled') return 'scheduled';
  if (a.bot.status === 'sending') return 'sending';
  if (a.bot.status === 'sent') return 'sent';
  if (a.bot.status === 'cancelled') return 'cancelled';
  if (a.status === 'draft' && a.bot.sendAt) return 'draftPlanned';
  return 'none';
}

const TASHKENT_OFFSET_MS = 5 * 60 * 60 * 1000;

/** Toshkent kuni «YYYY-MM-DD» (brauzer mintaqasiga qaramaydi). */
export function tashkentDateKey(value: string | Date): string {
  const d = new Date(new Date(value).getTime() + TASHKENT_OFFSET_MS);
  return d.toISOString().slice(0, 10);
}

/** Toshkent soati «HH:MM». */
export function tashkentTime(value: string | Date): string {
  const d = new Date(new Date(value).getTime() + TASHKENT_OFFSET_MS);
  return d.toISOString().slice(11, 16);
}

/** «2026-11-30» + «23:59» (Toshkent) → ISO. */
export function tashkentIso(dateKey: string, time: string): string {
  return new Date(`${dateKey}T${time}:00+05:00`).toISOString();
}

/** Botga yuborish soatlari — kechasi (21:00–09:00) yuborilmaydi. */
export const BOT_SEND_HOURS = Array.from({ length: 12 }, (_, i) => `${String(9 + i).padStart(2, '0')}:00`);

/**
 * Muddat qancha qolgani — sarlavha ostidagi fakt («2 kun qoldi»). Kunlar
 * Toshkent kalendari bo'yicha sanaladi.
 */
export function announcementTimeLeft(
  a: Pick<Announcement, 'phase' | 'startsAt' | 'endsAt'>,
  now: Date = new Date(),
): { key: 'daysLeft' | 'endsToday' | 'startsOn' | 'endedOn' | 'noEnd'; count?: number; date?: string } {
  if (a.phase === 'scheduled') return { key: 'startsOn', date: a.startsAt };
  if (a.phase === 'ended' && a.endsAt) return { key: 'endedOn', date: a.endsAt };
  if (!a.endsAt) return { key: 'noEnd' };
  const day = (v: string | Date) => {
    const [y, m, d] = tashkentDateKey(v).split('-').map(Number);
    return Date.UTC(y, m - 1, d);
  };
  const days = Math.round((day(a.endsAt) - day(now)) / 86_400_000);
  return days <= 0 ? { key: 'endsToday' } : { key: 'daysLeft', count: days };
}
