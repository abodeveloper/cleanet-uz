import { createContext, useContext, useState } from "react";
import {
  AlertTriangle,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Clock,
  Gauge,
  History,
  Hourglass,
  KeyRound,
  LogIn,
  LogOut,
  Navigation,
  OctagonX,
  ParkingSquare,
  Route,
  WifiOff,
  type LucideIcon,
  MapPin,
} from "lucide-react";
import {
  ALERT_EVENTS,
  VEHICLE_HISTORY_DAYS,
  buildTimeline,
  collapseTimeline,
  hiddenNotableCount,
  dayWorkSpan,
  isIdleDay,
  shiftDay,
  vehicleDurationText,
  type TimelineItem,
  type VehicleDayHistory,
  overspeedText,
  splitPlaceName,
  usePlaceNames,
} from "@/modules/driver-tracking";
import { LoadingState } from "@/components/common";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useTranslation } from "@/i18n";
import { VehicleShiftList } from "./VehicleDriverSection";
import { useDayLabel } from "./use-day-label";
import { VehicleSection } from "./VehicleSection";

const timeFmt = new Intl.DateTimeFormat("uz-UZ", {
  timeZone: "Asia/Tashkent",
  hour: "2-digit",
  minute: "2-digit",
});
const hm = (iso: string) => timeFmt.format(new Date(iso));

/**
 * «Kun tarixi» — TANLANGAN kun haqida hamma narsa bitta bo'limda: kun
 * tanlovi sarlavhada (u faqat shu bo'lim va xaritaga ta'sir qiladi),
 * raqamlar, kim haydagani va xronologiya. «Hozir» bloki undan mustaqil:
 * ilgari kun tanlovi ustun o'rtasida turar va qaysi blok kunga, qaysi biri
 * hozirga tegishli ekani bilinmasdi. ACC ulanmagan trackerda salt turish va
 * dvigatel «—» (noma'lum), «0» emas.
 */
export function VehicleDaySection({
  day,
  today,
  onDayChange,
  history,
  loading,
  onPickTime,
}: {
  day: string;
  today: string;
  onDayChange: (day: string) => void;
  history: VehicleDayHistory | undefined;
  loading: boolean;
  /** Qator bosilsa — xaritada o'sha payt (yo'lni qayta o'ynatish shu kadrda). */
  onPickTime?: (at: string) => void;
}) {
  const { t } = useTranslation();
  const label = useDayLabel(day, today);
  const [expanded, setExpanded] = useState(false);
  const minDay = shiftDay(today, -VEHICLE_HISTORY_DAYS);
  const duration = (m: number | null | undefined) =>
    vehicleDurationText(t, m ?? null);
  const timeline = history ? buildTimeline(history) : [];
  const idleDay = isIdleDay(history);
  const workSpan = dayWorkSpan(history);
  const shown = collapseTimeline(timeline, expanded);
  const hiddenNotable = hiddenNotableCount(timeline, expanded);
  // To'xtash joyi so'z bilan — «qayerda turdi?» xaritaga qaramasdan.
  const placeOf = usePlaceNames(
    timeline.map((i) => (i.kind === "stop" ? i : null)),
  );

  return (
    <VehicleSection
      icon={History}
      title={t("vehicles.history.title")}
      action={
        <div className="flex items-center rounded-lg border border-border/60">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="size-8"
            onClick={() => {
              setExpanded(false);
              onDayChange(shiftDay(day, -1));
            }}
            disabled={day <= minDay}
            aria-label={t("vehicles.day.prev")}
          >
            <ChevronLeft className="size-4" />
          </Button>
          <span className="min-w-[96px] px-1 text-center text-sm font-medium">
            {label}
          </span>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="size-8"
            onClick={() => {
              setExpanded(false);
              onDayChange(shiftDay(day, 1));
            }}
            disabled={day >= today}
            aria-label={t("vehicles.day.next")}
          >
            <ChevronRight className="size-4" />
          </Button>
        </div>
      }
    >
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
                icon={Clock}
                label={t("vehicles.stat.workSpan")}
                value={
                  workSpan ? `${hm(workSpan.from)} – ${hm(workSpan.to)}` : "—"
                }
              />
            </div>
          )}

          <VehicleShiftList history={history} />

          {/* Harakatsiz va hodisasiz kun — yuqoridagi jumla yetarli. */}
          {timeline.length > 0 ? (
            <div className="space-y-1.5">
              <p className="text-xs text-muted-foreground">
                {t("vehicles.history.timeline")}
              </p>
              {/* Vertikal chiziq ikonkalar ortidan o'tadi — kun bitta yo'l bo'lib o'qiladi. */}
              <ol className="relative before:absolute before:bottom-4 before:left-4 before:top-4 before:w-px before:bg-border">
                {shown.map((item) => (
                  <PickContext.Provider
                    key={`${item.kind}-${item.at}`}
                    value={onPickTime}
                  >
                    <TimelineRow
                      item={item}
                      duration={duration}
                      place={item.kind === "stop" ? placeOf(item) : null}
                    />
                  </PickContext.Provider>
                ))}
              </ol>
              {timeline.length > shown.length || expanded ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className={cn(
                    "w-full text-muted-foreground",
                    hiddenNotable > 0 &&
                      !expanded &&
                      "text-amber-700 dark:text-amber-500",
                  )}
                  onClick={() => setExpanded((v) => !v)}
                >
                  {expanded ? (
                    <ChevronUp className="size-4" />
                  ) : (
                    <ChevronDown className="size-4" />
                  )}
                  {expanded
                    ? t("vehicles.history.showLess")
                    : hiddenNotable > 0
                      ? t("vehicles.history.showAllNotable", {
                          count: timeline.length,
                          notable: hiddenNotable,
                        })
                      : t("vehicles.history.showAll", {
                          count: timeline.length,
                        })}
                </Button>
              ) : null}
            </div>
          ) : null}
        </>
      )}
    </VehicleSection>
  );
}

