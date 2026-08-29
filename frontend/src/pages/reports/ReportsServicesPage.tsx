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

  const serviceStats = useMemo(() => {
    if (!data) return null;
    const totalItems = data.rows.reduce((s, r) => s + r.itemCount, 0);
    const top = data.rows[0];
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
  }, [data]);

  const revenueBars =
    data?.rows.map((r) => ({
      label: r.name,
      value: Number(r.revenue)})) ?? [];

  const shareSlices =
    data?.rows.map((r, i) => ({
      label: r.name,
      value: Number(r.revenue),
      colorVar: `var(--c${(i % 8) + 1})`})) ?? [];

  return (
    <div>
      <PageHeader
        title={t("reports.services.title")}
        description={t("reports.services.description")}
        icon={Layers}
        action={
          <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:flex-wrap sm:items-center">
            <DateRangeFilter
              value={range}
              onChange={setRange}
              variant="solid"
            />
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
                "O'rtacha narx",
                "Buyurtma",
                "To'lov",
                "Ulush %",
                "Qayta yuvish %",
              ]}
              rows={
                data?.rows.map((row) => ({
                  Xizmat: row.name,
                  Buyumlar: row.itemCount,
                  Hajm: row.volume,
                  Birlik: serviceUnits[row.unitType] ?? row.unitType,
                  "O'rtacha narx": row.avgPrice,
                  Buyurtma: row.orderAmount,
                  "To'lov": row.revenue,
                  "Ulush %": row.share,
                  "Qayta yuvish %": row.rewashRate})) ?? []
              }
            />
          </div>
        }
      />
<ChannelScopeTabs
        value={channelScope}
        onChange={setChannelScope}
        className="mb-4"
      />

      {isLoading || !data || !serviceStats ? (
        <LoadingState />
      ) : (
        <div className="space-y-6">
          <div className="space-y-3">
            <SectionHeading>{t("reports.sections.servicesKpi")}</SectionHeading>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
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
                    ? formatMoney(serviceStats.top.revenue)
                    : undefined
                }
                hint={t("reports.hints.servicesTop")}
              />
            </div>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <ChartCard
              title={t("reports.services.revenueByService")}
              hint={t("reports.hints.revenueByService")}
            >
              {revenueBars.length ? (
                <HBarChart
                  items={revenueBars}
                  formatValue={(n) => formatMoney(n)}
                  maxRows={revenueBars.length}
                />
              ) : (
                <ChartEmpty label={t("reports.empty")} />
              )}
            </ChartCard>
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
                        <TableHead className="text-right">
                          {t("reports.workforce.rewash")}
                        </TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {data.rows.map((r) => (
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
