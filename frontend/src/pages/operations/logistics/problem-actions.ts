import {
  ArrowRight,
  CalendarClock,
  Clock3,
  Inbox,
  MapPin,
  MapPinOff,
  Navigation,
  Package,
  PauseCircle,
  Scale,
  OctagonX,
  TriangleAlert,
  Truck,
  Undo2,
  UserPlus,
  Users,
  UserX,
  Warehouse,
  WifiOff,
  Wrench,
  X,
  type LucideIcon,
} from "lucide-react";
import { useTranslation } from "@/i18n";
import { canAccessIntake, canManageVehicles } from "@/lib/role-access";
import { useManagerAccess } from "@/lib/use-manager-access";
import {
  useCompanyAllowedActions,
  useCompanyPermissions,
} from "@/modules/companies/hooks/useCompanyBranding";
import {
  nameToUz,
  type DeskProblem,
  type LogisticsDriver,
  type LogisticsOrderCard,
  type ProblemAction,
  type ProblemKind,
} from "@/modules/operations";
import type { TodoTone } from "@/pages/dashboard/_components/TodoList";
import { useAuthStore } from "@/stores/auth-store";
import { L } from "./logistics-hooks";

const S = `${L}.solve`;
type T = ReturnType<typeof useTranslation>["t"];

/** Qatordagi tugmalar ochadigan oynalar — hammasi sahifada bitta joyda. */
export type DeskHandlers = {
  onAssign: (order: LogisticsOrderCard, preferId?: string) => void;
  onNewTime: (order: LogisticsOrderCard) => void;
  onPin: (order: LogisticsOrderCard) => void;
  onHandOff: (driver: LogisticsDriver) => void;
  onReject: (problem: DeskProblem) => void;
  onRescue: (problem: DeskProblem) => void;
  onManyNewTimes: (problem: DeskProblem) => void;
  onDecide: (problem: DeskProblem, decision: "stop" | "return") => void;
  onOpenDriver: (driverId: string) => void;
};

export const PROBLEM_ICON: Record<ProblemKind, LucideIcon> = {
  vehicle_broken: Wrench,
  vehicle_rescue: Truck,
  vehicle_unsafe: TriangleAlert,
  visit_failed: UserX,
  unassigned_overdue: Inbox,
  return_request: Undo2,
  driver_overdue: Clock3,
  stuck_en_route: Navigation,
  stuck_in_van: Package,
  stuck_handover: Warehouse,
  absent_holds: UserX,
  pause_overrun: PauseCircle,
  signal_lost: WifiOff,
  pickup_imbalance: Scale,
  missing_coords: MapPinOff,
};

export const problemTone = (p: Pick<DeskProblem, "kind" | "severity">): TodoTone =>
  p.kind === "missing_coords" ? "none" : p.severity === "bad" ? "red" : "amber";

/** Keng qator ustunlari: kim, nima bo'ldi, kimda, tugmalar. */
export const ROW_GRID =
  "@4xl:grid @4xl:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_minmax(0,1.2fr)_auto]";

export type RowAction = {
  key: string;
  label: string;
  icon: LucideIcon;
  to?: string;
  run?: () => void;
};

export const firstName = (d: LogisticsDriver) => d.workerName.trim().split(/\s+/)[0] ?? d.workerName;

export const giveLabel = (t: T, d: LogisticsDriver | null) =>
  d
    ? t(`${S}.action.giveTo`, { driver: firstName(d), driverTo: nameToUz(firstName(d)) })
    : t(`${S}.action.assign`);

/** Amal kodi → tugma. Ruxsati yo'q odamga tugma chiqmaydi (`null`). */
export function useActions(h: DeskHandlers) {
  const { t } = useTranslation();
  const { orders: canDispatch, customers: canPin } = useManagerAccess();
  const role = useAuthStore((s) => s.user?.role);
  const perms = useCompanyPermissions();
  const allowed = useCompanyAllowedActions();
  const intake = canAccessIntake(role, perms, allowed);
  const vehicles = canManageVehicles(role, perms, allowed);

  return (a: ProblemAction, p: DeskProblem, suggested: LogisticsDriver | null): RowAction | null => {
    const o = p.order;
    const label = t(`${S}.action.${a}`);
    switch (a) {
      case "openOrder":
      case "declined":
        return o ? { key: a, label, icon: ArrowRight, to: `/orders/${o.id}` } : null;
      case "openDriver":
        return p.driver
          ? { key: a, label, icon: Truck, run: () => h.onOpenDriver(p.driver!.workerId) }
          : null;
      case "intake":
        if (!intake) return o ? { key: a, label: t(`${S}.action.openOrder`), icon: ArrowRight, to: `/orders/${o.id}` } : null;
        return { key: a, label, icon: ArrowRight, to: intakePath(p) };
      case "setPin":
        return o && (o.ownAddress ? canDispatch : canPin)
          ? { key: a, label, icon: MapPin, run: () => h.onPin(o) }
          : null;
    }
    if (a === "stopVehicle" || a === "returnVehicle") {
      if (!vehicles) return null;
      const stop = a === "stopVehicle";
      return {
        key: a,
        label,
        icon: stop ? OctagonX : Warehouse,
        run: () => h.onDecide(p, stop ? "stop" : "return"),
      };
    }
    if (!canDispatch) return null;
    switch (a) {
      case "newTime":
        return o ? { key: a, label, icon: CalendarClock, run: () => h.onNewTime(o) } : null;
      case "assign":
        return o
          ? {
              key: a,
              label: p.failed ? t(`${S}.action.giveDriver`) : giveLabel(t, suggested),
              icon: UserPlus,
              run: () => h.onAssign(o, suggested?.workerId),
            }
          : null;
      case "reassign":
        return o ? { key: a, label, icon: UserPlus, run: () => h.onAssign(o) } : null;
      case "rescue":
        return { key: a, label, icon: Users, run: () => h.onRescue(p) };
      case "manyNewTimes":
        return { key: a, label, icon: CalendarClock, run: () => h.onManyNewTimes(p) };
      case "handOff":
        return p.driver ? { key: a, label, icon: Users, run: () => h.onHandOff(p.driver!) } : null;
      case "reject":
        return { key: a, label, icon: X, run: () => h.onReject(p) };
    }
  };
}

/** Yangi kelgan gilam va qaytgan gilam tsexda ikki alohida sahifada qabul qilinadi. */
export const intakePath = (p: DeskProblem): string =>
  p.item?.step === "returning" ? "/returned-orders" : "/intake";
