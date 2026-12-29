import { useMemo, useState } from "react";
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
  MapPin,
  Banknote,
  Ban,
  ListChecks,
  BarChart3,
} from "lucide-react";
import {
  PageHeader,
  LoadingState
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
  RankedList,
  ChartEmpty,
} from "@/components/charts";
import { SERIES } from '@/components/charts/palette';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Card, CardContent } from "@/components/ui/card";
import { useOrdersReport, type OrdersReport } from "@/modules/reports";
import { cn, formatMoney } from "@/lib/utils";
import {
  ON_SITE_ORDER_STATUS_FLOW,
  ORDER_STATUS_FLOW,
  WIP_OPEN_STATUSES,
} from "@/lib/order-status-flow";
import { useTranslation } from "@/i18n";
import { useLabels } from "@/i18n/useLabels";
import { CsvExportButton } from "@/components/common/CsvExportButton";
import { ChannelScopeTabs } from "@/components/reports/ChannelScopeTabs";
import {
  channelScopeToFulfillmentMode,
  type ChannelScope,
} from "@/components/reports/channel-scope";

const ON_SITE_OPEN = ["pending", "in_transit", "washing"] as const;

function normalizeOnSiteStatus(status: string): string {
  if (status === "completed" || status === "cancelled") return status;
  if (status === "pending") return "pending";
  if (status === "in_transit") return "in_transit";
  return "washing";
}

type TFn = (key: string, params?: Record<string, string | number>) => string;
type Labels = ReturnType<typeof useLabels>;

function CancelBlocks({
  data,
  t,
  orderStatus,
  cancelReasonCategories}: {
  data: OrdersReport;
  t: TFn;
  orderStatus: Labels["orderStatus"];
  cancelReasonCategories: Labels["cancelReasonCategories"];
}) {
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <ChartCard title={t("reports.orders.cancelReasons")}>
        {data.cancelled.reasons.length ? (
          <RankedList
            items={data.cancelled.reasons.map((r) => ({
              label:
                cancelReasonCategories[r.reason] ??
                (r.reason === "—"
                  ? t("reports.orders.legacyCancelReason")
                  : r.reason === "item_missing"
                    ? t("losses.title")
                    : r.reason),
              value: r.count}))}
            maxRows={8}
          />
        ) : (
          <ChartEmpty
            label={t("reports.orders.noCancellations")}
            icon={Ban}
          />
        )}
      </ChartCard>
      <ChartCard title={t("reports.orders.cancelFromStatus")}>
        {(data.cancelled.fromStatuses?.length ?? 0) > 0 ? (
          <DonutChart
            slices={(data.cancelled.fromStatuses ?? [])
              .map((r) => ({
                label:
                  orderStatus[r.status] ?? (r.status === "—" ? "—" : r.status),
                value: r.count}))
              .filter((s) => s.value > 0)
              .sort((a, b) => b.value - a.value)
              .map((s, i) => ({
                ...s,
                colorVar: SERIES[i % SERIES.length]}))}
            centerValue={String(
              (data.cancelled.fromStatuses ?? []).reduce(
                (sum, r) => sum + r.count,
                0,
              ),
            )}
            centerLabel={t("common.fields.total")}
          />
        ) : (
          <ChartEmpty
            label={t("reports.orders.noCancellations")}
            icon={Ban}
          />
        )}
      </ChartCard>
    </div>
  );
}

