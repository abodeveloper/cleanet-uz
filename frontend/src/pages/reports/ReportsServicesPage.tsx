import { useMemo, useState } from "react";
import {
  Layers,
  Wallet,
  Boxes,
  ShoppingBag,
  Percent,
  RotateCcw,
  Receipt,
  TrendingUp,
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
  ChartEmpty,
  TableEmpty,
} from "@/components/charts";
import { Card, CardContent } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useServicesReport } from "@/modules/reports";
import { formatMoney } from "@/lib/utils";
import { useTranslation } from "@/i18n";
import { useLabels } from "@/i18n/useLabels";
import { CsvExportButton } from "@/components/common/CsvExportButton";
import { ChannelScopeTabs } from "@/components/reports/ChannelScopeTabs";
import {
  channelScopeToFulfillmentMode,
  type ChannelScope,
} from "@/components/reports/channel-scope";

export function ReportsServicesPage() {
  const { t } = useTranslation();
  const { serviceUnits } = useLabels();
  const [range, setRange] = useState<DateRangeValue>({
    period: "last30",
    dateFrom: "",
    dateTo: ""});
  const [channelScope, setChannelScope] = useState<ChannelScope>("all");
  const fulfillmentMode = channelScopeToFulfillmentMode(channelScope);
  const { data, isLoading } = useServicesReport({
    ...range,
    fulfillmentMode});

  // Menejerga korxona puli yopiq: ro'yxat tushum emas, buyum soni bo'yicha.
  const money = !data?.moneyHidden;
  const rows = useMemo(
    () =>
      data?.moneyHidden
        ? [...data.rows].sort((a, b) => b.itemCount - a.itemCount)
        : (data?.rows ?? []),
    [data],
  );

  const serviceStats = useMemo(() => {
    if (!data) return null;
    const totalItems = data.rows.reduce((s, r) => s + r.itemCount, 0);
    const top = rows[0];
    const rewashRates = data.rows
      .map((r) => Number(r.rewashRate))
      .filter((n) => Number.isFinite(n));
    const avgRewash =
      rewashRates.length > 0
        ? rewashRates.reduce((a, b) => a + b, 0) / rewashRates.length
        : null;
    const avgTicket =
      totalItems > 0 ? Number(data.totalOrderAmount) / totalItems : 0;
    return { totalItems, top, avgRewash, avgTicket };
  }, [data, rows]);

  const revenueBars = rows.map((r) => ({
    label: r.name,
    value: money ? Number(r.revenue) : r.itemCount}));

  const shareSlices =
    data?.rows.map((r, i) => ({
      label: r.name,
      value: Number(r.revenue),
      colorVar: `var(--c${(i % 8) + 1})`})) ?? [];

  return (
    <div>
      <PageHeader
        title={t("reports.services.title")}
        description={money ? t("reports.services.description") : undefined}
        icon={Layers}
        action={<DateRangeFilter value={range} onChange={setRange} variant="solid" />}
        inline={
          <CsvExportButton
              filename={`xizmatlar-${String(data?.from ?? "").slice(0, 10) || "davr"}`}
              title="Xizmatlar hisoboti"
              from={data?.from}
              to={data?.to}
              headers={[
                "Xizmat",
                "Buyumlar",
                "Hajm",
                "Birlik",
                ...(money ? ["O'rtacha narx", "Buyurtma", "To'lov", "Ulush %"] : []),
                "Qayta yuvish %",
              ]}
              rows={
                rows.map((row) => ({
                  Xizmat: row.name,
                  Buyumlar: row.itemCount,
                  Hajm: row.volume,
                  Birlik: serviceUnits[row.unitType] ?? row.unitType,
                  ...(money
                    ? {
                        "O'rtacha narx": row.avgPrice,
                        Buyurtma: row.orderAmount,
                        "To'lov": row.revenue,
                        "Ulush %": row.share}
                    : {}),
                  "Qayta yuvish %": row.rewashRate}))
              }
            />
        }
      />
<ChannelScopeTabs
        value={channelScope}
        onChange={setChannelScope}
        className="mb-4"
      />

      {isLoading || !data || !serviceStats ? (
        <LoadingState kind="data" />
      ) : (
        <div className="space-y-6">
          <div className="space-y-3">
            <SectionHeading>{t("reports.sections.servicesKpi")}</SectionHeading>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {money ? (
              <>
              <MetricCard
                label={t("reports.services.totalRevenue")}
                value={formatMoney(data.totalRevenue)}
                icon={Wallet}
                tone="green"
                hint={t("reports.hints.servicesRevenue")}
              />
              <MetricCard
                label={t("reports.services.totalOrderAmount")}
                value={formatMoney(data.totalOrderAmount)}
                icon={Receipt}
                tone="teal"
                hint={t("reports.hints.orderAmount")}
              />
              </>
              ) : null}
              <MetricCard
                label={t("reports.services.serviceCount")}
                value={data.serviceCount}
                icon={Boxes}
                tone="blue"
                hint={t("reports.hints.serviceCount")}
              />
              <MetricCard
                label={t("reports.services.totalItems")}
                value={serviceStats.totalItems}
                icon={ShoppingBag}
                tone="blue"
                hint={t("reports.hints.servicesItems")}
              />
              {money ? (
              <>
              <MetricCard
                label={t("reports.services.avgTicket")}
                value={formatMoney(serviceStats.avgTicket)}
                icon={TrendingUp}
                tone="violet"
                hint={t("reports.hints.servicesAvgTicket")}
              />
              <MetricCard
                label={t("reports.services.topShare")}
                value={
                  serviceStats.top
                    ? `${Number(serviceStats.top.share).toFixed(0)}%`
                    : t("reports.hints.na")
                }
                icon={Percent}
                tone="amber"
                sub={serviceStats.top?.name}
                hint={t("reports.hints.servicesTopShare")}
              />
              </>
              ) : null}
              <MetricCard
                label={t("reports.workforce.rewash")}
                value={
                  serviceStats.avgRewash != null
                    ? `${Number(serviceStats.avgRewash.toFixed(1))}%`
                    : t("reports.hints.na")
                }
                icon={RotateCcw}
                tone="violet"
                hint={t("reports.hints.rewashRate")}
              />
              <MetricCard
                label={t("reports.services.topService")}
                value={serviceStats.top?.name ?? "—"}
                icon={Layers}
                tone="green"
                sub={
                  serviceStats.top
                    ? money
                      ? formatMoney(serviceStats.top.revenue)
                      : t("reports.services.itemsCount", { count: serviceStats.top.itemCount })
                    : undefined
                }
                hint={money ? t("reports.hints.servicesTop") : undefined}
              />
            </div>
          </div>

          <div className={money ? "grid gap-4 lg:grid-cols-2" : "grid gap-4"}>
            <ChartCard
              title={t(money ? "reports.services.revenueByService" : "reports.services.itemsByService")}
              hint={money ? t("reports.hints.revenueByService") : undefined}
            >
              {revenueBars.length ? (
                <HBarChart
                  items={revenueBars}
                  formatValue={(n) => (money ? formatMoney(n) : String(n))}
                  maxRows={revenueBars.length}
                />
              ) : (
                <ChartEmpty label={t("reports.empty")} />
              )}
            </ChartCard>
            {money ? (
            <ChartCard
              title={t("reports.services.revenueShare")}
              hint={t("reports.hints.revenueByService")}
            >
              {shareSlices.some((s) => s.value > 0) ? (
                <DonutChart
                  slices={shareSlices}
                  centerValue={formatMoney(data.totalRevenue)}
                  centerLabel={t("reports.services.paid")}
                  formatValue={(n) => formatMoney(n)}
                />
              ) : (
                <ChartEmpty label={t("reports.empty")} />
              )}
            </ChartCard>
            ) : null}
          </div>

          <div className="space-y-3">
            <SectionHeading>{t("reports.services.breakdown")}</SectionHeading>
            <Card>
              <CardContent className="p-0">
                {data.rows.length === 0 ? (
                  <TableEmpty label={t("reports.empty")} icon={Layers} />
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>{t("reports.services.service")}</TableHead>
                        <TableHead className="text-right">
                          {t("reports.services.items")}
                        </TableHead>
                        <TableHead className="text-right">
                          {t("reports.services.volume")}
                        </TableHead>
                        {money ? (
                        <>
                        <TableHead className="text-right">
                          {t("reports.services.avgPrice")}
                        </TableHead>
                        <TableHead className="text-right">
                          {t("reports.services.orderAmount")}
                        </TableHead>
                        <TableHead className="text-right">
                          {t("reports.services.paid")}
                        </TableHead>
                        <TableHead className="text-right">
                          {t("reports.services.share")}
                        </TableHead>
                        </>
                        ) : null}
                        <TableHead className="text-right">
                          {t("reports.workforce.rewash")}
                        </TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {rows.map((r) => (
                        <TableRow key={r.serviceId}>
                          <TableCell className="font-medium">
                            {r.name}
                          </TableCell>
                          <TableCell className="text-right tabular-nums">
                            {r.itemCount}
                          </TableCell>
                          <TableCell className="text-right tabular-nums">
                            {Number(r.volume).toLocaleString()}{" "}
                            <span className="text-xs text-muted-foreground">
                              {serviceUnits[r.unitType] ?? ""}
                            </span>
                          </TableCell>
                          {money ? (
                          <>
                          <TableCell className="text-right tabular-nums">
                            {formatMoney(r.avgPrice)}
                          </TableCell>
                          <TableCell className="text-right tabular-nums text-muted-foreground">
                            {formatMoney(r.orderAmount)}
                          </TableCell>
                          <TableCell className="text-right font-semibold tabular-nums">
                            {formatMoney(r.revenue)}
                          </TableCell>
                          <TableCell className="text-right tabular-nums text-muted-foreground">
                            {r.share}%
                          </TableCell>
                          </>
                          ) : null}
                          <TableCell className="text-right tabular-nums text-muted-foreground">
                            {r.rewashRate}%
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </CardContent>
            </Card>
          </div>
        </div>
      )}
    </div>
  );
}
