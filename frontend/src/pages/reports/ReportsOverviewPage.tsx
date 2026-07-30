import { useState } from "react";
import {
  LineChart,
  Wallet,
  TrendingUp,
  TrendingDown,
  ShoppingBag,
  CheckCircle2,
  Coins,
  UserPlus,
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
import { FinanceSummaryCard } from "@/pages/finance/FinanceSummaryCard";
import { MetricCard, SectionHeading } from "@/pages/dashboard/_components";
import {
  GrowthPill,
  ChartCard,
  TrendChart,
  HBarChart,
  RankedList,
  ChartEmpty,
} from "@/components/charts";
import { Boxes, Zap, Repeat } from "lucide-react";
import { useOverviewReport } from "@/modules/reports";
import { formatMoney } from "@/lib/utils";
import { useTranslation } from "@/i18n";
import { useLabels } from "@/i18n/useLabels";
import { CsvExportButton } from "@/components/common/CsvExportButton";
import {
  FulfillmentModeFilterSelect,
  type FulfillmentModeFilter,
} from "@/components/reports/FulfillmentModeFilterSelect";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export function ReportsOverviewPage() {
  const { t } = useTranslation();
  const { orderStatus } = useLabels();
  const [range, setRange] = useState<DateRangeValue>({
    period: "last30",
    dateFrom: "",
    dateTo: "",
  });
  const [fulfillmentMode, setFulfillmentMode] =
    useState<FulfillmentModeFilter>("");
  const { data, isLoading } = useOverviewReport({
    ...range,
    fulfillmentMode,
  });

  const k = data?.kpi;
  const revTrend =
    data?.trend.map((p) => ({ label: p.day, value: Number(p.revenue) })) ?? [];
  const ordTrend =
    data?.trend.map((p) => ({ label: p.day, value: p.orders })) ?? [];
  const shortDay = (s: string) => s.slice(5);
  const wipBars =
    data?.wipByStatus
      .map((s) => ({
        label: orderStatus[s.status] ?? s.status,
        value: s.count,
      }))
      .sort((a, b) => b.value - a.value) ?? [];

  return (
    <div>
      <PageHeader
        title={t("reports.overview.title")}
        description={t("reports.overview.description")}
        icon={LineChart}
        action={
          <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:flex-wrap sm:items-stretch">
            <FulfillmentModeFilterSelect
              value={fulfillmentMode}
              onChange={setFulfillmentMode}
            />
            <DateRangeFilter
              value={range}
              onChange={setRange}
              variant="solid"
            />
            <CsvExportButton
              filename={`kunlik-hisobot-${String(data?.from ?? "").slice(0, 10) || "davr"}`}
              title="Kunlik hisobot"
              from={data?.from}
              to={data?.to}
              headers={["Sana", "Daromad", "Buyurtmalar"]}
              rows={
                data?.trend.map((row) => ({
                  Sana: row.day,
                  Daromad: row.revenue,
                  Buyurtmalar: row.orders,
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

      {isLoading || !k ? (
        <LoadingState />
      ) : (
        <div className="space-y-6">
          {data.byFulfillmentMode ? (
            <div className="space-y-3">
              <SectionHeading>
                {t("reports.fulfillmentFilter.splitTitle")}
              </SectionHeading>
              <div className="grid gap-3 sm:grid-cols-2">
                {(
                  [
                    ["workshop", data.byFulfillmentMode.workshop],
                    ["on_site", data.byFulfillmentMode.on_site],
                  ] as const
                ).map(([key, row]) => (
                  <Card key={key}>
                    <CardHeader className="pb-2">
                      <CardTitle className="text-base">
                        {t(`fulfillmentMode.${key}`)}
                      </CardTitle>
                    </CardHeader>
                    <CardContent className="grid grid-cols-3 gap-2 text-sm">
                      <div>
                        <p className="text-muted-foreground">
                          {t("reports.fulfillmentFilter.created")}
                        </p>
                        <p className="font-semibold tabular-nums">{row.created}</p>
                      </div>
                      <div>
                        <p className="text-muted-foreground">
                          {t("reports.fulfillmentFilter.completed")}
                        </p>
                        <p className="font-semibold tabular-nums">
                          {row.completed}
                        </p>
                      </div>
                      <div>
                        <p className="text-muted-foreground">
                          {t("reports.fulfillmentFilter.revenue")}
                        </p>
                        <p className="font-semibold tabular-nums">
                          {formatMoney(row.completedRevenue)}
                        </p>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            </div>
          ) : null}

          {/* Moliya */}
          <div className="space-y-3">
            <SectionHeading>{t("reports.sections.finance")}</SectionHeading>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <FinanceSummaryCard
                icon={TrendingUp}
                label={t("reports.kpi.revenue")}
                value={formatMoney(k.revenue)}
                tone="green"
                hint={t("reports.hints.revenue")}
                footer={<GrowthPill value={k.revenueGrowth} />}
              />
              <FinanceSummaryCard
                icon={Wallet}
                label={t("reports.kpi.profit")}
                value={formatMoney(k.profit)}
                tone="teal"
                hint={t("reports.hints.profit")}
                footer={
                  <GrowthPill
                    value={k.profitGrowth}
                    suffix={t("reports.kpi.margin", { margin: k.margin })}
                  />
                }
              />
              <FinanceSummaryCard
                icon={TrendingDown}
                label={t("reports.kpi.expenses")}
                value={formatMoney(k.expenses)}
                tone="red"
                hint={t("reports.hints.expenses")}
              />
              <FinanceSummaryCard
                icon={Coins}
                label={t("reports.kpi.debt")}
                value={formatMoney(k.debt)}
                tone="amber"
                hint={t("reports.hints.debt")}
              />
            </div>
          </div>

          {/* Trend */}
          <div className="grid gap-4 lg:grid-cols-2">
            <ChartCard
              title={t("reports.overview.revenueTrend")}
              subtitle={t("reports.kpi.revenue")}
            >
              {revTrend.length ? (
                <TrendChart
                  data={revTrend}
                  colorVar="var(--c1)"
                  formatValue={(n) => formatMoney(n)}
                  formatLabel={shortDay}
                />
              ) : (
                <ChartEmpty label={t("reports.empty")} />
              )}
            </ChartCard>
            <ChartCard
              title={t("reports.overview.ordersTrend")}
              subtitle={t("reports.kpi.orders")}
            >
              {ordTrend.length ? (
                <TrendChart
                  data={ordTrend}
                  colorVar="var(--c2)"
                  formatValue={(n) => String(n)}
                  formatLabel={shortDay}
                />
              ) : (
                <ChartEmpty label={t("reports.empty")} />
              )}
            </ChartCard>
          </div>

          {/* Buyurtmalar / mijozlar */}
          <div className="space-y-3">
            <SectionHeading>{t("reports.sections.business")}</SectionHeading>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <FinanceSummaryCard
                icon={ShoppingBag}
                label={t("reports.kpi.orders")}
                value={String(k.orders)}
                tone="blue"
                hint={t("reports.hints.orders")}
                footer={<GrowthPill value={k.ordersGrowth} />}
              />
              <FinanceSummaryCard
                icon={CheckCircle2}
                label={t("reports.orders.completed")}
                value={String(k.completed)}
                tone="green"
                hint={t("reports.hints.completed")}
                footer={<GrowthPill value={k.completedGrowth} />}
              />
              <FinanceSummaryCard
                icon={Coins}
                label={t("reports.kpi.avgCheck")}
                value={formatMoney(k.avgCheck)}
                tone="violet"
                hint={t("reports.hints.avgCheck")}
                footer={<GrowthPill value={k.avgCheckGrowth} />}
              />
              <FinanceSummaryCard
                icon={UserPlus}
                label={t("reports.kpi.newCustomers")}
                value={String(k.newCustomers)}
                tone="teal"
                hint={t("reports.hints.newCustomers")}
                footer={<GrowthPill value={k.newCustomersGrowth} />}
              />
            </div>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <MetricCard
                label={t("reports.overview.totalItems")}
                value={k.totalItems}
                icon={Boxes}
                tone="blue"
                hint={t("reports.hints.totalItems")}
              />
              <MetricCard
                label={t("reports.overview.expressShare")}
                value={`${k.expressShare}%`}
                icon={Zap}
                tone="amber"
                hint={t("reports.hints.expressShare")}
              />
              <MetricCard
                label={t("reports.customers.repeatRate")}
                value={
                  k.repeatRate != null
                    ? `${k.repeatRate}%`
                    : t("reports.hints.na")
                }
                icon={Repeat}
                tone="teal"
                hint={t("reports.hints.repeatRate")}
              />
            </div>
          </div>

          {/* Undirish / WIP */}
          <div className="space-y-3">
            <SectionHeading>{t("reports.overview.operations")}</SectionHeading>
            <div className="grid gap-4 sm:grid-cols-3">
              <MetricCard
                label={t("reports.overview.unpaid")}
                value={formatMoney(k.unpaid)}
                icon={HandCoins}
                tone="amber"
                hint={t("reports.hints.unpaid")}
              />
              <MetricCard
                label={t("reports.overview.collectionRate")}
                value={
                  k.collectionRate != null
                    ? `${k.collectionRate}%`
                    : t("reports.hints.na")
                }
                icon={Percent}
                tone="green"
                hint={t("reports.hints.collectionRate")}
              />
              <MetricCard
                label={t("reports.overview.wipOpen")}
                value={k.wipOpen}
                icon={Factory}
                tone="violet"
                hint={t("reports.hints.wipOpen")}
              />
            </div>
            <div className="grid gap-4 lg:grid-cols-2">
              <ChartCard
                title={t("reports.overview.wipByStatus")}
                hint={t("reports.hints.wipByStatus")}
              >
                {wipBars.length ? (
                  <HBarChart items={wipBars} maxRows={8} />
                ) : (
                  <ChartEmpty label={t("reports.empty")} />
                )}
              </ChartCard>
              <ChartCard
                title={t("reports.overview.topServices")}
                hint={t("reports.hints.revenueByService")}
              >
                {data.topServices.length ? (
                  <HBarChart
                    items={data.topServices.map((s) => ({
                      label: s.name,
                      value: Number(s.revenue),
                    }))}
                    formatValue={(n) => formatMoney(n)}
                    maxRows={data.topServices.length}
                  />
                ) : (
                  <ChartEmpty label={t("reports.empty")} />
                )}
              </ChartCard>
            </div>
          </div>

          {/* Top xodim */}
          <ChartCard title={t("reports.overview.topWorkers")}>
            {data.topWorkers.length ? (
              <RankedList
                items={data.topWorkers.map((w) => ({
                  label: w.name,
                  value: Number(w.earned),
                }))}
                formatValue={(n) => formatMoney(n)}
                maxRows={8}
              />
            ) : (
              <ChartEmpty label={t("reports.empty")} />
            )}
          </ChartCard>
        </div>
      )}
    </div>
  );
}
