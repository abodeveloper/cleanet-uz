import { useMemo } from "react";
import {
  Archive,
  ArrowLeftRight,
  Car,
  Clock,
  ExternalLink,
  Hash,
  MapPin,
  MoreHorizontal,
  Pencil,
  Radio,
  Smartphone,
} from "lucide-react";
import {
  engineStateTone,
  matchesVehicleFilter,
  splitPlaceName,
  tashkentHm,
  usePlaceNames,
  vehiclePosition,
  vehicleSpeedKmh,
  vehicleStatus,
  type Vehicle,
  type VehicleFilter,
} from "@/modules/driver-tracking";
import { EmptyState, ListCard, UserAvatar } from "@/components/common";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatCallNumber } from "@/lib/phone";
import { cn } from "@/lib/utils";
import { useFormatDate, useTranslation } from "@/i18n";
import type { VehicleAction } from "./VehicleActionDialogs";
import { VEHICLE_BG } from "./vehicle-marker";
import { PlateNumber } from "./PlateNumber";
import { FaultFixedButton, faultLabel } from "./VehicleFaultCard";

/**
 * «Mashinalar» ro'yxati — tizimdagi boshqa ro'yxatlar kabi JADVAL. Har
 * qatorda: mashina, hozirgi holat, kim haydayapti, tracker va uning SIM
 * raqami (kiritilgan bo‘lsa); oxirida «⋯» menyu (tahrirlash, tracker,
 * haydovchi, arxiv). Qator bosilsa mashinaning
 * o'z sahifasi ochiladi. Diqqat talab qiladigani tepada.
 *
 * Holat va tracker — rangli NUQTA bilan (`StatusDot`): jonli holat
 * (harakatda, onlayn, signal kutilmoqda) miltillaydi, muammo (oflayn,
 * signal uzildi) sariq va qotib turadi — ko'z ro'yxatni o'qimasdan
 * qaysi mashina «tirik» ekanini ko'radi.
 */
