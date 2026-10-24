import {
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Gauge,
  History,
  Hourglass,
  KeyRound,
  Navigation,
  OctagonX,
  ParkingSquare,
  Route,
  WifiOff,
  type LucideIcon,
} from "lucide-react";
import {
  ALERT_EVENTS,
  VEHICLE_HISTORY_DAYS,
  buildTimeline,
  shiftDay,
  vehicleDurationText,
  type TimelineItem,
  type VehicleDayHistory,
} from "@/modules/driver-tracking";
import { LoadingState } from "@/components/common";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useFormatDate, useTranslation } from "@/i18n";
import { VehicleSection } from "./VehicleSection";

const timeFmt = new Intl.DateTimeFormat("uz-UZ", {
  timeZone: "Asia/Tashkent",
  hour: "2-digit",
  minute: "2-digit",
});
const hm = (iso: string) => timeFmt.format(new Date(iso));

/**
 * Tanlangan KUN: nima qildi — to'rtta raqam (yurgan km, yo'lda, salt
 * turish, dvigatel) va xronologiya (safar → to'xtash → hodisa, vaqt
 * bo'yicha). Raqam — xulosa, xronologiya — uning isboti. ACC ulanmagan
 * trackerda salt turish va dvigatel «—» (noma'lum), «0» emas.
 */
export function VehicleDaySection({
  day,
  today,
  onDayChange,
  history,
  loading,
}: {
  day: string;
  today: string;
  onDayChange: (day: string) => void;
  history: VehicleDayHistory | undefined;
  loading: boolean;
}) {
  const { t } = useTranslation();
  const { formatDateAbsolute } = useFormatDate();
  const yesterday = shiftDay(today, -1);
  const label =
    day === today
      ? t("vehicles.day.today")
      : day === yesterday
        ? t("vehicles.day.yesterday")
        : formatDateAbsolute(day);
  const minDay = shiftDay(today, -VEHICLE_HISTORY_DAYS);
  const duration = (m: number | null | undefined) =>
    vehicleDurationText(t, m ?? null);
  const timeline = history ? buildTimeline(history) : [];
  // Harakatsiz kun — to'rtta «0 km · 0 daqiqa · — · —» katagi o'rniga bitta
  // jumla: ular xuddi shu gapni raqam bilan takrorlardi.
  const idleDay =
    Boolean(history) &&
    history!.distanceKm === 0 &&
    history!.stats.movingMinutes === 0 &&
    history!.trips.length === 0;

  return (
    <section className="space-y-3">
      <div className="flex items-center justify-between rounded-lg border border-border/60">
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="h-9 w-9"
          onClick={() => onDayChange(shiftDay(day, -1))}
          disabled={day <= minDay}
          aria-label={t("vehicles.day.prev")}
        >
          <ChevronLeft className="size-4" />
        </Button>
        <span className="text-sm font-semibold">{label}</span>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="h-9 w-9"
          onClick={() => onDayChange(shiftDay(day, 1))}
          disabled={day >= today}
          aria-label={t("vehicles.day.next")}
        >
          <ChevronRight className="size-4" />
        </Button>
      </div>

      {loading && !history ? (
        <LoadingState bare />
      ) : (
        <>
          {idleDay ? (
            <div className="flex items-center gap-3 rounded-xl bg-muted/50 px-3 py-3 text-sm text-muted-foreground">
              <ParkingSquare className="size-4 shrink-0" />
              {t("vehicles.day.noMovement")}
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-2">
              <Stat
                icon={Route}
                label={t("vehicles.stat.distance")}
                value={`${String(history?.distanceKm ?? 0).replace(".", ",")} km`}
              />
              <Stat
                icon={Navigation}
                label={t("vehicles.stat.moving")}
                value={duration(history?.stats.movingMinutes ?? 0)}
              />
              <Stat
                icon={Hourglass}
                label={t("vehicles.stat.idle")}
                value={duration(history?.stats.idleMinutes)}
                warn={(history?.stats.idleMinutes ?? 0) >= 30}
              />
              <Stat
                icon={Gauge}
                label={t("vehicles.stat.engine")}
                value={duration(history?.stats.engineMinutes)}
              />
            </div>
          )}

          {/* Harakatsiz va hodisasiz kun — yuqoridagi jumla yetarli. */}
          {idleDay && timeline.length === 0 ? null : (
            <VehicleSection
              bare
              icon={History}
              title={t("vehicles.timeline.title")}
            >
              {timeline.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  {t("vehicles.timeline.empty")}
                </p>
              ) : (
                <ol className="relative ml-3 space-y-0.5 border-l border-border/70 pl-4">
                  {timeline.map((item) => (
                    <TimelineRow
                      key={`${item.kind}-${item.at}`}
                      item={item}
                      duration={duration}
                    />
                  ))}
                </ol>
              )}
            </VehicleSection>
          )}
        </>
      )}
    </section>
  );
}

