import { useNavigate } from "react-router-dom";
import { AlertTriangle, Clock, Fuel, Route } from "lucide-react";
import {
  splitMinutes,
  useVehicleReport,
  vehicleReportVerdict,
  type VehicleMonthReport,
} from "@/modules/driver-tracking";
import { AttendanceVerdictCard } from "@/components/attendance/AttendanceVerdictCard";
import { MonthSwitcher } from "@/components/attendance/AttendanceTimesheet";
import { LoadingState } from "@/components/common";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { MetricCard } from "@/pages/dashboard/_components";
import { cn } from "@/lib/utils";
import { useFormatDate, useTranslation } from "@/i18n";

/** «1 240,5 km» — o'nlik vergul bilan, mingliklar bo'shliq bilan. */
const km = (n: number) => `${n.toLocaleString("ru-RU")} km`;

/**
 * Mashinalar hisoboti — oy bo'yicha. Avval XULOSA so'z bilan («3 ta mashina
 * 1 240 km yurdi», buzilishlar), keyin raqamlar va ikki jadval: mashinalar
 * va haydovchilar. Salt turish — yoqilg'i isrofi, shuning uchun alohida
 * ustun; ACC ulanmagan trackerda «—» (noma'lum), «0» emas.
 */
export function VehicleReportView({
  month,
  onMonthChange,
}: {
  month: string;
  onMonthChange: (m: string) => void;
}) {
  const { t } = useTranslation();
  const { data, isLoading } = useVehicleReport(month);
  const duration = useDuration();

  if (isLoading && !data) return <LoadingState />;
  if (!data) return null;
  const verdict = vehicleReportVerdict(data);
  const issuesTotal =
    data.totals.overspeed + data.totals.afterHours + data.totals.powerCut;

  return (
    <div className="space-y-4">
      <AttendanceVerdictCard
        switcher={<MonthSwitcher month={month} onChange={onMonthChange} />}
        tone={verdict.tone}
        title={
          verdict.empty
            ? t("vehicles.report.empty")
            : t("vehicles.report.verdict", {
                count: verdict.activeVehicles,
                km: km(data.totals.distanceKm),
              })
        }
      >
        {!verdict.empty ? (
          <p className="text-sm text-muted-foreground">
            {verdict.issues.length === 0
              ? t("vehicles.report.noIssues")
              : verdict.issues
                  .map((i) =>
                    i.key === "unassigned"
                      ? t("vehicles.report.issue.unassigned", {
                          km: km(i.count),
                        })
                      : t(`vehicles.report.issue.${i.key}`, { count: i.count }),
                  )
                  .join(" · ")}
          </p>
        ) : null}
        <DataFromNote report={data} />
      </AttendanceVerdictCard>

      {!verdict.empty ? (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <MetricCard
              label={t("vehicles.report.metric.distance")}
              value={km(data.totals.distanceKm)}
              icon={Route}
            />
            <MetricCard
              label={t("vehicles.report.metric.moving")}
              value={duration(data.totals.movingMinutes)}
              icon={Clock}
            />
            <MetricCard
              label={t("vehicles.report.metric.idle")}
              value={duration(data.totals.idleMinutes)}
              icon={Fuel}
              tone={(data.totals.idleMinutes ?? 0) >= 120 ? "amber" : "default"}
              sub={t("vehicles.report.metric.idleSub")}
            />
            <MetricCard
              label={t("vehicles.report.metric.issues")}
              value={issuesTotal}
              icon={AlertTriangle}
              tone={issuesTotal > 0 ? "amber" : "default"}
            />
          </div>
          <VehiclesTable report={data} />
          <DriversTable report={data} />
        </>
      ) : null}
    </div>
  );
}

function useDuration() {
  const { t } = useTranslation();
  return (m: number | null) => {
    if (m == null) return '—';
    const { hours, minutes } = splitMinutes(m);
    // Oy miqyosida daqiqa shovqin: 10 soatdan oshsa butun soatgacha.
    if (hours >= 10 || (hours > 0 && minutes === 0)) {
      return t('vehicles.duration.h', { h: Math.round(m / 60) });
    }
    return hours > 0 ? t('vehicles.duration.hm', { h: hours, m: minutes }) : t('vehicles.duration.m', { m: minutes });
  };
}

/** Hisob oy o'rtasida boshlangan bo'lsa — aytiladi, oldingi kunlar taxmin qilinmaydi. */
function DataFromNote({ report }: { report: VehicleMonthReport }) {
  const { t } = useTranslation();
  const { formatDateAbsolute } = useFormatDate();
  if (
    !report.dataFrom ||
    report.dataFrom <= `${report.month}-01` ||
    report.dataFrom.slice(0, 7) !== report.month
  ) {
    return null;
  }
  return (
    <p className="text-xs text-muted-foreground">
      {t("vehicles.report.dataFrom", {
        date: formatDateAbsolute(report.dataFrom),
      })}
    </p>
  );
}

