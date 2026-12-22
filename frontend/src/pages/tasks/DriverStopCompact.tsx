import { lowerFirst } from '@/modules/text/join-text';
import { Clock, MapPin, Navigation, Phone } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { HintTooltip } from "@/components/common/HintTooltip";
import { useTranslation } from "@/i18n";
import {
  buildRouteLink,
  hasMapCoordinates,
  parseMapCoordinate,
} from "@/lib/map-utils";
import { normalizePhone } from "@/lib/phone";
import { cn, orderCardHighlightClass } from "@/lib/utils";
import { useNavigationApp } from "@/modules/companies";
import type { DriverTask } from "@/modules/orders";
import {
  routeStateLabel,
  routeStopEta,
  routeStopKm,
  type RouteStopEstimate,
} from "@/modules/orders/utils/driver-route-plan";
import { formatRemaining } from "@/modules/notifications/lib/notification-format";
import {
  describeTimeWindow,
  orderTimeWindow,
} from "@/modules/orders/utils/time-window";
import {
  InfoPanel,
  InfoRow,
  TaskCardOrderRef,
  type InfoIconTone,
} from "./taskCardParts";
import { isDutyActive, useMyDuty } from "@/modules/dispatch";
import { addressText } from "@/modules/customers/address-details";
import { PhaseBadge } from "@/pages/operations/logistics/logistics-ui";
import { ExpandToggle } from "./RouteStopControls";
import { DriverStopCompactPrimary } from "./DriverStopCompactPrimary";

/**
 * Reysdagi YIG'ILGAN manzil — haydovchi bir qarashda butun reysni ko'rsin.
 * Yo'l savollari + qo'ng'iroq/navigatsiya + BITTA keyingi amal (olish,
 * yo'ldaman…). Buyum/to'lov — ochilganda.
 */