function TimelineRow({
  item,
  duration,
}: {
  item: TimelineItem;
  duration: (m: number) => string;
}) {
  const { t } = useTranslation();
  if (item.kind === "trip") {
    return (
      <Row icon={Navigation} time={`${hm(item.at)}–${hm(item.to)}`}>
        <span className="font-medium">
          {t("vehicles.timeline.trip", {
            km: String(item.distanceKm).replace(".", ","),
          })}
        </span>
        <span className="text-muted-foreground">
          {" "}
          · {t("vehicles.timeline.maxSpeed", { speed: item.maxSpeedKmh })}
        </span>
      </Row>
    );
  }
  if (item.kind === "stop") {
    return (
      <Row
        icon={ParkingSquare}
        time={`${hm(item.at)}–${hm(item.to)}`}
        tone={item.engineOn ? "warn" : "muted"}
      >
        <span>
          {t("vehicles.timeline.stop", { duration: duration(item.minutes) })}
        </span>
        {item.engineOn ? (
          <span> · {t("vehicles.timeline.engineOn")}</span>
        ) : null}
      </Row>
    );
  }
  if (item.kind === "engine") {
    const stop = item.action === "stop";
    return (
      <Row
        icon={stop ? OctagonX : KeyRound}
        time={hm(item.at)}
        tone={item.status === "failed" ? "muted" : stop ? "warn" : "default"}
      >
        <span className={item.status === "failed" ? undefined : "font-medium"}>
          {t(
            stop
              ? "vehicles.engine.timeline.stop"
              : "vehicles.engine.timeline.resume",
            {
              name: item.byName ?? "—",
            },
          )}
        </span>
        <span className="text-muted-foreground">
          {" "}
          · {t(`vehicles.engine.timeline.status.${item.status}`)}
          {item.reason ? ` · ${item.reason}` : ""}
        </span>
      </Row>
    );
  }
  const alert = ALERT_EVENTS.has(item.event);
  return (
    <Row
      icon={item.event === "offline" ? WifiOff : AlertTriangle}
      time={hm(item.at)}
      tone={alert ? "warn" : "muted"}
    >
      <span className={alert ? "font-medium" : undefined}>
        {t(`vehicles.event.${item.event}`)}
      </span>
    </Row>
  );
}

function Row({
  icon: Icon,
  time,
  tone = "default",
  children,
}: {
  icon: typeof Navigation;
  time: string;
  tone?: "default" | "muted" | "warn";
  children: React.ReactNode;
}) {
  return (
    <li className="relative flex items-start gap-2.5 py-1.5 text-sm">
      <span
        className={cn(
          "absolute -left-[25px] top-1.5 flex size-[18px] items-center justify-center rounded-full border bg-card",
          tone === "warn"
            ? "border-amber-500 text-amber-600"
            : "border-border text-muted-foreground",
        )}
      >
        <Icon className="size-2.5" />
      </span>
      <span className="w-[86px] shrink-0 tabular-nums text-xs text-muted-foreground">
        {time}
      </span>
      <span
        className={cn(
          "min-w-0 flex-1",
          tone === "warn" && "text-amber-600",
          tone === "muted" && "text-foreground/80",
        )}
      >
        {children}
      </span>
    </li>
  );
}

function Stat({
  icon: Icon,
  label,
  value,
  warn,
}: {
  icon: LucideIcon;
  label: string;
  value: string;
  warn?: boolean;
}) {
  return (
    <div className="rounded-xl bg-muted/50 px-3 py-2.5">
      <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
        <Icon className={cn("size-3.5", warn && "text-amber-600")} />
        {label}
      </p>
      <p
        className={cn(
          "mt-0.5 text-base font-semibold tabular-nums",
          warn && "text-amber-600",
        )}
      >
        {value}
      </p>
    </div>
  );
}
