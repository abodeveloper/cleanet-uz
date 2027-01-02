import {
  ArrowDownToLine,
  Banknote,
  BellPlus,
  CalendarClock,
  CircleHelp,
  CirclePause,
  CirclePlay,
  ClipboardList,
  Coins,
  CreditCard,
  Factory,
  HandHeart,
  IdCard,
  Landmark,
  LockKeyhole,
  MessagesSquare,
  PackageX,
  PiggyBank,
  Repeat,
  Scale,
  SearchCheck,
  Settings2,
  Tags,
  TrendingDown,
  UserPlus,
  UserRound,
  Wallet,
  CalendarCheck2,
  CalendarX2,
  MessageCircleQuestion,
  CircleX,
  Droplets,
  HandCoins,
  Inbox,
  ListOrdered,
  Moon,
  Package,
  PackageCheck,
  PackageOpen,
  PhoneCall,
  Power,
  QrCode,
  RefreshCw,
  Shirt,
  ShoppingBag,
  Star,
  Truck,
  Undo2,
  UserX,
  UsersRound,
  Warehouse,
  Wrench,
  MessageSquareText,
  MessageSquareWarning,
  ClockAlert,
  Waves,
  type LucideIcon,
} from 'lucide-react';
import { CASHIER_GUIDE, type CashierGuideId } from './cashier-guide';
import { DRIVER_GUIDE, type DriverGuideId } from './driver-guide';
import { MANAGER_GUIDE, type ManagerGuideId } from './manager-guide';
import { OPERATOR_GUIDE, type OperatorGuideId } from './operator-guide';
import { OWNER_GUIDE, type OwnerGuideId } from './owner-guide';
import type { GuideScenario } from './types';
import { WORKER_GUIDE, type WorkerGuideId } from './worker-guide';

export interface StaffGuide<Id extends string = string> {
  /** Matnlar ildizi: `<root>.scenarios.<id>`. Umumiy so'zlar — `staffGuide.*`. */
  root: string;
  scenarios: GuideScenario<Id>[];
  icons: Record<Id, LucideIcon>;
}

const driver: StaffGuide<DriverGuideId> = {
  root: 'driverGuide',
  scenarios: DRIVER_GUIDE,
  icons: {
    start: Power,
    load: PackageOpen,
    pickup: Truck,
    deliver: PackageCheck,
    back: Warehouse,
    end: Moon,
    cash: HandCoins,
    notHome: UserX,
    waive: Banknote,
    cantGo: Undo2,
    pause: CirclePause,
    broken: Wrench,
  },
};

const worker: StaffGuide<WorkerGuideId> = {
  root: 'workerGuide',
  scenarios: WORKER_GUIDE,
  icons: {
    first: ListOrdered,
    washStart: Droplets,
    washDone: Waves,
    pack: Package,
    extraWork: Shirt,
    intake: Inbox,
    dispatch: PackageOpen,
    together: UsersRound,
    notClean: RefreshCw,
    undo: Undo2,
    label: QrCode,
    pay: HandCoins,
  },
};

const operator: StaffGuide<OperatorGuideId> = {
  root: 'operatorGuide',
  scenarios: OPERATOR_GUIDE,
  icons: {
    start: BellPlus,
    wrote: MessageSquareText,
    called: PhoneCall,
    newOrder: ShoppingBag,
    ready: PackageCheck,
    rating: Star,
    later: CalendarClock,
    declined: UserX,
    late: ClockAlert,
    notFound: Truck,
    unhappy: MessageSquareWarning,
    cancel: CircleX,
  },
};

const cashier: StaffGuide<CashierGuideId> = {
  root: 'cashierGuide',
  scenarios: CASHIER_GUIDE,
  icons: {
    receive: HandCoins,
    verify: CreditCard,
    debt: Coins,
    expense: TrendingDown,
    pay: Wallet,
    closeDay: LockKeyhole,
    short: Scale,
    otherExpense: Inbox,
    selfPay: UserRound,
    shift: Repeat,
    correct: CalendarX2,
    refund: Undo2,
    waive: HandHeart,
    ownerCash: Banknote,
  },
};

const manager: StaffGuide<ManagerGuideId> = {
  root: 'managerGuide',
  scenarios: MANAGER_GUIDE,
  icons: {
    start: ClipboardList,
    leads: MessagesSquare,
    workshop: Factory,
    drivers: IdCard,
    attendance: CalendarCheck2,
    complaint: MessageSquareWarning,
    missing: PackageX,
    noButton: CircleHelp,
  },
};

const owner: StaffGuide<OwnerGuideId> = {
  root: 'ownerGuide',
  scenarios: OWNER_GUIDE,
  icons: {
    setup: Settings2,
    start: CirclePlay,
    receive: ArrowDownToLine,
    take: PiggyBank,
    review: SearchCheck,
    pay: Wallet,
    hire: UserPlus,
    price: Tags,
    shortage: Scale,
    selfPay: UserRound,
    dispute: UsersRound,
    notReceived: MessageCircleQuestion,
    online: Landmark,
  },
};

/** Lavozim yo'riqnomalari. Yangisi qo'shilsa — AI bilimi va guard uni o'zi oladi. */
export const STAFF_GUIDES = { driver, worker, operator, cashier, manager, owner };
export type StaffGuideName = keyof typeof STAFF_GUIDES;
