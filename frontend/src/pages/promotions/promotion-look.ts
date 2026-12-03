import { MessageCircle, TicketPercent, UsersRound, type LucideIcon } from 'lucide-react';
import type { PromotionKind, PromotionStatus } from '@/modules/promotions';

/**
 * Rang faqat MA'NO bilan (rahbar 2026-12-03: «hammasi oq-qora, qorishib
 * ketgan»). Tur — belgi rangi (kod / bot / do'st), holat — yorliq rangi.
 * Ro'yxat va aksiya sahifasi bir xil rangda — sahifadan sahifaga o'tganda
 * aksiya «boshqa narsa» bo'lib ko'rinmasin. Rejected: qator foni yoki chetidagi
 * rangli chiziq — «Tahlil» da «bachkana» deb rad etilgan (2026-10-27).
 */
export const KIND_LOOK: Record<PromotionKind, { icon: LucideIcon; tile: string }> = {
  code: { icon: TicketPercent, tile: 'bg-violet-100 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300' },
  channel: { icon: MessageCircle, tile: 'bg-sky-100 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300' },
  referral: { icon: UsersRound, tile: 'bg-teal-100 text-teal-700 dark:bg-teal-500/15 dark:text-teal-300' },
};
export const MUTED_TILE = 'bg-muted text-muted-foreground';

export const STATUS_PILL: Record<PromotionStatus, string> = {
  active: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300',
  scheduled: 'bg-sky-100 text-sky-800 dark:bg-sky-500/15 dark:text-sky-300',
  paused: 'bg-muted text-muted-foreground',
  ended: 'bg-muted text-muted-foreground',
  limit_reached: 'bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300',
};

/** Ishlayotgan aksiya (ro'yxatda tepada, belgisi rangli). */
export const LIVE_STATUSES = new Set<PromotionStatus>(['active', 'scheduled']);