type Tone = "trip" | "muted" | "warn" | "danger" | "ok";

const ICON_TONE: Record<Tone, string> = {
  trip: "bg-primary/10 text-primary",
  muted: "bg-muted text-muted-foreground",
  warn: "bg-amber-500/15 text-amber-600",
  danger: "bg-destructive/10 text-destructive",
  ok: "bg-emerald-500/10 text-emerald-600",
};

/** Kichik belgi: davomiylik, eng yuqori tezlik, ogohlantirish. */
function Chip({
  children,
  tone = "muted",
}: {
  children: React.ReactNode;
  tone?: "muted" | "warn" | "danger";
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 whitespace-nowrap rounded-md px-1.5 py-0.5 text-[11px] font-medium",
        tone === "muted" && "bg-muted text-muted-foreground",
        tone === "warn" && "bg-amber-500/10 text-amber-700 dark:text-amber-500",
        tone === "danger" && "bg-destructive/10 text-destructive",
      )}
    >
      {children}
    </span>
  );
}

const minutesBetween = (from: string, to: string) =>
  Math.max(0, Math.round((Date.parse(to) - Date.parse(from)) / 60_000));

/**
 * Xronologiya qatori: rangli ikonka (nima bo'ldi), sarlavha, o'ngda vaqt va
 * ostida BELGILAR (davomiylik, eng yuqori tezlik, «Dvigatel yoniq turdi»).
 * Ilgari hammasi bitta «To'xtash · 30 daqiqa · dvigatel yoniq» satri edi —
 * holatlar bir-biridan ajralmas, «km/soat» ikkinchi qatorga uzilib ketardi.
 */
