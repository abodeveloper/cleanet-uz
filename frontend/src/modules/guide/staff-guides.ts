import {
  Banknote,
  BellPlus,
  CalendarClock,
  CirclePause,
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
import { DRIVER_GUIDE, type DriverGuideId } from './driver-guide';
import { OPERATOR_GUIDE, type OperatorGuideId } from './operator-guide';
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

/** Lavozim yo'riqnomalari. Yangisi qo'shilsa — AI bilimi va guard uni o'zi oladi. */
export const STAFF_GUIDES = { driver, worker, operator };
export type StaffGuideName = keyof typeof STAFF_GUIDES;