export function VehicleTable({
  toolbar,
  vehicles,
  now,
  filter,
  query,
  canEdit,
  onOpen,
  onAction,
}: {
  toolbar: React.ReactNode;
  vehicles: Vehicle[];
  now: number;
  filter: VehicleFilter;
  query: string;
  canEdit: boolean;
  onOpen: (id: string) => void;
  onAction: (action: VehicleAction) => void;
}) {
  const { t } = useTranslation();
  const { formatDateTime } = useFormatDate();
  // Joy nomlari — holat ostida («Chilonzor…»). Nom kelmaguncha qator
  // chizilmaydi: bo'sh joy «noma'lum» deb chalkashtirmasin.
  const placeOf = usePlaceNames(vehicles.map(vehiclePosition));

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    const qDigits = q.replace(/\D/g, "");
    return vehicles
      .map((v) => {
        const pos = vehiclePosition(v);
        const place = splitPlaceName(placeOf(pos));
        return { v, s: vehicleStatus(t, v, now), place, pos };
      })
      .filter(
        ({ v, s, place }) =>
          matchesVehicleFilter(filter, s) &&
          (!q ||
            v.name.toLowerCase().includes(q) ||
            (v.plateNumber ?? "").toLowerCase().includes(q) ||
            (v.driver?.fullName ?? "").toLowerCase().includes(q) ||
            (v.tracker?.uniqueId ?? "").includes(q) ||
            (place?.primary ?? "").toLowerCase().includes(q) ||
            (place?.secondary ?? "").toLowerCase().includes(q) ||
            (qDigits.length > 0 &&
              (v.tracker?.simPhone ?? "").replace(/\D/g, "").includes(qDigits))),
      )
      .sort(
        (a, b) =>
          faultRank(b.v) - faultRank(a.v) ||
          Number(b.s.attention) - Number(a.s.attention) ||
          Number(b.s.state === "moving") - Number(a.s.state === "moving") ||
          a.v.name.localeCompare(b.v.name),
      );
  }, [vehicles, now, t, filter, query, placeOf]);

  // Mashina umuman yo'q holatni sahifa o'zi chizadi (hamma bo'limda bir xil);
  // bu yerda faqat qidiruv/filtr hech narsa topmagani.
  if (rows.length === 0) {
    return (
      <ListCard toolbar={toolbar} total={0} padded>
        <EmptyState bare icon={Car} scene="searchEmpty" title={t("vehicles.nothingFound")} />
      </ListCard>
    );
  }

  return (
    <ListCard toolbar={toolbar} total={rows.length}>
        <Table phone="cards" phoneHideEmpty>
          <TableHeader>
            <TableRow>
              <TableHead className="pl-6">
                {t("vehicles.table.vehicle")}
              </TableHead>
              <TableHead className="min-w-[14rem]">
                {t("vehicles.table.status")}
              </TableHead>
              <TableHead>{t("vehicles.table.driver")}</TableHead>
              <TableHead>{t("vehicles.table.tracker")}</TableHead>
              <TableHead className="w-12" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map(({ v, s, place }) => (
              <TableRow
                key={v.id}
                className={cn(
                  "group cursor-pointer transition-colors",
                  s.attention &&
                    "bg-amber-500/[0.04] hover:bg-amber-500/[0.08]",
                )}
                onClick={() => onOpen(v.id)}
              >
                <TableCell className="py-3.5 pl-6">
                  <span className="flex items-center gap-3">
                    {/* Ro'yxatda — doim mashina ikonkasi, holat rangida (yo'nalish o'qi faqat xaritada). */}
                    <span
                      className={cn(
                        "flex size-10 shrink-0 items-center justify-center rounded-full text-white shadow-sm ring-4 ring-background",
                        VEHICLE_BG[s.state],
                      )}
                    >
                      <Car className="size-4" />
                    </span>
                    <span className="min-w-0">
                      <span className="block truncate font-semibold transition-colors group-hover:text-primary">
                        {v.name}
                      </span>
                      {v.plateNumber ? (
                        <PlateNumber value={v.plateNumber} className="mt-1" />
                      ) : null}
                    </span>
                  </span>
                </TableCell>
                <TableCell className="max-w-[18rem]">
                  <span
                    className={cn(
                      "flex items-center gap-2 text-sm font-medium",
                      s.attention
                        ? "text-amber-700 dark:text-amber-500"
                        : "text-foreground",
                    )}
                  >
                    <StatusDot tone={statusTone(s)} />
                    {s.short}
                    {s.state === "moving" && v.last ? (
                      <span className="rounded-md bg-emerald-500/10 px-1.5 py-0.5 text-xs font-semibold tabular-nums text-emerald-700 dark:text-emerald-400">
                        {vehicleSpeedKmh(v.last)} {t("vehicles.kmh")}
                      </span>
                    ) : null}
                  </span>
                  {v.faults?.[0] ? (
                    <span className="mt-1.5 block pl-4">
                      <span
                        className={cn(
                          "block text-sm font-semibold",
                          v.faults[0].kind === "minor"
                            ? "text-amber-700 dark:text-amber-400"
                            : "text-red-600 dark:text-red-400",
                        )}
                      >
                        {t(faultLabel(v.faults[0]))}
                      </span>
                      {v.faults[0].note ? (
                        <span className="mt-0.5 line-clamp-2 block whitespace-normal text-xs">
                          «{v.faults[0].note}»
                        </span>
                      ) : null}
                      {canEdit ? (
                        <span className="mt-2 block">
                          <FaultFixedButton faultId={v.faults[0].id} />
                        </span>
                      ) : null}
                    </span>
                  ) : null}
                  {/* Muddat va manzil — ikonka bilan, ikki qator: bitta
                      kesilgan qator o'qilmas edi. */}
                  {s.detail || place ? (
                    <span className="mt-1.5 flex flex-col gap-1 pl-4">
                      {s.detail ? (
                        <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
                          <Clock
                            className="size-3 shrink-0 text-muted-foreground/70"
                            aria-hidden
                          />
                          {s.detail}
                        </span>
                      ) : null}
                      {place ? (
                        <span
                          className="flex min-w-0 items-start gap-1.5 text-xs text-muted-foreground"
                          title={
                            place.secondary
                              ? `${place.primary}, ${place.secondary}`
                              : place.primary
                          }
                        >
                          <MapPin
                            className="mt-0.5 size-3 shrink-0 text-muted-foreground/70"
                            aria-hidden
                          />
                          <span className="min-w-0 leading-snug">
                            <span className="block font-medium text-foreground/80">
                              {place.primary}
                            </span>
                            {place.secondary ? (
                              <span className="mt-0.5 block text-[11px] text-muted-foreground/80">
                                {place.secondary}
                              </span>
                            ) : null}
                          </span>
                        </span>
                      ) : null}
                    </span>
                  ) : null}
                  {v.engine && engineStateTone(v.engine.state) === "danger" ? (
                    // Bloklangan mashina ro'yxatdan ham ko'rinsin — «nega o't olmayapti?».
                    // Javob kutilayotgani bu yerda yo'q: u hali bloklanmagan.
                    <span className="ml-4 mt-1 inline-flex rounded-md bg-destructive/10 px-1.5 py-0.5 text-[11px] font-medium text-destructive">
                      {t("vehicles.engine.badge")}
                    </span>
                  ) : null}
                </TableCell>
                <TableCell>
                  {v.driver ? (
                    <span className="flex items-center gap-2.5">
                      <UserAvatar
                        fullName={v.driver.fullName}
                        avatarUrl={v.driver.avatarUrl}
                        className="size-8"
                        fallbackClassName="bg-primary/10 text-xs font-semibold text-primary"
                      />
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-medium">
                          {v.driver.fullName}
                        </span>
                        <span className="block text-xs text-muted-foreground">
                          {t("vehicles.driverSince", {
                            time: tashkentHm(v.driver.since),
                          })}
                        </span>
                      </span>
                    </span>
                  ) : (
                    <span className="text-sm text-muted-foreground/70">
                      {t("vehicles.table.noDriver")}
                    </span>
                  )}
                </TableCell>
                <TableCell>
                  {v.tracker ? (
                    <>
                      <TrackerPill
                        state={
                          v.tracker.offlineSince
                            ? "offline"
                            : v.last
                              ? "online"
                              : "waiting"
                        }
                      />
                      {/* ID va SIM — Holat ustunidagi muddat/manzil kabi
                          ikonka + qator; oflaynda vaqt ID o‘rnida. */}
                      <span className="mt-1.5 flex flex-col gap-1">
                        <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
                          {v.tracker.offlineSince ? (
                            <>
                              <Clock
                                className="size-3 shrink-0 text-muted-foreground/70"
                                aria-hidden
                              />
                              {t("vehicles.table.offlineSince", {
                                time: formatDateTime(v.tracker.offlineSince),
                              })}
                            </>
                          ) : (
                            <>
                              <Hash
                                className="size-3 shrink-0 text-muted-foreground/70"
                                aria-hidden
                              />
                              <span className="font-mono tabular-nums tracking-wide">
                                {v.tracker.uniqueId}
                              </span>
                            </>
                          )}
                        </span>
                        {v.tracker.simPhone ? (
                          <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
                            <Smartphone
                              className="size-3 shrink-0 text-muted-foreground/70"
                              aria-hidden
                            />
                            <span className="tabular-nums tracking-wide">
                              {formatCallNumber(v.tracker.simPhone)}
                            </span>
                          </span>
                        ) : null}
                      </span>
                    </>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 text-sm text-muted-foreground">
                      <Radio
                        className="size-3.5 shrink-0 text-muted-foreground/60"
                        aria-hidden
                      />
                      {t("vehicles.noTracker.short")}
                    </span>
                  )}
                </TableCell>
                {/* Menyu bosilganda qator bosilishi (sahifaga o'tish) ishlamasin. */}
                <TableCell
                  className="text-right"
                  onClick={(e) => e.stopPropagation()}
                >
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="size-8"
                        aria-label={t("common.fields.actions")}
                      >
                        <MoreHorizontal className="size-4" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      <DropdownMenuItem onSelect={() => onOpen(v.id)}>
                        <ExternalLink className="size-4" />
                        {t("vehicles.menu.open")}
                      </DropdownMenuItem>
                      {canEdit ? (
                        <>
                          <DropdownMenuItem
                            onSelect={() =>
                              onAction({ kind: "edit", vehicle: v })
                            }
                          >
                            <Pencil className="size-4" />
                            {t("vehicles.menu.edit")}
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            onSelect={() =>
                              onAction({ kind: "tracker", vehicle: v })
                            }
                          >
                            <Radio className="size-4" />
                            {v.tracker
                              ? t("vehicles.menu.changeTracker")
                              : t("vehicles.menu.attachTracker")}
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            onSelect={() =>
                              onAction({ kind: "driver", vehicle: v })
                            }
                          >
                            <ArrowLeftRight className="size-4" />
                            {t(
                              v.driver
                                ? "vehicles.driverAction.change"
                                : "vehicles.driverAction.assign",
                            )}
                          </DropdownMenuItem>
                          <DropdownMenuSeparator />
                          <DropdownMenuItem
                            onSelect={() =>
                              onAction({ kind: "archive", vehicle: v })
                            }
                          >
                            <Archive className="size-4" />
                            {t("vehicles.archive")}
                          </DropdownMenuItem>
                        </>
                      ) : null}
                    </DropdownMenuContent>
                  </DropdownMenu>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
    </ListCard>
  );
}

/** Yurmaydigani tepada: uni hech kim ololmaydi va kimdir tuzatishi kerak. */
const faultRank = (v: Vehicle) =>
  v.faults?.[0] ? (v.faults[0].kind === "minor" ? 1 : 2) : 0;

type DotTone = "live" | "idle" | "warn" | "waiting" | "off";

const DOT: Record<DotTone, string> = {
  live: "bg-emerald-500",
  idle: "bg-slate-400",
  warn: "bg-amber-500",
  waiting: "bg-sky-500",
  off: "bg-slate-300 dark:bg-slate-600",
};

/** Holat nuqtasi — jonli holat (yashil, ko'k) miltillaydi, qolgani qotib turadi. */
function StatusDot({ tone }: { tone: DotTone }) {
  const pulse = tone === "live" || tone === "waiting";
  return (
    <span className="relative flex size-2 shrink-0" aria-hidden>
      {pulse ? (
        <span
          className={cn(
            "absolute inline-flex size-full animate-ping rounded-full opacity-60 motion-reduce:animate-none",
            DOT[tone],
          )}
        />
      ) : null}
      <span
        className={cn("relative inline-flex size-2 rounded-full", DOT[tone])}
      />
    </span>
  );
}

function statusTone(s: ReturnType<typeof vehicleStatus>): DotTone {
  if (s.attention) return "warn";
  if (s.state === "moving") return "live";
  if (s.state === "none") return "waiting";
  if (s.state === "noTracker") return "off";
  return "idle";
}

const PILL: Record<
  "online" | "offline" | "waiting",
  { tone: DotTone; cls: string }
> = {
  online: {
    tone: "live",
    cls: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400",
  },
  offline: {
    tone: "warn",
    cls: "bg-amber-500/10 text-amber-700 dark:text-amber-500",
  },
  waiting: {
    tone: "waiting",
    cls: "bg-sky-500/10 text-sky-700 dark:text-sky-400",
  },
};

/** Tracker aloqasi — «● Onlayn» belgisi (onlayn miltillaydi). */
function TrackerPill({ state }: { state: "online" | "offline" | "waiting" }) {
  const { t } = useTranslation();
  const p = PILL[state];
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-medium",
        p.cls,
      )}
    >
      <StatusDot tone={p.tone} />
      {t(`vehicles.table.${state}`)}
    </span>
  );
}
