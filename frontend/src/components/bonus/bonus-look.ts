import { Cake, CalendarClock, Coins, HandCoins, Percent, Smartphone, Users, type LucideIcon } from 'lucide-react';
import type { BonusKind } from '@/modules/bonus';

type Look = { icon: LucideIcon; tile: string };

/**
 * Bonus manbasi va qoidasining belgisi — «Bonus», «Bonus qoidalari» va mijoz
 * sahifasida BIR XIL (rahbar 2026-12-24: «icon bilan boyit»). Rang faqat belgi
 * katagida: qator foni bo'yalmaydi.
 */
export const BONUS_LOOK: Record<BonusKind | 'maxPay' | 'valid', Look> = {
  cashback: { icon: Coins, tile: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300' },
  kabinet: { icon: Smartphone, tile: 'bg-sky-100 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300' },
  birthday: { icon: Cake, tile: 'bg-rose-100 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300' },
  manual: { icon: HandCoins, tile: 'bg-violet-100 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300' },
  referral: { icon: Users, tile: 'bg-teal-100 text-teal-700 dark:bg-teal-500/15 dark:text-teal-300' },
  maxPay: { icon: Percent, tile: 'bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300' },
  valid: { icon: CalendarClock, tile: 'bg-slate-100 text-slate-600 dark:bg-slate-500/20 dark:text-slate-300' },
};
