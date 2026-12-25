import { useManagerAccess } from '@/lib/use-manager-access';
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
  MapPin,
  PackageCheck,
  Banknote,
} from "lucide-react";
import {
  PageHeader,
  LoadingState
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
import { Boxes, Zap, Repeat,
} from "lucide-react";
import { useOverviewReport } from "@/modules/reports";
import { cn, formatMoney } from "@/lib/utils";
import { useTranslation } from "@/i18n";
import { useLabels } from "@/i18n/useLabels";
import { CsvExportButton } from "@/components/common/CsvExportButton";
import { Card, CardContent } from "@/components/ui/card";

const FULFILLMENT_SPLIT = [
  {
    key: "workshop" as const,
    icon: Factory,
    accent: "border-l-emerald-500",
    iconClass:
      "bg-emerald-100 text-emerald-600 dark:bg-emerald-400/12 dark:text-emerald-400"},
  {
    key: "on_site" as const,
    icon: MapPin,
    accent: "border-l-indigo-500",
    iconClass:
      "bg-indigo-100 text-indigo-600 dark:bg-indigo-400/12 dark:text-indigo-400"},
] as const;

export function ReportsOverviewPage() {
  const { t } = useTranslation();
  const { staffPay } = useManagerAccess();
  const { orderStatus } = useLabels();
  const [range, setRange] = useState<DateRangeValue>({
    period: "last30",
    dateFrom: "",
    dateTo: ""});
  const { data, isLoading } = useOverviewReport(range);

  const k = data?.kpi;
  // Menejerga tushum, foyda va qarz yopiq: «0 so'm» emas, qism umuman chiqmaydi.
  const money = !data?.moneyHidden;
  const revTrend =
    data?.trend.map((p) => ({ label: p.day, value: Number(p.revenue) })) ?? [];
  const ordTrend =
    data?.trend.map((p) => ({ label: p.day, value: p.orders })) ?? [];
  const shortDay = (s: string) => s.slice(5);
  const wipBars =
    data?.wipByStatus
      .map((s) => ({
        label: orderStatus[s.status] ?? s.status,
        value: s.count}))
      .sort((a, b) => b.value - a.value) ?? [];

  return (
    <div>
      <PageHeader
        title={t("reports.overview.title")}
        description={t(money ? "reports.overview.description" : "reports.overview.descriptionNoMoney")}
        icon={LineChart}
        action={<DateRangeFilter value={range} onChange={setRange} variant="solid" />}
        inline={
          <CsvExportButton
              filename={`kunlik-hisobot-${String(data?.from ?? "").slice(0, 10) || "davr"}`}
              title="Kunlik hisobot"
              from={data?.from}
              to={data?.to}
              headers={money ? ["Sana", "Daromad", "Buyurtmalar"] : ["Sana", "Buyurtmalar"]}
              rows={
                data?.trend.map((row) => ({
                  Sana: row.day,
                  ...(money ? { Daromad: row.revenue } : {}),
                  Buyurtmalar: row.orders})) ?? []
              }
            />
        }
      />
{isLoading || !k ? (
        <LoadingState kind="data" />
      ) : (
        <div className="space-y-6">
          {data.byFulfillmentMode ? (
            <div className="space-y-3">
              <SectionHeading>
                {t("reports.fulfillmentFilter.splitTitle")}
              </SectionHeading>
              {money ? (
              <p className="text-xs text-muted-foreground">
                {t("reports.fulfillmentFilter.splitNote")}
              </p>
              ) : null}
              <div className="grid gap-3 sm:grid-cols-2">
                {FULFILLMENT_SPLIT.map(
                  ({ key, icon: Icon, accent, iconClass }) => {
                    const row = data.byFulfillmentMode![key];
                    const created = Number(row.created) || 0;
                    const completed = Number(row.completed) || 0;
                    const rate =
                      created > 0
                        ? Math.min(100, Math.round((completed / created) * 100))
                        : 0;
                    const metrics = [
                      {
                        label: t("reports.fulfillmentFilter.created"),
                        value: String(row.created),
                        icon: ShoppingBag},
                      {
                        label: t("reports.fulfillmentFilter.completed"),
                        value: String(row.completed),
                        icon: PackageCheck},
                      ...(money
                        ? [
                            {
                              label: t("reports.fulfillmentFilter.revenue"),
                              value: formatMoney(row.completedRevenue),
                              icon: Banknote,
                              wide: true as const},
                          ]
                        : []),
                      ...(money && row.paidRevenue != null
                        ? [
                            {
                              label: t("reports.fulfillmentFilter.paidRevenue"),
                              value: formatMoney(row.paidRevenue),
                              icon: Wallet,
                              wide: true as const},
                          ]
                        : []),
                    ] as const;

                    return (
                      <Card
                        key={key}
                        className={cn("overflow-hidden border-l-[3px]", accent)}
                      >
                        <CardContent className="space-y-3 p-3.5 sm:p-4">
                          <div className="flex items-center gap-2.5">
                            <div
                              className={cn(
                                "flex size-9 shrink-0 items-center justify-center rounded-md",
                                iconClass,
                              )}
                            >
                              <Icon className="size-4" aria-hidden />
                            </div>
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-sm font-semibold leading-5">
                                {t(`fulfillmentMode.${key}`)}
                              </p>
                              <p className="text-xs text-muted-foreground">
                                {t("reports.fulfillmentFilter.completionRate", {
                                  rate})}
                              </p>
                            </div>
                          </div>

                          <div
                            className="h-1.5 overflow-hidden rounded-full bg-muted/70"
                            role="progressbar"
                            aria-valuenow={rate}
                            aria-valuemin={0}
                            aria-valuemax={100}
                          >
                            <div
                              className={cn(
                                "h-full rounded-full transition-[width]",
                                key === "on_site"
                                  ? "bg-indigo-500"
                                  : "bg-emerald-500",
                              )}
                              style={{ width: `${rate}%` }}
                            />
                          </div>

                          <div className="grid grid-cols-2 gap-2">
                            {metrics.map((m) => (
                              <div
                                key={m.label}
                                className={cn(
                                  "rounded-lg bg-muted/40 px-2.5 py-2",
                                  "wide" in m &&
                                    m.wide &&
                                    "col-span-2 sm:col-span-1",
                                )}
                              >
                                <div className="flex items-center gap-1 text-muted-foreground">
                                  <m.icon
                                    className="size-3 shrink-0"
                                    aria-hidden
                                  />
                                  <p className="truncate text-[11px] font-medium leading-4">
                                    {m.label}
                                  </p>
                                </div>
                                <p className="mt-1 truncate text-sm font-semibold tabular-nums leading-5">
                                  {m.value}
                                </p>
                              </div>
                            ))}
                          </div>
                        </CardContent>
                      </Card>
                    );
                  },
                )}
              </div>
            </div>
          ) : null}

          {/* Moliya */}
          {money ? (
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
          ) : null}

          {/* Trend */}
          <div className={cn("grid gap-4", money && "lg:grid-cols-2")}>
            {money ? (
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
            ) : null}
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
              {money ? (
              <FinanceSummaryCard
                icon={Coins}
                label={t("reports.kpi.avgCheck")}
                value={formatMoney(k.avgCheck)}
                tone="violet"
                hint={t("reports.hints.avgCheck")}
                footer={<GrowthPill value={k.avgCheckGrowth} />}
              />
              ) : null}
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
            <div className={cn("grid gap-4", money && "sm:grid-cols-3")}>
              {money ? (
              <>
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
              </>
              ) : null}
              <MetricCard
                label={t("reports.overview.wipOpen")}
                value={k.wipOpen}
                icon={Factory}
                tone="violet"
                hint={t("reports.hints.wipOpen")}
              />
            </div>
            <div className={cn("grid gap-4", money && "lg:grid-cols-2")}>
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
              {money ? (
              <ChartCard
                title={t("reports.overview.topServices")}
                hint={t("reports.hints.revenueByService")}
              >
                {data.topServices.length ? (
                  <HBarChart
                    items={data.topServices.map((s) => ({
                      label: s.name,
                      value: Number(s.revenue)}))}
                    formatValue={(n) => formatMoney(n)}
                    maxRows={data.topServices.length}
                  />
                ) : (
                  <ChartEmpty label={t("reports.empty")} />
                )}
              </ChartCard>
              ) : null}
            </div>
          </div>

          {/* Top xodim */}
          {staffPay ? (
          <ChartCard title={t("reports.overview.topWorkers")}>
            {data.topWorkers.length ? (
              <RankedList
                items={data.topWorkers.map((w) => ({
                  label: w.name,
                  value: Number(w.earned)}))}
                formatValue={(n) => formatMoney(n)}
                maxRows={8}
              />
            ) : (
              <ChartEmpty label={t("reports.empty")} />
            )}
          </ChartCard>
          ) : null}
        </div>
      )}
    </div>
  );
}
