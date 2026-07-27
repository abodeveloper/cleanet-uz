import { useState } from "react";
import {
  PackageSearch,
  PlusCircle,
  CheckCircle2,
  XCircle,
  Truck,
  Clock,
  RefreshCcw,
  Timer,
  HandCoins,
  Percent,
  Factory,
} from "lucide-react";
import {
  PageHeader,
  LoadingState,
  DateRangeActiveBanner,
} from "@/components/common";
import {
  DateRangeFilter,
  type DateRangeValue,
} from "@/components/common/DateRangeFilter";
import { MetricCard, SectionHeading } from "@/pages/dashboard/_components";
import {
  ChartCard,
  HBarChart,
  DonutChart,
  ChartEmpty,
  SERIES,
} from "@/components/charts";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useOrdersReport } from "@/modules/reports";
import { formatMoney } from "@/lib/utils";
import { WIP_OPEN_STATUSES } from "@/lib/order-status-flow";
import { useTranslation } from "@/i18n";
import { useLabels } from "@/i18n/useLabels";
import { CsvExportButton } from "@/components/common/CsvExportButton";

export function ReportsOrdersPage() {
  const { t } = useTranslation();
  const { orderStatus, roles, rewashCategories } = useLabels();
  const [range, setRange] = useState<DateRangeValue>({
    period: "last30",
    dateFrom: "",
    dateTo: "",
  });
  const { data, isLoading } = useOrdersReport(range);

  const statusItems =
    data?.statusCounts
      .map((s) => ({
        label: orderStatus[s.status] ?? s.status,
        value: s.count,
      }))
      .sort((a, b) => b.value - a.value) ?? [];

  const stageItems = data
    ? [
        {
          label: t("reports.orders.stagePickup"),
          value: Number(data.stages.pickupLag),
          colorVar: "var(--c3)",
        },
        {
          label: t("reports.orders.stageWash"),
          value: Number(data.stages.wash),
          colorVar: "var(--c1)",
        },
        {
          label: t("reports.orders.stagePackage"),
          value: Number(data.stages.package),
          colorVar: "var(--c2)",
        },
        {
          label: t("reports.orders.stageDelivery"),
          value: Number(data.stages.delivery),
          colorVar: "var(--c5)",
        },
      ]
    : [];
  const stagesHaveData = stageItems.some((s) => s.value > 0);

  const reasonItems =
    data?.rewash.reasons.map((r) => ({
      label:
        r.reason === "—"
          ? "—"
          : (rewashCategories[r.reason] ?? r.reason),
      value: r.count,
      colorVar: "var(--c6)",
    })) ?? [];

  const onTimeSlices = data
    ? [
        {
          label: t("reports.orders.onTime"),
          value: data.delivery.onTime,
          colorVar: "var(--c4)",
        },
        {
          label: t("reports.orders.late"),
          value: data.delivery.late,
          colorVar: "var(--c6)",
        },
      ]
    : [];
  const hasOnTimeData = (data?.delivery.scheduledCount ?? 0) > 0;

  const wipCountByStatus = new Map(
    data?.wipByStatus.map((s) => [s.status, s.count]) ?? [],
  );
  const wipSlices = WIP_OPEN_STATUSES.map((status, i) => ({
    label: orderStatus[status] ?? status,
    value: wipCountByStatus.get(status) ?? 0,
    colorVar: SERIES[i % SERIES.length],
  }));
  const hasWip = wipSlices.some((s) => s.value > 0);

  return (
    <div>
      <PageHeader
        title={t("reports.orders.title")}
        description={t("reports.orders.description")}
        icon={PackageSearch}
        action={
          <div className="flex flex-wrap gap-2">
            <DateRangeFilter
              value={range}
              onChange={setRange}
              variant="solid"
            />
            <CsvExportButton
              filename={`buyurtmalar-${String(data?.from ?? "").slice(0, 10) || "davr"}`}
              title="Buyurtmalar holati"
              from={data?.from}
              to={data?.to}
              headers={["Holat", "Soni"]}
              rows={
                data?.statusCounts.map((row) => ({
                  Holat: orderStatus[row.status] ?? row.status,
                  Soni: row.count,
                })) ?? []
              }
            />
          </div>
        }
      />

      <DateRangeActiveBanner
        value={range}
        onClear={() => setRange({ period: "", dateFrom: "", dateTo: "" })}
        className="mb-4"
      />

      {isLoading || !data ? (
        <LoadingState />
      ) : (
        <div className="space-y-6">
          {/* Hajm */}
          <div className="space-y-3">
            <SectionHeading>{t("reports.sections.volume")}</SectionHeading>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <MetricCard
                label={t("reports.orders.created")}
                value={data.created}
                icon={PlusCircle}
                tone="blue"
                hint={t("reports.hints.created")}
              />
              <MetricCard
                label={t("reports.orders.completed")}
                value={data.completed}
                icon={CheckCircle2}
                tone="green"
                hint={t("reports.hints.completed")}
              />
              <MetricCard
                label={t("reports.orders.cancelled")}
                value={data.cancelled.count}
                icon={XCircle}
                tone="red"
                sub={formatMoney(data.cancelled.value)}
                hint={t("reports.hints.cancelled")}
              />
              <MetricCard
                label={t("reports.orders.delivered")}
                value={data.delivery.deliveredCount}
                icon={Truck}
                tone="teal"
                hint={t("reports.hints.delivered")}
              />
            </div>
            <div className="grid gap-4 sm:grid-cols-3">
              <MetricCard
                label={t("reports.overview.unpaid")}
                value={formatMoney(data.unpaid)}
                icon={HandCoins}
                tone="amber"
                hint={t("reports.hints.unpaid")}
              />
              <MetricCard
                label={t("reports.overview.collectionRate")}
                value={
                  data.collectionRate != null
                    ? `${data.collectionRate}%`
                    : t("reports.hints.na")
                }
                icon={Percent}
                tone="green"
                hint={t("reports.hints.collectionRate")}
              />
              <MetricCard
                label={t("reports.overview.wipOpen")}
                value={data.wipOpen}
                icon={Factory}
                tone="violet"
                hint={t("reports.hints.wipOpen")}
              />
            </div>
          </div>

          {/* Holat / bekor */}
          <div className="grid gap-4 lg:grid-cols-2">
            <ChartCard title={t("reports.orders.statusDistribution")}>
              {statusItems.length ? (
                <HBarChart items={statusItems} maxRows={12} />
              ) : (
                <ChartEmpty label={t("reports.empty")} />
              )}
            </ChartCard>
            <ChartCard title={t("reports.orders.cancelReasons")}>
              {data.cancelled.reasons.length ? (
                <HBarChart
                  items={data.cancelled.reasons.map((r) => ({
                    label: r.reason,
                    value: r.count,
                    colorVar: "var(--c6)",
                  }))}
                  maxRows={8}
                />
              ) : (
                <ChartEmpty label={t("reports.orders.noCancellations")} />
              )}
            </ChartCard>
          </div>

          {/* Sikl vaqti + express */}
          <div className="space-y-3">
            <SectionHeading>{t("reports.sections.throughput")}</SectionHeading>
            <div className="grid gap-4 lg:grid-cols-2">
              <ChartCard
                title={t("reports.orders.stagesTitle")}
                subtitle={t("reports.orders.hours", {
                  hours: data.delivery.avgLeadTimeHours,
                })}
                hint={t("reports.hints.stages")}
              >
                {stagesHaveData ? (
                  <HBarChart
                    items={stageItems}
                    formatValue={(n) =>
                      t("reports.orders.hours", { hours: n.toFixed(1) })
                    }
                  />
                ) : (
                  <ChartEmpty label={t("reports.empty")} />
                )}
              </ChartCard>
              <ChartCard title={t("reports.orders.priorityTitle")}>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>{t("reports.orders.priority")}</TableHead>
                      <TableHead className="text-right">
                        {t("reports.orders.count")}
                      </TableHead>
                      <TableHead className="text-right">
                        {t("reports.orders.avgLeadTime")}
                      </TableHead>
                      <TableHead className="text-right">
                        {t("reports.kpi.revenue")}
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {data.byPriority.map((p) => (
                      <TableRow key={p.priority}>
                        <TableCell className="font-medium">
                          {t(`orderPriority.${p.priority}`)}
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {p.count}
                        </TableCell>
                        <TableCell className="text-right tabular-nums text-muted-foreground">
                          {t("reports.orders.hours", {
                            hours: p.avgLeadTimeHours,
                          })}
                        </TableCell>
                        <TableCell className="text-right font-semibold tabular-nums">
                          {formatMoney(p.revenue)}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </ChartCard>
            </div>
            {hasWip ? (
              <ChartCard
                title={t("reports.overview.wipByStatus")}
                hint={t("reports.hints.wipByStatus")}
              >
                <DonutChart
                  slices={wipSlices}
                  size={300}
                  compact
                  centerValue={String(
                    wipSlices.reduce((sum, s) => sum + s.value, 0),
                  )}
                  centerLabel={t("reports.overview.wipOpen")}
                />
              </ChartCard>
            ) : null}
          </div>

          {/* Sifat & yetkazish */}
          <div className="space-y-3">
            <SectionHeading>{t("reports.sections.quality")}</SectionHeading>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <MetricCard
                label={t("reports.orders.rewashRate")}
                value={`${data.rewash.rate}%`}
                icon={RefreshCcw}
                tone="amber"
                sub={t("reports.orders.rewashSub", {
                  returned: data.rewash.returned,
                  counted: data.rewash.counted,
                })}
                hint={t("reports.hints.rewashRate")}
              />
              <MetricCard
                label={t("reports.orders.onTimeRate")}
                value={
                  data.delivery.onTimeRate != null
                    ? `${data.delivery.onTimeRate}%`
                    : t("reports.hints.na")
                }
                icon={Timer}
                tone="green"
                sub={
                  hasOnTimeData
                    ? t("reports.orders.lateCount", {
                        count: data.delivery.late,
                      })
                    : undefined
                }
                hint={t("reports.hints.onTimeRate")}
              />
              <MetricCard
                label={t("reports.orders.avgLeadTime")}
                value={t("reports.orders.hours", {
                  hours: data.delivery.avgLeadTimeHours,
                })}
                icon={Clock}
                tone="violet"
                hint={t("reports.hints.avgLeadTime")}
              />
              <MetricCard
                label={t("reports.orders.cancelLoss")}
                value={formatMoney(data.cancelled.value)}
                icon={XCircle}
                tone="red"
                hint={t("reports.hints.cancelLoss")}
              />
            </div>
            <div className="grid gap-4 lg:grid-cols-3">
              <ChartCard
                title={t("reports.orders.rewashReasons")}
                className="lg:col-span-1"
              >
                {reasonItems.length ? (
                  <HBarChart items={reasonItems} maxRows={6} />
                ) : (
                  <ChartEmpty label={t("reports.workforce.noRewash")} />
                )}
              </ChartCard>
              <ChartCard
                title={t("reports.orders.whoReturned")}
                className="lg:col-span-1"
              >
                {data.rewash.byRole.length ? (
                  <HBarChart
                    items={data.rewash.byRole.map((r) => ({
                      label: roles[r.role] ?? r.role,
                      value: r.count,
                      colorVar: "var(--c3)",
                    }))}
                    maxRows={5}
                  />
                ) : (
                  <ChartEmpty label={t("reports.workforce.noRewash")} />
                )}
              </ChartCard>
              <ChartCard
                title={t("reports.orders.onTimeDelivery")}
                className="lg:col-span-1"
                hint={t("reports.hints.onTimeRate")}
              >
                {hasOnTimeData ? (
                  <DonutChart
                    slices={onTimeSlices}
                    centerValue={`${data.delivery.onTimeRate}%`}
                    centerLabel={t("reports.orders.onTime")}
                  />
                ) : (
                  <ChartEmpty label={t("reports.empty")} />
                )}
              </ChartCard>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
