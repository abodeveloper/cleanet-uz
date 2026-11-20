import { useEffect, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import {
  Archive,
  ArrowLeft,
  ArrowLeftRight,
  Car,
  MoreHorizontal,
  Pencil,
  Radio,
} from "lucide-react";
import {
  PLAYBACK_SPEEDS,
  formatPlate,
  PLAYBACK_TICK_MS,
  isIdleDay,
  nearestPointIndex,
  playbackFrame,
  useDriversLive,
  useVehicleDayHistory,
  useVehicleZones,
  useVehicles,
  type PlaybackSpeed,
} from "@/modules/driver-tracking";
import {
  useCompanyAllowedActions,
  useCompanyPermissions,
} from "@/modules/companies";
import { EmptyState, LoadingState, PageHeader } from "@/components/common";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { FleetMap } from "@/components/vehicles/FleetMap";
import {
  VehicleActionDialogs,
  type VehicleAction,
} from "@/components/vehicles/VehicleActionDialogs";
import { RoutePlaybackBar } from "@/components/vehicles/RoutePlaybackBar";
import { VehicleDetailBody } from "@/components/vehicles/VehicleDetailBody";
import { useDayLabel } from "@/components/vehicles/use-day-label";
import { canControlVehicleEngine, canManageVehicles } from "@/lib/role-access";
import { useAuthStore } from "@/stores/auth-store";
import { useTranslation } from "@/i18n";

/** Toshkent biznes kuni — `YYYY-MM-DD`. */
function todayKey() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Tashkent" }).format(
    new Date(),
  );
}

/**
 * Bitta mashina — ALOHIDA sahifa (`/vehicles/:id`), ro'yxatdagi qator
 * bosilganda ochiladi. Chapda tanlangan kunning yo'li xaritada, o'ngda
 * holat, kun hisobi, kim haydayapti va qurilma. Amallar sarlavhada
 * (Tahrirlash + «⋯»), oynalar jadval bilan BITTA (`VehicleActionDialogs`).
 */
