import { Link } from "react-router-dom";
import { AlertTriangle, Map as MapIcon, Phone, UserPlus } from "lucide-react";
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
  canMoveTo,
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
import { D, useDuration, useDriverSubline, useWhen } from "./logistics-hooks";
import { DriverAvatar, ToneDot } from "./logistics-ui";
import { DeskStateText } from "./DeskStateText";

/**
 * Haydovchi ochilganda — uning BUGUNGI ishi tartib bilan (hozirgisidan
 * boshlab) va har buyurtmada nima joyida emasligi. Jadval qatori faqat
 * bitta holatni aytadi; tafsilot shu yerda.
 */
export function DriverDetailSheet({
  driver,
  state,
  attention,
  eta,
  now,
  onClose,
  onReassign,
}: {
  driver: LogisticsDriver | null;
  state: DriverDeskState | null;
  attention: LogisticsAttentionItem[];
  eta: string | null;
  now: number;
  onClose: () => void;
  onReassign: (order: LogisticsOrderCard) => void;
}) {
  const { t } = useTranslation();
  const duration = useDuration();
  const when = useWhen();
  const subline = useDriverSubline();
  const byOrder = attentionIndex(attention).byOrder;
  const route = driver ? driverRoute(driver) : [];

  return (
    <Sheet open={!!driver} onOpenChange={(v) => !v && onClose()}>
      <SheetContent
        side="right"
        className="w-full gap-0 overflow-y-auto bg-background p-0 text-foreground sm:max-w-md"
      >
        {driver && state ? (
          <>
            <SheetHeader className="space-y-4 border-b border-border bg-card p-5 pr-12 text-left">
              <div className="flex items-center gap-3">
                <DriverAvatar name={driver.workerName} muted={state.tone === "off"} />
                <div className="min-w-0">
                  <SheetTitle className="truncate text-base">{driver.workerName}</SheetTitle>
                  <SheetDescription className="truncate text-xs">
                    {subline(driver)}
                  </SheetDescription>
                </div>
              </div>
              <div className="flex items-start gap-2.5 rounded-lg border border-border bg-background px-3 py-2.5">
                <ToneDot tone={state.tone} className="mt-1.5" />
                <DeskStateText state={state} eta={eta} />
              </div>
              <div className="flex gap-2">
                {driver.phone ? (
                  <Button asChild variant="outline" size="sm" className="flex-1">
                    <a href={`tel:${driver.phone}`}>
                      <Phone className="size-4" />
                      {t(`operations.logistics.attention.call`)}
                    </a>
                  </Button>
                ) : null}
                <Button asChild variant="outline" size="sm" className="flex-1">
                  <Link to={`/operations/logistics/map?driver=${driver.workerId}`}>
                    <MapIcon className="size-4" />
                    {t(`${D}.panel.map`)}
                  </Link>
                </Button>
              </div>
            </SheetHeader>

            <div className="space-y-3 p-5">
              <div className="flex items-baseline justify-between">
                <p className="text-sm font-semibold">{t(`${D}.panel.route`)}</p>
                {driver.doneToday > 0 ? (
                  <p className="text-xs text-muted-foreground">
                    {t(`${D}.drivers.doneToday`, { count: driver.doneToday })}
                  </p>
                ) : null}
              </div>
              {route.length === 0 ? (
                <p className="rounded-lg border border-border bg-card px-3 py-6 text-center text-sm text-muted-foreground">
                  {t(`${D}.panel.empty`)}
                </p>
              ) : (
                <ol className="divide-y divide-border overflow-hidden rounded-lg border border-border bg-card">
                  {route.map((o, i) => {
                    const issue = byOrder.get(o.id);
                    // Kechikish vaqt qatorida qizil bo'lib allaqachon turadi — takrorlanmasin.
                    const note =
                      issue && !(issue.kind === "driver_overdue" && o.late)
                        ? attentionCardNote(issue, t, duration)
                        : null;
                    const since = minutesSince(o.since, now);
                    const w = when(o, now);
                    return (
                      <li key={`${o.phase}-${o.id}`} className={cn("space-y-1 px-3 py-3", i === 0 && "bg-muted/30")}>
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-xs text-muted-foreground">
                            {stepLabel(t, o)}
                            {o.step !== "assigned" && since != null ? ` · ${duration(since)}` : ""}
                          </p>
                          <OrderBadges orderType={o.orderType} isUrgent={o.isUrgent} reason={null} />
                        </div>
                        <Link
                          to={`/orders/${o.id}`}
                          className="block truncate text-sm font-medium hover:underline"
                        >
                          #{o.orderNumber} · {o.customerName}
                        </Link>
                        {o.address ? (
                          <p className="truncate text-xs text-muted-foreground">{o.address}</p>
                        ) : null}
                        <p
                          className={cn(
                            "text-xs",
                            w.tone === "bad" ? "font-medium text-red-600 dark:text-red-400" : "text-muted-foreground",
                          )}
                        >
                          {w.text}
                        </p>
                        {note ? (
                          <p className="flex items-start gap-1.5 text-xs text-amber-800 dark:text-amber-200">
                            <AlertTriangle className="mt-px size-3.5 shrink-0" />
                            {note}
                          </p>
                        ) : null}
                        {canMoveTo(o, "") ? (
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            className="-ml-2 h-7 gap-1.5 text-xs"
                            onClick={() => onReassign(o)}
                          >
                            <UserPlus className="size-3.5" />
                            {t(`operations.logistics.attention.reassign`)}
                          </Button>
                        ) : null}
                      </li>
                    );
                  })}
                </ol>
              )}
            </div>
          </>
        ) : null}
      </SheetContent>
    </Sheet>
  );
}
