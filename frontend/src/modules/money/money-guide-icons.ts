import {
  Banknote,
  BriefcaseBusiness,
  CalendarCheck,
  HandCoins,
  Inbox,
  Landmark,
  PiggyBank,
  Repeat,
  Scale,
  Smartphone,
  TrendingDown,
  Truck,
  UserRound,
  Wallet,
  type LucideIcon,
} from 'lucide-react';

/**
 * Yo'riqnoma ikonkalari — web paneli va mobil varaq BITTA ro'yxatdan.
 * Sof ma'lumot: UI komponenti import qilinmaydi (mobilda `lucide-react`
 * avtomatik `lucide-react-native` ga o'giriladi).
 */
export const MONEY_GUIDE_SCENARIO_ICON: Record<string, LucideIcon> = {
  driverHandover: Truck,
  receiveFromStaff: HandCoins,
  spend: TrendingDown,
  payroll: Wallet,
  closeDay: CalendarCheck,
  shiftHandover: Repeat,
  shortage: Scale,
  ownerReceive: Inbox,
  ownerTake: PiggyBank,
  click: Smartphone,
};

/** Pul yo'li sxemasi: mijoz → asosiy kassa → rahbar kassasi → bank yoki rahbar. */
export const MONEY_GUIDE_FLOW: { key: string; icon: LucideIcon }[] = [
  { key: 'customer', icon: UserRound },
  { key: 'drawer', icon: Banknote },
  { key: 'owner', icon: BriefcaseBusiness },
  { key: 'out', icon: Landmark },
];