function TimelineRow({
  item,
  duration,
  place,
}: {
  item: TimelineItem;
  duration: (m: number) => string;
  /** To'xtash joyining nomi (qishloq, mahalla), bo'lsa. */
  place?: string | null;
}) {
  const { t } = useTranslation();
  if (item.kind === "trip") {
    return (
      <Row
        at={item.at}
        icon={Navigation}
        tone="trip"
        time={`${hm(item.at)}–${hm(item.to)}`}
        title={t("vehicles.tl.trip", {
          km: String(item.distanceKm).replace(".", ","),
        })}
      >
        <Chip>{duration(minutesBetween(item.at, item.to))}</Chip>
        <Chip>
          <Gauge className="size-3" />
          {t("vehicles.tl.maxSpeed", { speed: item.maxSpeedKmh })}
        </Chip>
      </Row>
    );
  }
  if (item.kind === "stop") {
    return (
      <Row
        at={item.at}
        icon={ParkingSquare}
        tone={item.engineOn ? "warn" : "muted"}
        time={`${hm(item.at)}–${hm(item.to)}`}
        title={t("vehicles.tl.stop")}
        place={place}
      >
        <Chip>{duration(item.minutes)}</Chip>
        {item.engineOn ? (
          // Dvigatel yoniq turish — yoqilg'i isrofi, ko'zga tashlanishi kerak.
          <Chip tone="warn">
            <Hourglass className="size-3" />
            {t("vehicles.tl.engineOn")}
          </Chip>
        ) : null}
      </Row>
    );
  }
  if (item.kind === "engine") {
    const stop = item.action === "stop";
    const failed = item.status === "failed";
    return (
      <Row
        at={item.at}
        icon={stop ? OctagonX : KeyRound}
        tone={failed ? "muted" : stop ? "danger" : "ok"}
        time={hm(item.at)}
        title={t(
          stop
            ? "vehicles.engine.timeline.stop"
            : "vehicles.engine.timeline.resume",
          { name: item.byName ?? "—" },
        )}
      >
        <Chip tone={failed ? "danger" : "muted"}>
          {t(`vehicles.engine.timeline.status.${item.status}`)}
        </Chip>
        {item.reason ? <Chip>{item.reason}</Chip> : null}
      </Row>
    );
  }
  // Hudud: kirdi / chiqdi — signal emas, oddiy qator, hudud nomi bilan.
  if (item.event === "zoneEnter" || item.event === "zoneExit") {
    return (
      <Row
        at={item.at}
        icon={item.event === "zoneEnter" ? LogIn : LogOut}
        tone="muted"
        time={hm(item.at)}
        title={t(`vehicles.event.${item.event}`, { zone: item.detail ?? "—" })}
      />
    );
  }
  const alert = ALERT_EVENTS.has(item.event);
  const speed = overspeedText(t, item);
  return (
    <Row
      at={item.at}
      icon={item.event === "offline" ? WifiOff : AlertTriangle}
      tone={alert ? "warn" : "muted"}
      time={hm(item.at)}
      title={t(`vehicles.event.${item.event}`)}
    >
      {speed ? (
        <Chip tone="danger">
          <Gauge className="size-3" />
          {speed}
        </Chip>
      ) : null}
    </Row>
  );
}

/** Xronologiya qatori bosilganda chaqiriladi (sahifa — o'ynatish kadri). */
const PickContext = createContext<((at: string) => void) | undefined>(
  undefined,
);

function Row({
  at,
  icon: Icon,
  tone,
  time,
  title,
  place,
  children,
}: {
  at: string;
  icon: LucideIcon;
  tone: Tone;
  time: string;
  title: string;
  /** Joy nomi — sarlavha ostida bitta qator (chip ichida uzun nom sig'masdi). */
  place?: string | null;
  children?: React.ReactNode;
}) {
  const { t } = useTranslation();
  const pick = useContext(PickContext);
  const placeParts = splitPlaceName(place);
  return (
    <li
      className={cn(
        "relative flex gap-3 rounded-lg py-2",
        pick &&
          "-mx-1.5 cursor-pointer px-1.5 transition-colors hover:bg-muted/60 focus-visible:bg-muted/60 focus-visible:outline-none",
      )}
      {...(pick
        ? {
            role: "button",
            tabIndex: 0,
            title: t("vehicles.playback.pick"),
            onClick: () => pick(at),
            onKeyDown: (e: React.KeyboardEvent) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                pick(at);
              }
            },
          }
        : {})}
    >
      <span
        className={cn(
          "relative z-10 flex size-8 shrink-0 items-center justify-center rounded-full ring-4 ring-card",
          ICON_TONE[tone],
        )}
      >
        <Icon className="size-4" />
      </span>
      <div className="min-w-0 flex-1 pt-0.5">
        <div className="flex items-baseline justify-between gap-2">
          <p
            className={cn(
              "min-w-0 text-sm font-medium",
              tone === "warn" && "text-amber-700 dark:text-amber-500",
              tone === "danger" && "text-destructive",
            )}
          >
            {title}
          </p>
          <span className="shrink-0 text-xs tabular-nums text-muted-foreground">
            {time}
          </span>
        </div>
        {place ? (
          <p
            className="mt-0.5 flex min-w-0 items-center gap-1 text-xs text-muted-foreground"
            title={place}
          >
            <MapPin className="size-3 shrink-0" />
            <span className="truncate">
              {placeParts?.primary}
              {placeParts?.secondary ? (
                <span className="text-muted-foreground/70">
                  {" · "}
                  {placeParts.secondary}
                </span>
              ) : null}
            </span>
          </p>
        ) : null}
        {children ? (
          <div className="mt-1 flex flex-wrap gap-1.5">{children}</div>
        ) : null}
      </div>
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