export function DriverStopCompact({
  task,
  phase,
  stage,
  routeIndex,
  routeTotal,
  routeEstimate,
  onExpand,
  outsideRoute = false,
  showPhase = false,
}: {
  task: DriverTask;
  phase: "pickup" | "delivery";
  stage?: string;
  routeIndex: number;
  routeTotal: number;
  routeEstimate?: RouteStopEstimate;
  onExpand: () => void;
  /** Reysdan tashqari bo'lim (ertaga, keyinroq, vaqtsiz): raqam va «Keyingi» yo'q. */
  outsideRoute?: boolean;
  /** «Bugungi reys» — olib kelish va yetkazish aralash, tur belgisi kerak. */
  showPhase?: boolean;
}) {
  const { t } = useTranslation();
  const app = useNavigationApp();
  // Ish kuni ochilmaganda reja ko'rinadi — qo'ng'iroq/navigatsiya yo'q.
  const dutyActive = isDutyActive(useMyDuty().data);
  const lat = parseMapCoordinate(task.customer?.locationLat);
  const lng = parseMapCoordinate(task.customer?.locationLng);
  const hasCoords =
    lat != null &&
    lng != null &&
    hasMapCoordinates(task.customer?.locationLat, task.customer?.locationLng);
  // Qidiruvdan olingan nuqta — yig'ilgan kartada ham aytiladi.
  const approxPin = hasCoords && task.customer?.locationApprox === true;
  const tel = normalizePhone(task.customer?.phoneNumber ?? "");
  const agreed = describeTimeWindow(t, orderTimeWindow(task, phase));
  const first = !outsideRoute && routeIndex === 0;
  const eta = routeStopEta(t, routeEstimate);
  const km = routeStopKm(t, routeEstimate, {
    first,
    from: routeEstimate?.from ?? null,
  });
  const state = routeStateLabel(t, routeEstimate, (m) => formatRemaining(m, t));
  const address = addressText([
    task.customer?.address,
    task.customer?.addressDetails,
  ]);

  return (
    <Card
      className={cn(
        // Hoverda faqat SOYA: fon kulranglashsa karta sahifa foniga
        // qo'shilib ketardi, hoshiya rangi o'zgarsa shoshilinch/tezkor
        // kartaning qizil/sariq chizig'i yo'qolardi.
        "overflow-clip transition-shadow hover:shadow-md",
        orderCardHighlightClass({
          orderType: task.orderType,
          isUrgent: task.isUrgent,
          status: task.status,
        }),
      )}
    >
      <div
        role="button"
        tabIndex={0}
        aria-expanded={false}
        onClick={(e) => {
          // Ichidagi havola va tugmalar o'z ishini qilsin.
          if ((e.target as HTMLElement).closest("a,button")) return;
          onExpand();
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            onExpand();
          }
        }}
        className="cursor-pointer p-4"
      >
        {/* Sarlavha qatori: o'rin, buyurtma, strelka. */}
        <div className="flex items-center gap-3">
          {outsideRoute ? null : (
            <span
              className="inline-flex size-8 shrink-0 items-center justify-center rounded-full bg-muted text-sm font-semibold tabular-nums text-foreground/80 dark:bg-white/10"
              aria-label={t("tasks.driver.routeStop", {
                n: routeIndex + 1,
                total: routeTotal,
              })}
            >
              {routeIndex + 1}
            </span>
          )}

          <div className="flex min-w-0 flex-1 items-center gap-2">
            <TaskCardOrderRef
              orderNumber={task.orderNumber}
              customerName={task.customer?.fullName ?? "—"}
              orderHref={`/orders/${task.id}`}
            />
            {showPhase ? <PhaseBadge phase={phase} /> : null}
          </div>

          <div className="shrink-0">
            <ExpandToggle expanded={false} onClick={onExpand} />
          </div>
        </div>
        {/* Tana telefonda TO'LIQ enda (raqam ustuni uni toraytirib, matn
            uch qatorga sinardi), kompyuterda raqam ostidan suriladi. */}
        <div className={cn(!outsideRoute && "sm:pl-11")}>
          {/* To'liq kartadagi `InfoPanel` uslubi (ikonka o'rami, kichik
                yorliq, qalin qiymat, ostida izoh) — ikki karta bir oila.
                VAQT: kelishilgan + taxmin va holat; JOY: manzil + qancha yo'l.
                Avval hammasi bir xil mayda kulrang matn edi va qorishib
                ketardi (foydalanuvchi rad etgan). Rang FAQAT holatda. */}
          <div className="mt-3">
            <InfoPanel>
              <InfoRow
                icon={Clock}
                iconTone={STATE_TONE[routeEstimate?.state ?? "none"]}
                label={t("timeWindow.label")}
                value={agreed ?? t("timeWindow.notAgreed")}
                hint={
                  eta || routeEstimate || first ? (
                    <>
                      {first ? (
                        <span className="font-semibold text-primary">
                          {t("tasks.driver.routeNext")}
                        </span>
                      ) : null}
                      {first && (eta || routeEstimate) ? ", " : null}
                      {eta ??
                        (routeEstimate ? t("tasks.driver.routeNoPin") : null)}
                      {state && routeEstimate?.state ? (
                        <span
                          className={cn(
                            "font-medium",
                            STATE_TEXT[routeEstimate.state],
                          )}
                        >
                          {", "}
                          {lowerFirst(state)}
                        </span>
                      ) : null}
                    </>
                  ) : undefined
                }
              />
              <InfoRow
                icon={MapPin}
                iconTone="neutral"
                label={t("common.fields.address")}
                value={<span className="line-clamp-2">{address || "—"}</span>}
                hint={
                  approxPin ? (
                    <>
                      <span className="font-medium text-amber-700 dark:text-amber-400">
                        {t("customers.location.pinApproxShort")}
                      </span>
                      {km ? `, ${km}` : null}
                    </>
                  ) : (
                    (km ?? undefined)
                  )
                }
              />
            </InfoPanel>
          </div>
          {/* Ish kunida — qo'ng'iroq/navigatsiya; aks holda faqat reja. */}
          {dutyActive ? (
            <div className="mt-3 grid grid-cols-2 gap-2 sm:flex">
              <StopAction
                icon={Phone}
                label={t("tasks.driver.callShort")}
                href={tel ? `tel:${tel}` : null}
                disabledHint={t("tasks.driver.noPhoneHint")}
              />
              <StopAction
                icon={Navigation}
                label={t("customers.location.navigate")}
                href={hasCoords ? buildRouteLink(lat!, lng!, app) : null}
                external
                disabledHint={t("tasks.driver.noPinHint")}
              />
            </div>
          ) : null}
        </div>
      </div>
      {/* Asosiy amallar — ochilgan kartadagi pastki footer bilan bir xil. */}
      <DriverStopCompactPrimary task={task} phase={phase} stage={stage} />
    </Card>
  );
}

function StopAction({
  icon: Icon,
  label,
  href,
  external,
  disabledHint,
}: {
  icon: typeof Phone;
  label: string;
  href: string | null;
  external?: boolean;
  disabledHint: string;
}) {
  if (!href) {
    return (
      <HintTooltip label={disabledHint}>
        {/* O'chiq tugma hover hodisasini bermaydi — tooltip o'ramga osiladi. */}
        <span tabIndex={0} className="inline-flex">
          <Button
            size="sm"
            variant="outline"
            disabled
            className="w-full sm:w-auto"
          >
            <Icon />
            {label}
          </Button>
        </span>
      </HintTooltip>
    );
  }
  return (
    <Button asChild size="sm" variant="outline" className="w-full sm:w-auto">
      <a
        href={href}
        {...(external ? { target: "_blank", rel: "noreferrer" } : {})}
      >
        <Icon />
        {label}
      </a>
    </Button>
  );
}

/** Holat — ikonka o'rami va izoh matni BIR rangda (qatorda bitta urg'u). */
const STATE_TONE: Record<"ok" | "tight" | "late" | "none", InfoIconTone> = {
  ok: "green",
  tight: "amber",
  late: "rose",
  none: "neutral",
};
const STATE_TEXT = {
  ok: "text-emerald-600 dark:text-emerald-400",
  tight: "text-amber-600 dark:text-amber-400",
  late: "text-destructive",
} as const;
