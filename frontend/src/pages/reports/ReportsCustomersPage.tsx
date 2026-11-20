import { useState } from "react";
import { Link } from "react-router-dom";
import { Users, UserPlus, Repeat, Smile, PhoneCall,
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
import { SERIES } from '@/components/charts/palette';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useCustomersReport } from "@/modules/reports";
import { formatMoney } from "@/lib/utils";
import { useTranslation } from "@/i18n";
import { CsvExportButton } from "@/components/common/CsvExportButton";
import { CUSTOMER_SEGMENTS } from "@/modules/customers/constants";
import { ChannelScopeTabs } from "@/components/reports/ChannelScopeTabs";
import { LeadFunnelSection } from "@/components/reports/LeadFunnelSection";
import {
  channelScopeToFulfillmentMode,
  type ChannelScope,
} from "@/components/reports/channel-scope";

function bucketLabel(
  t: (key: string) => string,
  bucket: "current" | "d7" | "d30" | "d30plus",
) {
  if (bucket === "current") return t("reports.customers.agingCurrent");
  if (bucket === "d7") return t("reports.customers.aging7");
  if (bucket === "d30") return t("reports.customers.aging30");
  return t("reports.customers.aging30plus");
}

export function ReportsCustomersPage() {
  const { t } = useTranslation();
  const [range, setRange] = useState<DateRangeValue>({
    period: "last30",
    dateFrom: "",
    dateTo: ""});
  const [channelScope, setChannelScope] = useState<ChannelScope>("all");
  const fulfillmentMode = channelScopeToFulfillmentMode(channelScope);
  const isAll = channelScope === "all";
  const { data, isLoading } = useCustomersReport({
    ...range,
    fulfillmentMode});

  const segmentCountByKey = new Map(
    data?.segments.map((s) => [s.segment, s.count]) ?? [],
  );
  const segmentSlices = CUSTOMER_SEGMENTS.map((segment, i) => ({
    label: t(`customerSegment.${segment}`),
    value: segmentCountByKey.get(segment) ?? 0,
    colorVar: SERIES[i % SERIES.length]}));

  // Manbasi so'ralmagan mijozlar (eski standart) — grafik ostida aytiladi.
  const unreliableSources = (data?.sources ?? []).reduce(
    (n, s) => n + Math.max(0, s.count - (s.reliable ?? s.count)),
    0,
  );
  const sourceBars =
    data?.sources
      .map((s) => ({ label: t(`customerSource.${s.source}`), value: s.count }))
      .sort((a, b) => b.value - a.value) ?? [];

  const newVsReturning = data
    ? [
        {
          label: t("reports.customers.newOrders"),
          value: data.newOrders,
          colorVar: "var(--c2)"},
        {
          label: t("reports.customers.returningOrders"),
          value: data.returningOrders,
          colorVar: "var(--c1)"},
      ]
    : [];

  const qualitySlices = data
    ? [
        {
          label: t("reports.customers.satisfied"),
          value: data.quality.satisfied,
          colorVar: "var(--c4)"},
        {
          label: t("reports.customers.neutral"),
          value: data.quality.neutral,
          colorVar: "var(--c3)"},
        {
          label: t("reports.customers.dissatisfied"),
          value: data.quality.dissatisfied,
          colorVar: "var(--c6)"},
      ]
    : [];

  const agingBars = data
    ? [
        {
          label: t("reports.customers.agingCurrent"),
          value: Number(data.debtAging.current),
          colorVar: "var(--c4)"},
        {
          label: t("reports.customers.aging7"),
          value: Number(data.debtAging.d7),
          colorVar: "var(--c3)"},
        {
          label: t("reports.customers.aging30"),
          value: Number(data.debtAging.d30),
          colorVar: "var(--c8)"},
        {
          label: t("reports.customers.aging30plus"),
          value: Number(data.debtAging.d30plus),
          colorVar: "var(--c6)"},
      ]
    : [];

  return (
    <div>
      <PageHeader
        title={t("reports.customers.title")}
        description={t("reports.customers.description")}
        icon={Users}
        action={
          <div className="contents sm:flex sm:flex-wrap sm:items-center sm:gap-2">
            <DateRangeFilter
              value={range}
              onChange={setRange}
              variant="solid"
            />
            <CsvExportButton
              filename={`mijozlar-${String(data?.from ?? "").slice(0, 10) || "davr"}`}
              title="Top mijozlar"
              from={data?.from}
              to={data?.to}
              headers={["Mijoz", "Buyurtmalar", "Daromad"]}
              rows={
                data?.topCustomers.map((row) => ({
                  Mijoz: row.name,
                  Buyurtmalar: row.orders,
                  Daromad: row.revenue})) ?? []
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

      {isLoading || !data ? (
        <LoadingState kind="data" />
      ) : (
        <div className="space-y-6">
          {/* Akvizitsiya — CRM faqat Umumiy */}
          <div className="space-y-3">
            <SectionHeading>
              {t("reports.customers.acquisition")}
            </SectionHeading>
            {isAll ? (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <MetricCard
                  label={t("reports.customers.newCustomers")}
                  value={data.newCustomers}
                  icon={UserPlus}
                  tone="green"
                  hint={t("reports.hints.newCustomers")}
                />
                <MetricCard
                  label={t("reports.customers.totalCustomers")}
                  value={data.totalCustomers}
                  icon={Users}
                  tone="blue"
                  hint={t("reports.hints.totalCustomers")}
                />
                <MetricCard
                  label={t("reports.customers.repeatRate")}
                  value={
                    data.repeatRate != null
                      ? `${data.repeatRate}%`
                      : t("reports.hints.na")
                  }
                  icon={Repeat}
                  tone="teal"
                  sub={t("reports.customers.returningSub", {
                    count: data.returningOrders})}
                  hint={t("reports.hints.repeatRate")}
                />
                <MetricCard
                  label={t("reports.customers.conversion")}
                  value={
                    data.salesConversion.rate != null
                      ? `${data.salesConversion.rate}%`
                      : t("reports.hints.na")
                  }
                  icon={PhoneCall}
                  tone="violet"
                  sub={t("reports.customers.conversionSub", {
                    converted: data.salesConversion.converted,
                    total: data.salesConversion.total})}
                  hint={t("reports.hints.conversion")}
                />
              </div>
            ) : (
              <div className="grid gap-4 sm:grid-cols-2">
                <MetricCard
                  label={t("reports.customers.repeatRate")}
                  value={
                    data.repeatRate != null
                      ? `${data.repeatRate}%`
                      : t("reports.hints.na")
                  }
                  icon={Repeat}
                  tone="teal"
                  sub={t("reports.customers.returningSub", {
                    count: data.returningOrders})}
                  hint={t("reports.hints.repeatRate")}
                />
                <MetricCard
                  label={t("reports.customers.newOrders")}
                  value={data.newOrders}
                  icon={UserPlus}
                  tone="green"
                />
              </div>
            )}
            {isAll ? (
              <div className="grid gap-4 lg:grid-cols-3">
                <ChartCard title={t("reports.customers.bySegment")}>
                  {data ? (
                    <DonutChart
                      slices={segmentSlices}
                      legendBelow
                      legendIncludeZero
                    />
                  ) : (
                    <ChartEmpty label={t("reports.empty")} />
                  )}
                </ChartCard>
                <ChartCard title={t("reports.customers.bySource")}>
                  {sourceBars.length ? (
                    <>
                      <HBarChart items={sourceBars} maxRows={6} />
                      {unreliableSources > 0 ? (
                        <p className="mt-2 text-xs text-muted-foreground">
                          {t("reports.customers.sourceUnreliable", {
                            count: unreliableSources,
                          })}
                        </p>
                      ) : null}
                    </>
                  ) : (
                    <ChartEmpty label={t("reports.empty")} />
                  )}
                </ChartCard>
                <ChartCard title={t("reports.customers.newVsReturning")}>
                  {data ? (
                    <DonutChart
                      slices={newVsReturning}
                      centerValue={
                        data.repeatRate != null ? `${data.repeatRate}%` : "—"
                      }
                      centerLabel={t("reports.customers.repeat")}
                      legendBelow
                      legendIncludeZero
                    />
                  ) : (
                    <ChartEmpty label={t("reports.empty")} />
                  )}
                </ChartCard>
              </div>
            ) : (
              <ChartCard title={t("reports.customers.newVsReturning")}>
                {data ? (
                  <DonutChart
                    slices={newVsReturning}
                    centerValue={
                      data.repeatRate != null ? `${data.repeatRate}%` : "—"
                    }
                    centerLabel={t("reports.customers.repeat")}
                    legendBelow
                    legendIncludeZero
                  />
                ) : (
                  <ChartEmpty label={t("reports.empty")} />
                )}
              </ChartCard>
            )}
          </div>

          {/* Murojaatlar voronkasi — qiziqqan odamdan buyurtmagacha (faqat Umumiy). */}
          {isAll ? <LeadFunnelSection range={range} /> : null}

          {isAll ? (
            <>
              {/* Sifat */}
              <div className="space-y-3">
                <SectionHeading>
                  {t("reports.customers.qualityTitle")}
                </SectionHeading>
                <div className="grid gap-4 lg:grid-cols-3">
                  <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-1">
                    <MetricCard
                      label={t("reports.customers.satisfactionRate")}
                      value={
                        data.quality.satisfactionRate != null
                          ? `${data.quality.satisfactionRate}%`
                          : t("reports.hints.na")
                      }
                      icon={Smile}
                      tone="green"
                      sub={t("reports.customers.qualityCalls", {
                        count: data.quality.total})}
                      hint={t("reports.hints.satisfactionRate")}
                    />
                    <MetricCard
                      label={t("reports.customers.complaintRate")}
                      value={
                        data.quality.complaintRate != null
                          ? `${data.quality.complaintRate}%`
                          : t("reports.hints.na")
                      }
                      icon={PhoneCall}
                      tone="red"
                      sub={t("reports.customers.complaints", {
                        count: data.quality.complaints})}
                      hint={t("reports.hints.complaintRate")}
                    />
                  </div>
                  <ChartCard
                    title={t("reports.customers.satisfaction")}
                    className="lg:col-span-2"
                  >
                    {qualitySlices.some((s) => s.value > 0) ? (
                      <DonutChart
                        slices={qualitySlices}
                        centerValue={String(data.quality.total)}
                        centerLabel={t("reports.customers.calls")}
                      />
                    ) : (
                      <ChartEmpty
                        label={t("reports.customers.noQualityCalls")}
                      />
                    )}
                  </ChartCard>
                </div>
              </div>

              {/* Qarz aging + top qarzdorlar */}
              <div className="grid gap-4 lg:grid-cols-2">
                <ChartCard
                  title={t("reports.customers.debtAging")}
                  hint={t("reports.hints.debtAging")}
                >
                  {agingBars.some((b) => b.value > 0) ? (
                    <HBarChart
                      items={agingBars}
                      formatValue={(n) => formatMoney(n)}
                    />
                  ) : (
                    <ChartEmpty label={t("reports.customers.noDebt")} />
                  )}
                </ChartCard>
                <ChartCard
                  title={t("reports.customers.topDebtors")}
                  hint={t("reports.hints.topDebtors")}
                >
                  {data.topDebtors.length ? (
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>
                            {t("reports.customers.customer")}
                          </TableHead>
                          <TableHead>
                            {t("reports.customers.dueBucket")}
                          </TableHead>
                          <TableHead className="text-right">
                            {t("reports.customers.balance")}
                          </TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {data.topDebtors.map((c) => (
                          <TableRow key={c.customerId}>
                            <TableCell>
                              <Link
                                to={`/customers/${c.customerId}`}
                                className="font-medium text-primary hover:underline"
                              >
                                {c.name}
                              </Link>
                              {c.phone ? (
                                <div className="text-xs text-muted-foreground tabular-nums">
                                  {c.phone}
                                </div>
                              ) : null}
                            </TableCell>
                            <TableCell className="text-sm text-muted-foreground">
                              {bucketLabel(t, c.bucket)}
                            </TableCell>
                            <TableCell className="text-right font-semibold tabular-nums text-amber-700 dark:text-amber-400">
                              {formatMoney(c.balance)}
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  ) : (
                    <TableEmpty
                      label={t("reports.customers.noDebt")}
                      icon={Users}
                      className="px-0 py-0"
                    />
                  )}
                </ChartCard>
              </div>
            </>
          ) : null}

          <ChartCard title={t("reports.customers.topCustomers")}>
            {data.topCustomers.length ? (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t("reports.customers.customer")}</TableHead>
                    <TableHead className="text-right">
                      {t("reports.kpi.orders")}
                    </TableHead>
                    <TableHead className="text-right">
                      {t("reports.kpi.revenue")}
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.topCustomers.map((c) => (
                    <TableRow key={c.customerId}>
                      <TableCell>
                        <Link
                          to={`/customers/${c.customerId}`}
                          className="font-medium text-primary hover:underline"
                        >
                          {c.name}
                        </Link>
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {c.orders}
                      </TableCell>
                      <TableCell className="text-right font-semibold tabular-nums">
                        {formatMoney(c.revenue)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            ) : (
              <TableEmpty
                label={t("reports.empty")}
                icon={Users}
                className="px-0 py-0"
              />
            )}
          </ChartCard>
        </div>
      )}
    </div>
  );
}