/** Umumiy: faqat taqqoslash + jami — sex pipeline yo‘q. */
function OrdersAllView({ data, t }: { data: OrdersReport; t: TFn }) {
  const split = data.byFulfillmentMode;
  return (
    <div className="space-y-6">
      <div className="space-y-3">
        <SectionHeading>{t("reports.channelViews.allTitle")}</SectionHeading>
        <p className="text-sm text-muted-foreground">
          {t("reports.channelViews.allIntro")}
        </p>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <MetricCard
            label={t("reports.orders.created")}
            value={data.created}
            icon={PlusCircle}
            tone="blue"
          />
          <MetricCard
            label={t("reports.orders.completed")}
            value={data.completed}
            icon={CheckCircle2}
            tone="green"
          />
          <MetricCard
            label={t("reports.orders.cancelled")}
            value={data.cancelled.count}
            icon={XCircle}
            tone="red"
            sub={data.moneyHidden ? undefined : formatMoney(data.cancelled.value)}
          />
          {data.moneyHidden ? null : (
            <MetricCard
              label={t("reports.overview.unpaid")}
              value={formatMoney(data.unpaid)}
              icon={HandCoins}
              tone="amber"
            />
          )}
        </div>
      </div>

      {split ? (
        <div className="space-y-3">
          <SectionHeading>
            {t("reports.fulfillmentFilter.splitTitle")}
          </SectionHeading>
          <p className="text-xs text-muted-foreground">
            {t("reports.channelViews.allSplitHint")}
          </p>
          <div className="grid gap-3 sm:grid-cols-2">
            {(
              [
                {
                  key: "workshop" as const,
                  icon: Factory,
                  accent: "border-l-emerald-500",
                  tone: "green" as const},
                {
                  key: "on_site" as const,
                  icon: MapPin,
                  accent: "border-l-indigo-500",
                  tone: "violet" as const},
              ] as const
            ).map(({ key, icon: Icon, accent }) => {
              const row = split[key];
              const rate =
                row.created > 0
                  ? Math.min(
                      100,
                      Math.round((row.completed / row.created) * 100),
                    )
                  : 0;
              return (
                <Card
                  key={key}
                  className={cn("overflow-hidden border-l-[3px]", accent)}
                >
                  <CardContent className="space-y-3 p-4">
                    <div className="flex items-center gap-2.5">
                      <Icon className="size-5 shrink-0" aria-hidden />
                      <div>
                        <p className="text-sm font-semibold">
                          {t(`fulfillmentMode.${key}`)}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {t("reports.fulfillmentFilter.completionRate", {
                            rate})}
                        </p>
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div className="rounded-lg bg-muted/40 px-2.5 py-2">
                        <p className="text-[11px] text-muted-foreground">
                          {t("reports.fulfillmentFilter.created")}
                        </p>
                        <p className="text-sm font-semibold tabular-nums">
                          {row.created}
                        </p>
                      </div>
                      <div className="rounded-lg bg-muted/40 px-2.5 py-2">
                        <p className="text-[11px] text-muted-foreground">
                          {t("reports.fulfillmentFilter.completed")}
                        </p>
                        <p className="text-sm font-semibold tabular-nums">
                          {row.completed}
                        </p>
                      </div>
                      {data.moneyHidden ? null : (
                        <div className="col-span-2 rounded-lg bg-muted/40 px-2.5 py-2">
                          <p className="flex items-center gap-1 text-[11px] text-muted-foreground">
                            <Banknote className="size-3" aria-hidden />
                            {t("reports.fulfillmentFilter.revenue")}
                          </p>
                          <p className="text-sm font-semibold tabular-nums">
                            {formatMoney(row.completedRevenue)}
                          </p>
                        </div>
                      )}
                      {!data.moneyHidden && row.paidRevenue != null ? (
                        <div className="col-span-2 rounded-lg bg-muted/40 px-2.5 py-2">
                          <p className="text-[11px] text-muted-foreground">
                            {t("reports.fulfillmentFilter.paidRevenue")}
                          </p>
                          <p className="text-sm font-semibold tabular-nums">
                            {formatMoney(row.paidRevenue)}
                          </p>
                        </div>
                      ) : null}
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </div>
      ) : null}

      <p className="rounded-lg border border-dashed bg-muted/30 px-3 py-2.5 text-xs text-muted-foreground">
        {t("reports.channelViews.allCta")}
      </p>
    </div>
  );
}

/** Sex: to‘liq sex oqimi (olib ketish → qadoqlash → yetkazish). */
function OrdersWorkshopView({
  data,
  t,
  orderStatus,
  rewashCategories,
  cancelReasonCategories}: {
  data: OrdersReport;
  t: TFn;
  orderStatus: Labels["orderStatus"];
  rewashCategories: Labels["rewashCategories"];
  cancelReasonCategories: Labels["cancelReasonCategories"];
}) {
  const statusCountByKey = new Map(
    data.statusCounts.map((s) => [s.status, s.count]),
  );
  const statusSlices = [...ORDER_STATUS_FLOW, "cancelled" as const].map(
    (status, i) => ({
      label:
        status === "cancelled"
          ? t("reports.orders.cancelled")
          : (orderStatus[status] ?? status),
      value: statusCountByKey.get(status) ?? 0,
      colorVar: SERIES[i % SERIES.length]}),
  );
  const statusTotal = statusSlices.reduce((sum, s) => sum + s.value, 0);

  const stageItems = [
    {
      label: t("reports.orders.stagePickup"),
      value: Number(data.stages.pickupLag),
      colorVar: "var(--c3)"},
    {
      label: t("reports.orders.stageWash"),
      value: Number(data.stages.wash),
      colorVar: "var(--c1)"},
    {
      label: t("reports.orders.stagePackage"),
      value: Number(data.stages.package),
      colorVar: "var(--c2)"},
    {
      label: t("reports.orders.stageDelivery"),
      value: Number(data.stages.delivery),
      colorVar: "var(--c5)"},
  ];
  const stagesHaveData = stageItems.some((s) => s.value > 0);

  const wipCountByStatus = new Map(
    data.wipByStatus.map((s) => [s.status, s.count]),
  );
  const wipSlices = WIP_OPEN_STATUSES.map((status, i) => ({
    label: orderStatus[status] ?? status,
    value: wipCountByStatus.get(status) ?? 0,
    colorVar: SERIES[i % SERIES.length]}));
  const wipTotal = wipSlices.reduce((s, x) => s + x.value, 0);

  const reasonSlices = data.rewash.reasons
    .map((r, i) => ({
      label: r.reason === "—" ? "—" : (rewashCategories[r.reason] ?? r.reason),
      value: r.count,
      colorVar: SERIES[i % SERIES.length]}))
    .filter((s) => s.value > 0);

  const rewashSourceCount = new Map(
    data.rewash.bySource.map((r) => [r.source, r.count]),
  );
  const rewashSourceSlices = [
    {
      label: t("reports.orders.rewashSourceWorkshop"),
      value: rewashSourceCount.get("workshop") ?? 0,
      colorVar: "var(--c3)"},
    {
      label: t("reports.orders.rewashSourceDelivery"),
      value: rewashSourceCount.get("delivery") ?? 0,
      colorVar: "var(--c5)"},
    {
      label: t("reports.orders.rewashSourceOther"),
      value: rewashSourceCount.get("other") ?? 0,
      colorVar: "var(--c6)"},
  ];

  const hasOnTime = data.delivery.scheduledCount > 0;
  const onTimeSlices = [
    {
      label: t("reports.orders.onTime"),
      value: data.delivery.onTime,
      colorVar: "var(--c4)"},
    {
      label: t("reports.orders.late"),
      value: data.delivery.late,
      colorVar: "var(--c6)"},
  ];

  return (
    <div className="space-y-6">
      <div className="space-y-3">
        <SectionHeading>
          {t("reports.channelViews.workshopTitle")}
        </SectionHeading>
        <p className="text-sm text-muted-foreground">
          {t("reports.channelViews.workshopIntro")}
        </p>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <MetricCard
            label={t("reports.orders.created")}
            value={data.created}
            icon={PlusCircle}
            tone="blue"
          />
          <MetricCard
            label={t("reports.orders.completed")}
            value={data.completed}
            icon={CheckCircle2}
            tone="green"
          />
          <MetricCard
            label={t("reports.orders.delivered")}
            value={data.delivery.deliveredCount}
            icon={Truck}
            tone="teal"
          />
          <MetricCard
            label={t("reports.overview.wipOpen")}
            value={data.wipOpen}
            icon={Factory}
            tone="violet"
            hint={t("reports.hints.wipOpen")}
          />
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          <MetricCard
            label={t("reports.orders.cancelled")}
            value={data.cancelled.count}
            icon={XCircle}
            tone="red"
            sub={data.moneyHidden ? undefined : formatMoney(data.cancelled.value)}
          />
          {data.moneyHidden ? null : (
            <MetricCard
              label={t("reports.overview.unpaid")}
              value={formatMoney(data.unpaid)}
              icon={HandCoins}
              tone="amber"
            />
          )}
          {data.moneyHidden ? null : (
            <MetricCard
              label={t("reports.overview.collectionRate")}
              value={
                data.collectionRate != null
                  ? `${data.collectionRate}%`
                  : t("reports.hints.na")
              }
              icon={Percent}
              tone="green"
            />
          )}
        </div>
      </div>

      <ChartCard title={t("reports.orders.statusDistribution")}>
        {statusTotal > 0 ? (
          <DonutChart
            slices={statusSlices}
            centerValue={String(statusTotal)}
            centerLabel={t("common.fields.total")}
          />
        ) : (
          <ChartEmpty label={t("reports.empty")} icon={BarChart3} />
        )}
      </ChartCard>

      <CancelBlocks
        data={data}
        t={t}
        orderStatus={orderStatus}
        cancelReasonCategories={cancelReasonCategories}
      />

      <div className="space-y-3">
        <SectionHeading>{t("reports.sections.throughput")}</SectionHeading>
        <div className="grid gap-4 lg:grid-cols-2">
          <ChartCard
            title={t("reports.orders.stagesTitle")}
            subtitle={t("reports.orders.hours", {
              hours: data.delivery.avgLeadTimeHours})}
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
              <ChartEmpty label={t("reports.empty")} icon={BarChart3} />
            )}
          </ChartCard>
          <ChartCard title={t("reports.orders.orderTypeTitle")}>
            {data.byOrderType.length ? (
              <div className="w-full min-w-0 overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>{t("reports.orders.orderType")}</TableHead>
                    <TableHead className="text-right">
                      {t("orderUrgent.badge")}
                    </TableHead>
                      <TableHead className="text-right">
                        {t("reports.orders.count")}
                      </TableHead>
                      <TableHead className="text-right whitespace-nowrap">
                        {t("reports.orders.avgLeadTime")}
                      </TableHead>
                      {data.moneyHidden ? null : (
                        <TableHead className="text-right">
                          {t("reports.kpi.revenue")}
                        </TableHead>
                      )}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {data.byOrderType.map((p) => (
                      <TableRow key={p.orderType}>
                        <TableCell className="font-medium">
                          {t(`orderType.${p.orderType}`)}
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {p.urgentCount}
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {p.count}
                        </TableCell>
                        <TableCell className="text-right tabular-nums text-muted-foreground whitespace-nowrap">
                          {t("reports.orders.hours", {
                            hours: p.avgLeadTimeHours})}
                        </TableCell>
                        {data.moneyHidden ? null : (
                          <TableCell className="text-right font-semibold tabular-nums whitespace-nowrap">
                            {formatMoney(p.revenue)}
                          </TableCell>
                        )}
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            ) : (
              <ChartEmpty label={t("reports.empty")} icon={ListChecks} />
            )}
          </ChartCard>
        </div>
        <ChartCard
          title={t("reports.channelViews.workshopWip")}
          hint={t("reports.hints.wipByStatus")}
        >
          {wipTotal > 0 ? (
            <DonutChart
              slices={wipSlices}
              size={300}
              compact
              centerValue={String(wipTotal)}
              centerLabel={t("reports.overview.wipOpen")}
            />
          ) : (
            <ChartEmpty label={t("reports.empty")} icon={ListChecks} />
          )}
        </ChartCard>
      </div>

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
              counted: data.rewash.counted})}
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
              hasOnTime
                ? t("reports.orders.lateCount", {
                    count: data.delivery.late})
                : undefined
            }
          />
          <MetricCard
            label={t("reports.orders.avgLeadTime")}
            value={t("reports.orders.hours", {
              hours: data.delivery.avgLeadTimeHours})}
            icon={Clock}
            tone="violet"
          />
          {data.moneyHidden ? null : (
            <MetricCard
              label={t("reports.orders.cancelLoss")}
              value={formatMoney(data.cancelled.value)}
              icon={XCircle}
              tone="red"
            />
          )}
        </div>
        <div className="grid gap-4 lg:grid-cols-3">
          <ChartCard title={t("reports.orders.rewashReasons")}>
            {reasonSlices.length ? (
              <DonutChart
                slices={reasonSlices}
                centerValue={String(
                  reasonSlices.reduce((s, x) => s + x.value, 0),
                )}
                centerLabel={t("common.fields.total")}
                legendBelow
              />
            ) : (
              <ChartEmpty label={t("reports.workforce.noRewash")} icon={RefreshCcw} />
            )}
          </ChartCard>
          <ChartCard title={t("reports.orders.returnedFrom")}>
            {rewashSourceSlices.some((s) => s.value > 0) ? (
              <DonutChart
                slices={rewashSourceSlices}
                centerValue={String(
                  rewashSourceSlices.reduce((s, x) => s + x.value, 0),
                )}
                centerLabel={t("common.fields.total")}
                legendBelow
                legendIncludeZero
              />
            ) : (
              <ChartEmpty label={t("reports.workforce.noRewash")} icon={RefreshCcw} />
            )}
          </ChartCard>
          <ChartCard title={t("reports.orders.onTimeDelivery")}>
            {hasOnTime ? (
              <DonutChart
                slices={onTimeSlices}
                centerValue={`${data.delivery.onTimeRate}%`}
                centerLabel={t("reports.orders.onTime")}
                legendBelow
                legendIncludeZero
              />
            ) : (
              <ChartEmpty label={t("reports.empty")} icon={BarChart3} />
            )}
          </ChartCard>
        </div>
      </div>
    </div>
  );
}

/** Joyida: qisqa oqim — sex logistikasi yo‘q. */
function OrdersOnSiteView({
  data,
  t,
  orderStatus,
  rewashCategories,
  cancelReasonCategories}: {
  data: OrdersReport;
  t: TFn;
  orderStatus: Labels["orderStatus"];
  rewashCategories: Labels["rewashCategories"];
  cancelReasonCategories: Labels["cancelReasonCategories"];
}) {
  const statusMap = useMemo(() => {
    const m = new Map<string, number>();
    for (const s of data.statusCounts) {
      const key = normalizeOnSiteStatus(s.status);
      m.set(key, (m.get(key) ?? 0) + s.count);
    }
    return m;
  }, [data.statusCounts]);

  const statusSlices = [...ON_SITE_ORDER_STATUS_FLOW, "cancelled" as const].map(
    (status, i) => ({
      label:
        status === "cancelled"
          ? t("reports.orders.cancelled")
          : status === "washing"
            ? t("reports.channelViews.onSiteStatusWashing")
            : status === "in_transit"
              ? t("reports.channelViews.onSiteStatusTransit")
              : status === "pending"
                ? t("reports.channelViews.onSiteStatusPending")
                : (orderStatus[status] ?? status),
      value: statusMap.get(status) ?? 0,
      colorVar: SERIES[i % SERIES.length]}),
  );
  const statusTotal = statusSlices.reduce((s, x) => s + x.value, 0);

  const openByStatus = useMemo(() => {
    const m = new Map<string, number>();
    for (const s of data.wipByStatus) {
      const key = normalizeOnSiteStatus(s.status);
      if (key === "completed" || key === "cancelled") continue;
      m.set(key, (m.get(key) ?? 0) + s.count);
    }
    return m;
  }, [data.wipByStatus]);

  const openSlices = ON_SITE_OPEN.map((status, i) => ({
    label:
      status === "washing"
        ? t("reports.channelViews.onSiteStatusWashing")
        : status === "in_transit"
          ? t("reports.channelViews.onSiteStatusTransit")
          : t("reports.channelViews.onSiteStatusPending"),
    value: openByStatus.get(status) ?? 0,
    colorVar: SERIES[i % SERIES.length]}));
  const openTotal = openSlices.reduce((s, x) => s + x.value, 0);

  const reasonSlices = data.rewash.reasons
    .map((r, i) => ({
      label: r.reason === "—" ? "—" : (rewashCategories[r.reason] ?? r.reason),
      value: r.count,
      colorVar: SERIES[i % SERIES.length]}))
    .filter((s) => s.value > 0);

  return (
    <div className="space-y-6">
      <div className="space-y-3">
        <SectionHeading>{t("reports.channelViews.onSiteTitle")}</SectionHeading>
        <p className="text-sm text-muted-foreground">
          {t("reports.channelViews.onSiteIntro")}
        </p>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <MetricCard
            label={t("reports.orders.created")}
            value={data.created}
            icon={PlusCircle}
            tone="blue"
          />
          <MetricCard
            label={t("reports.orders.completed")}
            value={data.completed}
            icon={CheckCircle2}
            tone="green"
          />
          <MetricCard
            label={t("reports.channelViews.onSiteOpen")}
            value={openTotal || data.wipOpen}
            icon={MapPin}
            tone="violet"
          />
          <MetricCard
            label={t("reports.orders.cancelled")}
            value={data.cancelled.count}
            icon={XCircle}
            tone="red"
            sub={data.moneyHidden ? undefined : formatMoney(data.cancelled.value)}
          />
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          <MetricCard
            label={t("reports.orders.rewashRate")}
            value={`${data.rewash.rate}%`}
            icon={RefreshCcw}
            tone="amber"
            sub={t("reports.orders.rewashSub", {
              returned: data.rewash.returned,
              counted: data.rewash.counted})}
          />
          <MetricCard
            label={t("reports.channelViews.onSiteCycle")}
            value={t("reports.orders.hours", {
              hours: data.delivery.avgLeadTimeHours})}
            icon={Clock}
            tone="violet"
          />
          {data.moneyHidden ? null : (
            <MetricCard
              label={t("reports.overview.unpaid")}
              value={formatMoney(data.unpaid)}
              icon={HandCoins}
              tone="amber"
            />
          )}
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <ChartCard title={t("reports.channelViews.onSiteFlow")}>
          {statusTotal > 0 ? (
            <DonutChart
              slices={statusSlices}
              centerValue={String(statusTotal)}
              centerLabel={t("common.fields.total")}
              legendIncludeZero
            />
          ) : (
            <ChartEmpty label={t("reports.empty")} icon={ListChecks} />
          )}
        </ChartCard>
        <ChartCard title={t("reports.channelViews.onSiteOpenByStep")}>
          {openTotal > 0 ? (
            <DonutChart
              slices={openSlices}
              centerValue={String(openTotal)}
              centerLabel={t("reports.channelViews.onSiteOpen")}
              legendIncludeZero
            />
          ) : (
            <ChartEmpty label={t("reports.empty")} icon={ListChecks} />
          )}
        </ChartCard>
      </div>

      <CancelBlocks
        data={data}
        t={t}
        orderStatus={orderStatus}
        cancelReasonCategories={cancelReasonCategories}
      />

      <div className="grid gap-4 lg:grid-cols-2">
        <ChartCard title={t("reports.orders.rewashReasons")}>
          {reasonSlices.length ? (
            <DonutChart
              slices={reasonSlices}
              centerValue={String(
                reasonSlices.reduce((s, x) => s + x.value, 0),
              )}
              centerLabel={t("common.fields.total")}
              legendBelow
            />
          ) : (
            <ChartEmpty label={t("reports.workforce.noRewash")} icon={RefreshCcw} />
          )}
        </ChartCard>
        <ChartCard title={t("reports.orders.orderTypeTitle")}>
          {data.byOrderType.length ? (
            <div className="w-full min-w-0 overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t("reports.orders.orderType")}</TableHead>
                    <TableHead className="text-right">
                      {t("orderUrgent.badge")}
                    </TableHead>
                    <TableHead className="text-right">
                      {t("reports.orders.count")}
                    </TableHead>
                    {data.moneyHidden ? null : (
                      <TableHead className="text-right">
                        {t("reports.kpi.revenue")}
                      </TableHead>
                    )}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.byOrderType.map((p) => (
                    <TableRow key={p.orderType}>
                      <TableCell className="font-medium">
                        {t(`orderType.${p.orderType}`)}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {p.urgentCount}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {p.count}
                      </TableCell>
                      {data.moneyHidden ? null : (
                        <TableCell className="text-right font-semibold tabular-nums">
                          {formatMoney(p.revenue)}
                        </TableCell>
                      )}
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          ) : (
            <ChartEmpty label={t("reports.empty")} icon={BarChart3} />
          )}
        </ChartCard>
      </div>
    </div>
  );
}

export function ReportsOrdersPage() {
  const { t } = useTranslation();
  const { orderStatus, rewashCategories, cancelReasonCategories } = useLabels();
  const [range, setRange] = useState<DateRangeValue>({
    period: "last30",
    dateFrom: "",
    dateTo: ""});
  const [channelScope, setChannelScope] = useState<ChannelScope>("all");
  const fulfillmentMode = channelScopeToFulfillmentMode(channelScope);
  const { data, isLoading } = useOrdersReport({
    ...range,
    fulfillmentMode});

  return (
    <div>
      <PageHeader
        title={t("reports.orders.title")}
        description={t("reports.orders.description")}
        icon={PackageSearch}
        action={<DateRangeFilter value={range} onChange={setRange} variant="solid" />}
        inline={
          <CsvExportButton
              filename={`buyurtmalar-${String(data?.from ?? "").slice(0, 10) || "davr"}`}
              title="Buyurtmalar holati"
              from={data?.from}
              to={data?.to}
              headers={["Holat", "Soni"]}
              rows={
                data?.statusCounts.map((row) => ({
                  Holat: orderStatus[row.status] ?? row.status,
                  Soni: row.count})) ?? []
              }
            />
        }
      />
<ChannelScopeTabs
        value={channelScope}
        onChange={setChannelScope}
        className="mb-4"
      />

      {isLoading || !data ? (
        <LoadingState kind="data" />
      ) : channelScope === "all" ? (
        <OrdersAllView data={data} t={t} />
      ) : channelScope === "on_site" ? (
        <OrdersOnSiteView
          data={data}
          t={t}
          orderStatus={orderStatus}
          rewashCategories={rewashCategories}
          cancelReasonCategories={cancelReasonCategories}
        />
      ) : (
        <OrdersWorkshopView
          data={data}
          t={t}
          orderStatus={orderStatus}
          rewashCategories={rewashCategories}
          cancelReasonCategories={cancelReasonCategories}
        />
      )}
    </div>
  );
}
