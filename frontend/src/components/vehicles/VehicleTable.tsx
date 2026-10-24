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
import { EmptyState } from "@/components/common";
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
import { cn } from "@/lib/utils";
import { useFormatDate, useTranslation } from "@/i18n";
import type { VehicleAction } from "./VehicleActionDialogs";
import { VEHICLE_BG } from "./vehicle-marker";

/**
 * «Mashinalar» ro'yxati — tizimdagi boshqa ro'yxatlar kabi JADVAL. Har
 * qatorda: mashina, hozirgi holat, kim haydayapti, tracker; oxirida «⋯»
 * menyu (tahrirlash, tracker, haydovchi, arxiv). Qator bosilsa mashinaning
 * o'z sahifasi ochiladi. Diqqat talab qiladigani tepada.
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
    return vehicles
      .map((v) => ({ v, s: vehicleStatus(t, v, now) }))
      .filter(
        ({ v, s }) =>
          matchesVehicleFilter(filter, s) &&
          (!q ||
            v.name.toLowerCase().includes(q) ||
            (v.plateNumber ?? "").toLowerCase().includes(q) ||
            (v.driver?.fullName ?? "").toLowerCase().includes(q) ||
            (v.tracker?.uniqueId ?? "").includes(q)),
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
              <TableHead>{t("vehicles.table.vehicle")}</TableHead>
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
                className="cursor-pointer"
                onClick={() => onOpen(v.id)}
              >
                <TableCell>
                  <span className="flex items-center gap-3">
                    <span
                      className={cn(
                        "flex size-9 shrink-0 items-center justify-center rounded-lg text-white",
                        VEHICLE_BG[s.state],
                      )}
                    >
                      <Car className="size-4" />
                    </span>
                    <span className="min-w-0">
                      <span className="block truncate font-semibold">
                        {v.name}
                      </span>
                      {v.plateNumber ? (
                        <span className="block font-mono text-xs text-muted-foreground">
                          {v.plateNumber}
                        </span>
                      ) : null}
                    </span>
                  </span>
                </TableCell>
                <TableCell>
                  <span
                    className={cn(
                      "block text-sm",
                      s.attention
                        ? "font-medium text-amber-600"
                        : "text-foreground",
                    )}
                  >
                    {s.state === "moving" && v.last
                      ? `${s.short} · ${vehicleSpeedKmh(v.last)} ${t("vehicles.kmh")}`
                      : s.short}
                  </span>
                  {v.last ? (
                    <span className="block text-xs text-muted-foreground">
                      {agoText(t, minutesSince(v.last.recordedAt, now))}
                    </span>
                  ) : null}
                  {v.engine && engineStateTone(v.engine.state) === "danger" ? (
                    // Bloklangan mashina ro'yxatdan ham ko'rinsin — «nega o't olmayapti?».
                    // Javob kutilayotgani bu yerda yo'q: u hali bloklanmagan.
                    <span className="mt-1 inline-flex rounded-md bg-destructive/10 px-1.5 py-0.5 text-[11px] font-medium text-destructive">
                      {t("vehicles.engine.badge")}
                    </span>
                  ) : null}
                </TableCell>
                <TableCell>
                  {v.driver ? (
                    <>
                      <span className="block text-sm">{v.driver.fullName}</span>
                      <span className="block text-xs text-muted-foreground">
                        {t("vehicles.driverSince", {
                          time: tashkentHm(v.driver.since),
                        })}
                      </span>
                    </>
                  ) : (
                    <span className="text-sm text-muted-foreground">—</span>
                  )}
                </TableCell>
                <TableCell>
                  {v.tracker ? (
                    <>
                      <span className="block font-mono text-sm">
                        {v.tracker.uniqueId}
                      </span>
                      <span
                        className={cn(
                          "block text-xs",
                          v.tracker.offlineSince
                            ? "text-amber-600"
                            : "text-muted-foreground",
                        )}
                      >
                        {v.tracker.offlineSince
                          ? t("vehicles.health.offlineSince", {
                              time: formatDateTime(v.tracker.offlineSince),
                            })
                          : v.last
                            ? t("vehicles.table.online")
                            : t("vehicles.table.waiting")}
                      </span>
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
