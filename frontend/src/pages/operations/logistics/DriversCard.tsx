import { useState } from "react";
import { Link } from "react-router-dom";
import { ChevronRight, Map as MapIcon, Phone } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useTranslation } from "@/i18n";
import { cn } from "@/lib/utils";
import { joinLabels } from "@/modules/text/join-text";
import {
  driverDutyPending,
  driverLoad,
  offDuty,
  type DriverDeskState,
  type LogisticsDriver,
  type LogisticsReport,
} from "@/modules/operations";
import { DeskStateText } from "./DeskStateText";
import { D, L, useDriverSubline, usePresenceText, useSideIssue } from "./logistics-hooks";
import { DriverAvatar, ToneDot } from "./logistics-ui";

/**
 * Har haydovchi — BITTA qator: kim, hozir nima qilyapti (so'z bilan),
 * qo'lida va navbatida qancha, bugun nechta bajardi. Rang faqat holat
 * nuqtasida. Ishda emas va ishi yo'qlar — pastda bitta qator.
 */
export function DriversCard({
  report,
  rows,
  stateEta,
  onOpen,
}: {
  report: LogisticsReport;
  rows: { driver: LogisticsDriver; state: DriverDeskState }[];
  stateEta: (s: DriverDeskState) => string | null;
  onOpen: (driverId: string) => void;
}) {
  const { t } = useTranslation();
  const presenceText = usePresenceText();
  const subline = useDriverSubline();
  const off = offDuty(report);
  const [offOpen, setOffOpen] = useState(false);
  const sideIssue = useSideIssue(report);

  return (
    <Card className="overflow-hidden">
      {rows.length === 0 ? (
        <p className="px-4 py-8 text-center text-sm text-muted-foreground">
          {report.drivers.length
            ? t(`${D}.drivers.noneWorking`)
            : t(`${L}.noDrivers`)}
        </p>
      ) : (
        <>
          {/* Telefonda jadval sig'maydi — har haydovchi bitta blok. */}
          <ul className="divide-y divide-border md:hidden">
            {rows.map(({ driver: d, state }) => {
              const load = driverLoad(d);
              return (
                <li key={d.workerId}>
                  <button
                    type="button"
                    onClick={() => onOpen(d.workerId)}
                    className="flex w-full items-start gap-3 px-4 py-3 text-left active:bg-muted/40"
                  >
                    <DriverAvatar
                      name={d.workerName}
                      avatarUrl={d.avatarUrl}
                      muted={d.presence !== "working"}
                    />
                    <div className="min-w-0 flex-1 space-y-1">
                      <p className="flex flex-wrap items-center gap-1.5 truncate text-sm font-medium">
                        <span className="truncate">{d.workerName}</span>
                        {driverDutyPending(d) ? (
                          <span className="shrink-0 rounded-md bg-amber-500/10 px-1.5 py-0.5 text-[10px] font-medium text-amber-800 dark:text-amber-300">
                            {t(`${L}.dutyPendingBadge`)}
                          </span>
                        ) : null}
                      </p>
                      <div className="flex items-start gap-2">
                        <ToneDot tone={state.tone} className="mt-1.5" />
                        <DeskStateText state={state} eta={stateEta(state)} issue={sideIssue(d, state)} />
                      </div>
                      {load.delivery || load.pickup ? (
                        <p className="text-xs text-muted-foreground">
                          {joinLabels([
                            load.delivery
                              ? t(`${D}.drivers.loadDelivery`, {
                                  count: load.delivery,
                                })
                              : null,
                            load.pickup
                              ? t(`${D}.drivers.loadPickup`, {
                                  count: load.pickup,
                                })
                              : null,
                          ])}
                        </p>
                      ) : null}
                    </div>
                    <ChevronRight className="mt-2 size-4 shrink-0 text-muted-foreground" />
                  </button>
                </li>
              );
            })}
          </ul>
          <Table className="hidden table-fixed md:table">
            <TableHeader>
              <TableRow>
                <TableHead className="w-[260px] xl:w-[360px]">
                  {t(`${D}.drivers.colDriver`)}
                </TableHead>
                <TableHead>{t(`${D}.drivers.colNow`)}</TableHead>
                <TableHead className="w-[104px]" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map(({ driver: d, state }) => {
                const load = driverLoad(d);
                return (
                  <TableRow
                    key={d.workerId}
                    className="cursor-pointer"
                    onClick={() => onOpen(d.workerId)}
                  >
                    <TableCell>
                      <div className="flex items-center gap-3">
                        <DriverAvatar
                          name={d.workerName}
                          avatarUrl={d.avatarUrl}
                          muted={d.presence !== "working"}
                        />
                        <div className="min-w-0">
                          <p className="flex flex-wrap items-center gap-1.5 truncate text-sm font-medium">
                            <span className="truncate">{d.workerName}</span>
                            {driverDutyPending(d) ? (
                              <span className="shrink-0 rounded-md bg-amber-500/10 px-1.5 py-0.5 text-[10px] font-medium text-amber-800 dark:text-amber-300">
                                {t(`${L}.dutyPendingBadge`)}
                              </span>
                            ) : null}
                          </p>
                          {/* Qo'lidagi ish — ism ostida: alohida ustun «Hozir» ni toraytirib,
                            jumlani to'rt qatorga bo'lib yuborardi. */}
                          <p className="truncate text-xs text-muted-foreground">
                            {joinLabels([
                              load.delivery
                                ? t(`${D}.drivers.loadDelivery`, {
                                    count: load.delivery,
                                  })
                                : null,
                              load.pickup
                                ? t(`${D}.drivers.loadPickup`, {
                                    count: load.pickup,
                                  })
                                : null,
                              d.doneToday
                                ? t(`${D}.drivers.doneToday`, {
                                    count: d.doneToday,
                                  })
                                : null,
                            ])}
                          </p>
                          {/* Ishda emaslarda sabab «Hozir» da allaqachon yozilgan — takrorlanmaydi. */}
                          {d.presence === "working" && subline(d) ? (
                            <p className="truncate text-xs text-muted-foreground/80">
                              {subline(d)}
                            </p>
                          ) : null}
                        </div>
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="flex items-start gap-2.5">
                        <ToneDot tone={state.tone} className="mt-1.5" />
                        <DeskStateText state={state} eta={stateEta(state)} issue={sideIssue(d, state)} />
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center justify-end gap-1">
                        <Button
                          asChild
                          size="icon"
                          variant="ghost"
                          className="size-8"
                          aria-label={t(`${D}.panel.map`)}
                          title={t(`${D}.panel.map`)}
                        >
                          <Link
                            to={`/operations/logistics/map?driver=${d.workerId}`}
                            onClick={(e) => e.stopPropagation()}
                          >
                            <MapIcon className="size-4" />
                          </Link>
                        </Button>
                        {d.phone ? (
                          <Button
                            asChild
                            size="icon"
                            variant="ghost"
                            className="size-8"
                            aria-label={t(`${L}.attention.call`)}
                          >
                            <a
                              href={`tel:${d.phone}`}
                              onClick={(e) => e.stopPropagation()}
                            >
                              <Phone className="size-4" />
                            </a>
                          </Button>
                        ) : null}
                        <ChevronRight className="size-4 text-muted-foreground" />
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </>
      )}

      {/* Ishda emas va ishi yo'qlar — bitta yig'ilgan qator, bosilsa
          ro'yxat. Ilgari ismlar uzun matn bo'lib jadval ostiga tizilardi. */}
      {off.length ? (
        <div className="border-t border-border text-xs">
          <button
            type="button"
            onClick={() => setOffOpen((v) => !v)}
            className="flex w-full items-center gap-2 px-4 py-3 text-left text-muted-foreground hover:bg-muted/40"
          >
            <ChevronRight
              className={cn("size-3.5 transition-transform", offOpen && "rotate-90")}
            />
            {t(`${D}.drivers.offDutyCount`, { count: off.length })}
          </button>
          {offOpen ? (
            <ul className="space-y-1.5 px-4 pb-3 pl-9">
              {off.map((d) => (
                <li key={d.workerId} className="flex items-center justify-between gap-3">
                  <span className="truncate text-foreground/80">{d.workerName}</span>
                  <span className="shrink-0 text-muted-foreground">{presenceText(d)}</span>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}
    </Card>
  );
}
