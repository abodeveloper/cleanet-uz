import { useMemo } from "react";
import {
  Archive,
  ArrowLeftRight,
  Car,
  ExternalLink,
  MoreHorizontal,
  Pencil,
  Radio,
} from "lucide-react";
import {
  agoText,
  engineStateTone,
  matchesVehicleFilter,
  minutesSince,
  tashkentHm,
  vehicleSpeedKmh,
  vehicleStatus,
  type Vehicle,
  type VehicleFilter,
} from "@/modules/driver-tracking";
import { EmptyState, UserAvatar } from "@/components/common";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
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
  vehicles,
  now,
  filter,
  query,
  canEdit,
  onOpen,
  onAction,
}: {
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

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    const qDigits = q.replace(/\D/g, "");
    return vehicles
      .map((v) => ({ v, s: vehicleStatus(t, v, now) }))
      .filter(
        ({ v, s }) =>
          matchesVehicleFilter(filter, s) &&
          (!q ||
            v.name.toLowerCase().includes(q) ||
            (v.plateNumber ?? "").toLowerCase().includes(q) ||
            (v.driver?.fullName ?? "").toLowerCase().includes(q) ||
            (v.tracker?.uniqueId ?? "").includes(q) ||
            (qDigits.length > 0 &&
              (v.tracker?.simPhone ?? "").replace(/\D/g, "").includes(qDigits))),
      )
      .sort(
        (a, b) =>
          Number(b.s.attention) - Number(a.s.attention) ||
          Number(b.s.state === "moving") - Number(a.s.state === "moving") ||
          a.v.name.localeCompare(b.v.name),
      );
  }, [vehicles, now, t, filter, query]);

  // Mashina umuman yo'q holatni sahifa o'zi chizadi (hamma bo'limda bir xil);
  // bu yerda faqat qidiruv/filtr hech narsa topmagani. EmptyState o'z kartasini
  // chizadi — Card ichiga o'ralsa karta ichida karta bo'lib qolardi.
  if (rows.length === 0) {
    return <EmptyState icon={Car} title={t("vehicles.nothingFound")} />;
  }

  return (
    <Card className="overflow-hidden shadow-[var(--shadow-card)]">
      <CardContent className="p-0">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="pl-6">
                {t("vehicles.table.vehicle")}
              </TableHead>
              <TableHead>{t("vehicles.table.status")}</TableHead>
              <TableHead>{t("vehicles.table.driver")}</TableHead>
              <TableHead>{t("vehicles.table.tracker")}</TableHead>
              <TableHead className="w-12" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map(({ v, s }) => (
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
                <TableCell>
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
                  {v.last ? (
                    <span className="mt-0.5 block pl-4 text-xs text-muted-foreground">
                      {agoText(t, minutesSince(v.last.recordedAt, now))}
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
                      <span
                        className={cn(
                          "mt-1 block text-xs text-muted-foreground",
                          !v.tracker.offlineSince && "font-mono",
                        )}
                      >
                        {v.tracker.offlineSince
                          ? t("vehicles.table.offlineSince", {
                              time: formatDateTime(v.tracker.offlineSince),
                            })
                          : v.tracker.uniqueId}
                      </span>
                      {v.tracker.simPhone ? (
                        <span className="mt-0.5 block text-xs tabular-nums text-muted-foreground">
                          {formatCallNumber(v.tracker.simPhone)}
                        </span>
                      ) : null}
                    </>
                  ) : (
                    <span className="text-sm text-muted-foreground">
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
      </CardContent>
    </Card>
  );
}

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
