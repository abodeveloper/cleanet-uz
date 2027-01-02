import {
  Banknote,
  CirclePause,
  Moon,
  PackageCheck,
  PackageOpen,
  Power,
  Truck,
  Undo2,
  UserX,
  Warehouse,
  Wrench,
  type LucideIcon,
} from 'lucide-react';
import type { DriverGuideId } from './driver-guide';

export const DRIVER_GUIDE_ICON: Record<DriverGuideId, LucideIcon> = {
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
};
