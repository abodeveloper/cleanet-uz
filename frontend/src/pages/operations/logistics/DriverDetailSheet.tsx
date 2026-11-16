import { assignSourceKey } from "@/modules/dispatch";
import { Link } from "react-router-dom";
import {
  AlertTriangle,
  Clock3,
  Inbox,
  Map as MapIcon,
  MapPin,
  Navigation,
  Package,
  Phone,
  Truck,
  UserPlus,
  Users,
  Warehouse,
  type LucideIcon,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import {
  attentionCardNote,
  attentionIndex,
  canHandOff,
  driverRoute,
  minutesSince,
  stepLabel,
  type DriverDeskState,
  type LogisticsAttentionItem,
  type LogisticsDriver,
  type LogisticsOrderCard,
} from "@/modules/operations";
import { cn } from "@/lib/utils";
import { useTranslation } from "@/i18n";
import { OrderBadges } from "@/pages/tasks/taskCardParts";
import { D, L, useDuration, useDriverSubline, useSideIssue, useWhen } from "./logistics-hooks";
import { DriverAvatar, ToneDot } from "./logistics-ui";
import { DeskStateText } from "./DeskStateText";
import { useManagerAccess } from '@/lib/use-manager-access';

/**
 * Haydovchi ochilganda — kim, hozir nima qilyapti va BUGUNGI ishi TURI
 * bo'yicha: «Yetkazish» va «Olib kelish» alohida bo'lim, har biri reys
 * tartibida. Ilgari hamma buyurtma kulrang fonda kulrang qutilarda
 * aralash turardi — foydalanuvchi «ko'rinishi yoqmayapti» degan.
 */
export function DriverDetailSheet({
  driver,
  state,
  attention,
  eta,
  now,
  onClose,
  onReassign,
  onHandOff,
}: {
  driver: LogisticsDriver | null;
  state: DriverDeskState | null;
  attention: LogisticsAttentionItem[];
  eta: string | null;
  now: number;
  onClose: () => void;
  onReassign: (order: LogisticsOrderCard) => void;
  /** Hamma berib bo'ladiganini boshqasiga (mashina buzildi). */
  onHandOff: (driver: LogisticsDriver, orders: LogisticsOrderCard[], staying: LogisticsOrderCard[]) => void;
}) {
  const { t } = useTranslation();
  const { orders: canDispatch } = useManagerAccess();
  const subline = useDriverSubline();
  const sideIssue = useSideIssue({ attention });
  const byOrder = attentionIndex(attention).byOrder;
  const route = driver ? driverRoute(driver) : [];
  const current = state?.order?.id ?? null;
  const movable = route.filter(canHandOff);
  const staying = route.filter((o) => !canHandOff(o));
  const sections = [
    { key: "delivery" as const, icon: Truck, title: t(`${L}.phaseDelivery`), orders: route.filter((o) => o.phase === "delivery") },
    { key: "pickup" as const, icon: Inbox, title: t(`${L}.phasePickup`), orders: route.filter((o) => o.phase === "pickup") },
  ].filter((s) => s.orders.length > 0);

  return (
    <Sheet open={!!driver} onOpenChange={(v) => !v && onClose()}>
      <SheetContent
        side="right"
        className="w-full gap-0 overflow-y-auto bg-card p-0 text-foreground sm:max-w-md [&>section:last-of-type]:min-h-full"
      >
        {driver && state ? (
          <>
            <SheetHeader className="space-y-4 p-5 pr-12 text-left">
              <div className="flex items-center gap-3.5">
                <DriverAvatar
                  name={driver.workerName}
                  avatarUrl={driver.avatarUrl}
                  muted={state.tone === "off"}
                  size="lg"
                />
                <div className="min-w-0">
                  <SheetTitle className="truncate text-lg">{driver.workerName}</SheetTitle>
                  <SheetDescription className="truncate text-sm">
                    {subline(driver) || driver.phone}
                  </SheetDescription>
                </div>
              </div>
              <div className="flex items-start gap-2.5 rounded-xl border border-border px-3.5 py-3">
                <ToneDot tone={state.tone} className="mt-1.5" />
                <DeskStateText state={state} eta={eta} issue={sideIssue(driver, state)} />
              </div>
              <div className="grid grid-cols-2 gap-2">
                {driver.phone ? (
                  <Button asChild variant="outline">
                    <a href={`tel:${driver.phone}`}>
                      <Phone className="size-4" />
                      {t(`${L}.attention.call`)}
                    </a>
                  </Button>
                ) : null}
                <Button asChild variant="outline" className={cn(!driver.phone && "col-span-2")}>
                  <Link to={`/operations/logistics/map?driver=${driver.workerId}`}>
                    <MapIcon className="size-4" />
                    {t(`${D}.panel.map`)}
                  </Link>
                </Button>
                {/* Mashina buzildi / haydovchi ishni davom ettira olmaydi:
                    buyurtmalarni birma-bir emas, bitta amal bilan. */}
                {canDispatch && movable.length > 1 ? (
                  <Button
                    type="button"
                    variant="outline"
                    className="col-span-2"
                    onClick={() => onHandOff(driver, movable, staying)}
                  >
                    <Users className="size-4" />
                    {t(`${L}.handOff.button`, { count: movable.length })}
                  </Button>
                ) : null}
              </div>
            </SheetHeader>

            {sections.length === 0 ? (
              <p className="border-t border-border px-5 py-8 text-center text-sm text-muted-foreground">
                {t(`${D}.panel.empty`)}
              </p>
            ) : (
              sections.map((section) => (
                <section key={section.key} className="space-y-2.5 border-t border-border bg-muted/40 px-4 py-4">
                  <p className="flex items-center gap-2 px-1 text-sm font-semibold">
                    <section.icon className="size-4 text-muted-foreground" />
                    {section.title}
                    <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-medium tabular-nums text-muted-foreground">
                      {section.orders.length}
                    </span>
                  </p>
                  <ol className="space-y-2">
                    {section.orders.map((o) => (
                      <OrderRow
                        key={o.id}
                        order={o}
                        current={o.id === current}
                        issue={byOrder.get(o.id)}
                        now={now}
                        onReassign={onReassign}
                      />
                    ))}
                  </ol>
                </section>
              ))
            )}
            {driver.doneToday > 0 ? (
              <p className="border-t border-border px-5 py-3 text-xs text-muted-foreground">
                {t(`${D}.drivers.doneToday`, { count: driver.doneToday })}
              </p>
            ) : null}
          </>
        ) : null}
      </SheetContent>
    </Sheet>
  );
}

/**
 * Qadam belgisi — kartaning chap tomonidagi YAGONA rangli element
 * (qolgani kulrang matn: rang-barang karta «bachkana» deb rad etilgan).
 */
const STEP_ICON: Record<LogisticsOrderCard["step"], { icon: LucideIcon; tone: string }> = {
  en_route: { icon: Navigation, tone: "bg-sky-500/10 text-sky-600 dark:text-sky-300" },
  in_van: { icon: Package, tone: "bg-primary/10 text-primary" },
  handed_over: { icon: Warehouse, tone: "bg-amber-500/10 text-amber-700 dark:text-amber-300" },
  returning: { icon: Warehouse, tone: "bg-amber-500/10 text-amber-700 dark:text-amber-300" },
  assigned: { icon: Clock3, tone: "bg-muted text-muted-foreground" },
  pool: { icon: Clock3, tone: "bg-muted text-muted-foreground" },
};

/** Bitta buyurtma — alohida karta: qadam belgisi, raqam va mijoz, vaqt va manzil. */
function OrderRow({
  order: o,
  current,
  issue,
  now,
  onReassign,
}: {
  order: LogisticsOrderCard;
  current: boolean;
  issue: LogisticsAttentionItem | undefined;
  now: number;
  onReassign: (order: LogisticsOrderCard) => void;
}) {
  const { t } = useTranslation();
  const duration = useDuration();
  const when = useWhen();
  const { orders: canDispatch } = useManagerAccess();
  const since = minutesSince(o.since, now);
  const w = when(o, now);
  const step = STEP_ICON[o.step];
  // Kechikish vaqt qatorida qizil bo'lib turadi — izohda takrorlanmasin.
  const note =
    issue && !(issue.kind === "driver_overdue" && o.late) ? attentionCardNote(issue, t, duration) : null;
  return (
    <li
      className={cn(
        "rounded-xl border bg-card p-3 transition-shadow hover:shadow-sm",
        current ? "border-primary/60 ring-1 ring-primary/20" : "border-border",
      )}
    >
      <div className="flex gap-3">
        <span className={cn("flex size-9 shrink-0 items-center justify-center rounded-lg", step.tone)}>
          <step.icon className="size-4" />
        </span>
        <div className="min-w-0 flex-1 space-y-1.5">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <Link to={`/orders/${o.id}`} className="block truncate text-sm font-semibold hover:underline">
                № {o.orderNumber} · {o.customerName}
              </Link>
              <p className="text-xs text-muted-foreground">
                {stepLabel(t, o)}
                {o.step !== "assigned" && since != null ? ` · ${duration(since)}` : ""}
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              {current ? (
                <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[11px] font-medium text-primary">
                  {t(`${D}.panel.current`)}
                </span>
              ) : null}
              {/* Kim bergani: pin — tizim/haydovchi tegmaydi. */}
              {assignSourceKey(o.assignSource) ? (
                <Badge
                  variant={o.assignSource === "manual" ? "default" : "muted"}
                  className="text-[10px]"
                >
                  {t(assignSourceKey(o.assignSource)!)}
                </Badge>
              ) : null}
              <OrderBadges orderType={o.orderType} isUrgent={o.isUrgent} reason={null} />
            </div>
          </div>
          <p
            className={cn(
              "flex items-center gap-1.5 text-xs",
              w.tone === "bad" ? "font-medium text-red-600 dark:text-red-400" : "text-muted-foreground",
            )}
          >
            <Clock3 className="size-3.5 shrink-0" />
            {w.text}
          </p>
          {o.address ? (
            <p className="flex items-start gap-1.5 text-xs text-muted-foreground">
              <MapPin className="mt-px size-3.5 shrink-0" />
              <span className="line-clamp-2">{o.address}</span>
            </p>
          ) : null}
          {note ? (
            <p className="flex items-start gap-1.5 text-xs text-amber-800 dark:text-amber-200">
              <AlertTriangle className="mt-px size-3.5 shrink-0" />
              {note}
            </p>
          ) : null}
          {canDispatch && canHandOff(o) ? (
            <div className="pt-1">
              <Button type="button" size="sm" variant="outline" className="h-7 gap-1.5 text-xs" onClick={() => onReassign(o)}>
                <UserPlus className="size-3.5" />
                {t(`${L}.attention.reassign`)}
              </Button>
            </div>
          ) : null}
        </div>
      </div>
    </li>
  );
}
