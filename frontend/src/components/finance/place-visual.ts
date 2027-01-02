import {
  Banknote,
  BriefcaseBusiness,
  CreditCard,
  Landmark,
  Smartphone,
  type LucideIcon,
} from 'lucide-react';
import type { MoneyPlaceKind } from '@/modules/money';

/** Pul joyining ikonkasi va rangi — ro'yxat va tarix sahifasi bir xil chizsin. */
export const PLACE_ICON: Record<MoneyPlaceKind, LucideIcon> = {
  cash_drawer: Banknote,
  owner_cash: BriefcaseBusiness,
  bank: Landmark,
  card: CreditCard,
  click: Smartphone,
  rahmat: Smartphone,
};

export const PLACE_TONE: Record<MoneyPlaceKind, string> = {
  cash_drawer: 'bg-emerald-100 text-emerald-600 dark:bg-emerald-400/12 dark:text-emerald-400',
  owner_cash: 'bg-primary/10 text-primary',
  bank: 'bg-sky-100 text-sky-600 dark:bg-sky-400/12 dark:text-sky-400',
  card: 'bg-violet-100 text-violet-600 dark:bg-violet-400/12 dark:text-violet-400',
  click: 'bg-sky-100 text-sky-600 dark:bg-sky-400/12 dark:text-sky-400',
  rahmat: 'bg-sky-100 text-sky-600 dark:bg-sky-400/12 dark:text-sky-400',
};

/** Naqd (kassalar) ↔ naqdsiz (bank, karta, Click). */
export function isCashPlace(kind: MoneyPlaceKind) {
  return kind === 'cash_drawer' || kind === 'owner_cash';
}