export function VehicleDetailPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { id } = useParams();
  const role = useAuthStore((s) => s.user?.role);
  const perms = useCompanyPermissions();
  const allowedActions = useCompanyAllowedActions();
  const canEdit = canManageVehicles(role, perms, allowedActions);
  const canControlEngine = canControlVehicleEngine(role, perms, allowedActions);
  const { data: vehicles, isLoading, dataUpdatedAt: now } = useVehicles(true);
  const { data: live } = useDriversLive();
  const { data: zones } = useVehicleZones();
  const vehicle = vehicles?.find((v) => v.id === id) ?? null;
  const today = todayKey();
  // Buyurtmadagi «Xaritada ko'rish» havolasi: `?date=` — kun, `?at=` — o'ynatish o'sha paytdan.
  const [params] = useSearchParams();
  const linkDate = params.get("date");
  const linkAt = params.get("at");
  const [day, setDay] = useState(
    linkDate && /^\d{4}-\d{2}-\d{2}$/.test(linkDate) && linkDate <= today
      ? linkDate
      : today,
  );
  const pastDay = day !== today;
  const dayLabel = useDayLabel(day, today);
  const history = useVehicleDayHistory(
    vehicle?.tracker ? vehicle.id : null,
    day,
  );
  const [action, setAction] = useState<VehicleAction | null>(null);
  // Yo'lni qayta o'ynatish: `playIndex` — kun nuqtalaridagi joriy o'rin (`null` — o'chiq).
  const points = history.data?.points ?? [];
  const [playIndex, setPlayIndex] = useState<number | null>(null);
  const [playing, setPlaying] = useState(false);
  const [playSpeed, setPlaySpeed] = useState<PlaybackSpeed>("normal");
  const frame = playIndex != null ? playbackFrame(points, playIndex) : null;
  const changeDay = (d: string) => {
    setPlayIndex(null);
    setPlaying(false);
    setDay(d);
  };
  const playActive = playIndex != null;
  useEffect(() => {
    if (!playing || !playActive) return;
    const id = window.setInterval(() => {
      setPlayIndex((i) => {
        const next = (i ?? 0) + PLAYBACK_SPEEDS[playSpeed];
        if (next >= points.length - 1) {
          setPlaying(false);
          return points.length - 1;
        }
        return next;
      });
    }, PLAYBACK_TICK_MS);
    return () => window.clearInterval(id);
  }, [playing, playSpeed, points.length, playActive]);
  // `?at=` bir marta qo'llanadi (render paytida, effektsiz) — keyin odam o'zi boshqaradi.
  const [appliedAt, setAppliedAt] = useState<string | null>(null);
  if (linkAt && points.length > 1 && appliedAt !== linkAt) {
    setAppliedAt(linkAt);
    setPlaying(false);
    setPlayIndex(nearestPointIndex(points, linkAt));
  }
  /** Xronologiya qatori bosildi — o'ynatish aynan o'sha paytga o'tadi (to'xtagan holda). */
  const pickTime =
    points.length > 1
      ? (at: string) => {
          setPlaying(false);
          setPlayIndex(nearestPointIndex(points, at));
        }
      : undefined;
  const back = () => navigate("/vehicles");

  if (isLoading) return <LoadingState />;
  if (!vehicle) {
    return (
      <EmptyState
        icon={Car}
        scene="notFound"
        title={t("vehicles.notFound")}
        action={
          <Button variant="outline" onClick={back}>
            {t("vehicles.backToList")}
          </Button>
        }
      />
    );
  }

  return (
    <div className="space-y-4">
      <PageHeader
        title={vehicle.name}
        description={formatPlate(vehicle.plateNumber)?.text}
        icon={Car}
        action={
          <div className="contents sm:flex sm:flex-wrap sm:items-center sm:gap-2">
            <Button type="button" variant="outline" onClick={back}>
              <ArrowLeft className="size-4" />
              {t("vehicles.backToList")}
            </Button>
            {canEdit ? (
              <>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setAction({ kind: "edit", vehicle })}
                >
                  <Pencil className="size-4" />
                  {t("vehicles.menu.edit")}
                </Button>
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button
                      variant="outline"
                      size="icon"
                      aria-label={t("common.fields.actions")}
                    >
                      <MoreHorizontal className="size-4" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem
                      onSelect={() => setAction({ kind: "tracker", vehicle })}
                    >
                      <Radio className="size-4" />
                      {vehicle.tracker
                        ? t("vehicles.menu.changeTracker")
                        : t("vehicles.menu.attachTracker")}
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      onSelect={() => setAction({ kind: "driver", vehicle })}
                    >
                      <ArrowLeftRight className="size-4" />
                      {t(
                        vehicle.driver
                          ? "vehicles.driverAction.change"
                          : "vehicles.driverAction.assign",
                      )}
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem
                      onSelect={() => setAction({ kind: "archive", vehicle })}
                    >
                      <Archive className="size-4" />
                      {t("vehicles.archive")}
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </>
            ) : null}
          </div>
        }
      />

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_400px]">
        {/* Trackersiz mashinada xarita yo'q — o'ng ustun butun kenglikka. */}
        {vehicle.tracker ? (
          <Card className="h-[48vh] p-1.5 shadow-[var(--shadow-card)] lg:sticky lg:top-4 lg:h-[calc(100dvh-14rem)] lg:min-h-[480px]">
            {/* Xarita kartaning ICHIDA, oq hoshiya bilan — sahifa fonidan ajralib tursin. */}
            <div className="h-full overflow-hidden rounded-lg ring-1 ring-border/70">
              <FleetMap
                // O'tgan kun — faqat o'sha kunning yo'li; hozirgi belgi chizilmaydi
                // (kechagi yo'l bilan bugungi joy yonma-yon chalkashtirardi).
                vehicles={pastDay ? [] : [vehicle]}
                caption={
                  pastDay
                    ? history.data && isIdleDay(history.data)
                      ? t("vehicles.history.mapIdle", { day: dayLabel })
                      : t("vehicles.history.mapLabel", {
                          day: dayLabel,
                          km: `${String(history.data?.distanceKm ?? 0).replace(".", ",")} km`,
                        })
                    : null
                }
                selectedId={vehicle.id}
                route={history.data?.points ?? []}
                speedLimitKmh={history.data?.speedLimitKmh ?? null}
                routeKey={`${vehicle.id}:${day}`}
                stops={history.data?.stops}
                events={history.data?.events}
                workshop={live?.company?.location ?? null}
                zones={zones?.zones}
                now={now}
                onSelect={() => undefined}
                playhead={frame}
                playedCount={playIndex != null ? playIndex + 1 : 0}
                onStartPlayback={() => {
                  setPlayIndex(0);
                  setPlaying(true);
                }}
                overlay={
                  frame && playIndex != null ? (
                    <RoutePlaybackBar
                      frame={frame}
                      index={playIndex}
                      total={points.length}
                      startAt={points[0]?.recordedAt ?? null}
                      endAt={points[points.length - 1]?.recordedAt ?? null}
                      speedLimitKmh={history.data?.speedLimitKmh ?? null}
                      playing={playing}
                      speed={playSpeed}
                      onIndex={setPlayIndex}
                      onPlaying={setPlaying}
                      onSpeed={setPlaySpeed}
                      onClose={() => {
                        setPlaying(false);
                        setPlayIndex(null);
                      }}
                    />
                  ) : null
                }
              />
            </div>
          </Card>
        ) : null}
        <Card className={vehicle.tracker ? undefined : "lg:col-span-2"}>
          <CardContent className="p-5">
            <VehicleDetailBody
              vehicle={vehicle}
              now={now}
              history={history.data}
              historyLoading={history.isLoading}
              day={day}
              today={today}
              onDayChange={changeDay}
              onPickTime={pickTime}
              canEdit={canEdit}
              canAssign={canEdit}
              canControlEngine={canControlEngine}
              onAttachTracker={() => setAction({ kind: "tracker", vehicle })}
              onEngineCommand={(engineAction) =>
                setAction({ kind: "engine", vehicle, engineAction })
              }
            />
          </CardContent>
        </Card>
      </div>

      <VehicleActionDialogs
        action={action}
        onClose={() => setAction(null)}
        onArchived={back}
      />
    </div>
  );
}
