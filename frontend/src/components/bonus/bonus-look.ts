import {
  Cake,
  CalendarClock,
  Clock,
  Coins,
  Frown,
  Gift,
  HandCoins,
  Heart,
  PackageX,
  Percent,
  Smartphone,
  TicketCheck,
  TicketPercent,
  Users,
  type LucideIcon,
} from 'lucide-react';
import type { BonusKind, GiftReason } from '@/modules/bonus';

type Look = { icon: LucideIcon; tile: string };

/**
 * Bonus manbasi va qoidasining belgisi — «Bonus», «Bonus qoidalari» va mijoz
 * sahifasida BIR XIL (rahbar 2026-12-24: «icon bilan boyit»). Rang faqat belgi
 * katagida: qator foni bo'yalmaydi.
 */
export const BONUS_LOOK: Record<BonusKind | 'maxPay' | 'valid' | 'discount' | 'code', Look> = {
  cashback: { icon: Coins, tile: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300' },
  kabinet: { icon: Smartphone, tile: 'bg-sky-100 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300' },
  birthday: { icon: Cake, tile: 'bg-rose-100 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300' },
  manual: { icon: HandCoins, tile: 'bg-violet-100 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300' },
  referral: { icon: Users, tile: 'bg-teal-100 text-teal-700 dark:bg-teal-500/15 dark:text-teal-300' },
  maxPay: { icon: Percent, tile: 'bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300' },
  valid: { icon: CalendarClock, tile: 'bg-slate-100 text-slate-600 dark:bg-slate-500/20 dark:text-slate-300' },
  /** Xodim bergan bir martalik chegirma — bonusdan (so'm) ajralib tursin. */
  discount: { icon: TicketPercent, tile: 'bg-orange-100 text-orange-700 dark:bg-orange-500/15 dark:text-orange-300' },
  /** Shaxsiy promokod — mijoz o'zi yozadi. */
  code: { icon: TicketCheck, tile: 'bg-indigo-100 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300' },
};

/** Sovg'a turi: bonus, o'zi tushadigan chegirma yoki shaxsiy promokod. */
export const giftLook = (g: { kind: 'discount' | 'bonus'; code: string | null }) =>
  g.kind === 'bonus' ? 'manual' : g.code ? 'code' : 'discount';

/** Sovg'a sababining belgisi — oynada, ro'yxatda va mijoz sahifasida bir xil. */
export const GIFT_REASON_ICON: Record<GiftReason, LucideIcon> = {
  unhappy: Frown,
  late: Clock,
  damaged: PackageX,
  loyal: Heart,
  other: Gift,
};