function VehiclesTable({ report }: { report: VehicleMonthReport }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const duration = useDuration();
  return (
    <Card>
      <CardContent className="space-y-3 p-4">
        <p className="font-semibold">{t("vehicles.report.byVehicle")}</p>
        <Table inset>
          <TableHeader>
            <TableRow>
              <TableHead>{t("vehicles.report.col.vehicle")}</TableHead>
              <TableHead className="text-right">
                {t("vehicles.report.col.distance")}
              </TableHead>
              <TableHead className="text-right">
                {t("vehicles.report.col.moving")}
              </TableHead>
              <TableHead className="text-right">
                {t("vehicles.report.col.idle")}
              </TableHead>
              <TableHead className="text-right">
                {t("vehicles.report.col.days")}
              </TableHead>
              <TableHead>{t("vehicles.report.col.issues")}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {report.vehicles.map((v) => {
              const issues = (
                ["overspeed", "afterHours", "powerCut"] as const
              ).filter((k) => v.events[k] > 0);
              return (
                <TableRow
                  key={v.id}
                  className="cursor-pointer"
                  onClick={() => navigate(`/vehicles/${v.id}`)}
                >
                  <TableCell className="whitespace-nowrap">
                    <span className="font-medium">{v.name}</span>
                    {v.plateNumber ? (
                      <span className="ml-2 font-mono text-xs text-muted-foreground">
                        {v.plateNumber}
                      </span>
                    ) : null}
                    {v.archived ? (
                      <Badge variant="outline" className="ml-2">
                        {t("vehicles.report.archived")}
                      </Badge>
                    ) : null}
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-right tabular-nums">
                    {km(v.distanceKm)}
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-right tabular-nums">
                    {duration(v.movingMinutes)}
                  </TableCell>
                  <TableCell
                    className={cn(
                      "text-right tabular-nums",
                      (v.idleMinutes ?? 0) >= 60 && "text-amber-600",
                    )}
                  >
                    {duration(v.idleMinutes)}
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-right tabular-nums">
                    {v.activeDays}
                  </TableCell>
                  <TableCell>
                    {issues.length === 0 && v.unassignedKm === 0 ? (
                      <span className="text-muted-foreground">—</span>
                    ) : (
                      <span className="flex flex-wrap gap-1">
                        {issues.map((k) => (
                          <IssueChip key={k}>
                            {t(`vehicles.report.issue.${k}`, {
                              count: v.events[k],
                            })}
                          </IssueChip>
                        ))}
                        {v.unassignedKm > 0 ? (
                          <IssueChip>
                            {t("vehicles.report.issue.unassigned", {
                              km: km(v.unassignedKm),
                            })}
                          </IssueChip>
                        ) : null}
                      </span>
                    )}
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}

function DriversTable({ report }: { report: VehicleMonthReport }) {
  const { t } = useTranslation();
  const duration = useDuration();
  if (report.drivers.length === 0 && report.totals.unassignedKm === 0)
    return null;
  return (
    <Card>
      <CardContent className="space-y-3 p-4">
        <p className="font-semibold">{t("vehicles.report.byDriver")}</p>
        <Table inset>
          <TableHeader>
            <TableRow>
              <TableHead>{t("vehicles.report.col.driver")}</TableHead>
              <TableHead className="text-right">
                {t("vehicles.report.col.distance")}
              </TableHead>
              <TableHead className="text-right">
                {t("vehicles.report.col.moving")}
              </TableHead>
              <TableHead className="text-right">
                {t("vehicles.report.col.idle")}
              </TableHead>
              <TableHead className="text-right">
                {t("vehicles.report.col.days")}
              </TableHead>
              <TableHead>{t("vehicles.report.col.vehicles")}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {report.drivers.map((d) => (
              <TableRow key={d.id}>
                <TableCell className="whitespace-nowrap font-medium">{d.name}</TableCell>
                <TableCell className="whitespace-nowrap text-right tabular-nums">
                  {km(d.distanceKm)}
                </TableCell>
                <TableCell className="whitespace-nowrap text-right tabular-nums">
                  {duration(d.movingMinutes)}
                </TableCell>
                <TableCell className="whitespace-nowrap text-right tabular-nums">
                  {duration(d.idleMinutes)}
                </TableCell>
                <TableCell className="whitespace-nowrap text-right tabular-nums">
                  {d.activeDays}
                </TableCell>
                <TableCell className="text-muted-foreground">
                  {d.vehicles.join(", ")}
                </TableCell>
              </TableRow>
            ))}
            {report.totals.unassignedKm > 0 ? (
              // Hech kim belgilanmagan paytdagi yurish — ruxsatsiz foydalanish bo'lishi mumkin.
              <TableRow className="bg-amber-500/5">
                <TableCell className="font-medium text-amber-600">
                  {t("vehicles.report.unassignedRow")}
                </TableCell>
                <TableCell className="text-right tabular-nums text-amber-600">
                  {km(report.totals.unassignedKm)}
                </TableCell>
                <TableCell
                  colSpan={4}
                  className="text-xs text-muted-foreground"
                >
                  {t("vehicles.report.unassignedHint")}
                </TableCell>
              </TableRow>
            ) : null}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}

function IssueChip({ children }: { children: React.ReactNode }) {
  return (
    <span className="inline-flex items-center rounded-full bg-amber-500/10 px-2 py-0.5 text-xs font-medium text-amber-700 dark:text-amber-400">
      {children}
    </span>
  );
}
