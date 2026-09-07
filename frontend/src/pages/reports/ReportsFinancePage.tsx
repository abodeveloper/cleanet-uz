import { useState } from "react";
import { Link } from "react-router-dom";
import {
  PieChart,
  TrendingUp,
  TrendingDown,
  Wallet,
  Percent,
  Coins,
  XCircle,
  Tag,
  PackageCheck,
  PackageX,
  HandCoins,
  Building2,
  Factory,
  MapPin,
  Banknote,
  Smartphone,
  CreditCard,
  Landmark,
  type LucideIcon,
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
  ChartCard,
  HBarChart,
  DonutChart,
  ChartEmpty,
} from "@/components/charts";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  usePnlReport,
  useCashFlowReport,
  useLossesReport,
  type CashFlowAccount,
} from "@/modules/reports";
import { cn, formatMoney, formatNumber } from "@/lib/utils";
import { useTranslation } from "@/i18n";
import { useLabels } from "@/i18n/useLabels";
import { CsvExportButton } from "@/components/common/CsvExportButton";

const CASH_FLOW_ACCOUNTS: Record<
  CashFlowAccount,
  { icon: LucideIcon; tone: string }
> = {
  cash: {
    icon: Banknote,
    tone: "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400"},
  click: {
    icon: Smartphone,
    tone: "bg-sky-100 text-sky-700 dark:bg-sky-950/40 dark:text-sky-400"},
  terminal: {
    icon: CreditCard,
    tone: "bg-violet-100 text-violet-700 dark:bg-violet-950/40 dark:text-violet-400"},
  bank: {
    icon: Landmark,
    tone: "bg-primary/10 text-primary"}};

export function ReportsFinancePage() {
  const { t } = useTranslation();
  const { expenseCategories, paymentMethods, roles } = useLabels();
  const [range, setRange] = useState<DateRangeValue>({
    period: "thisMonth",
    dateFrom: "",
    dateTo: ""});
  const { data, isLoading } = usePnlReport(range);
  const { data: cashFlow } = useCashFlowReport(range);
  const { data: losses } = useLossesReport(range);

  const catLabel = (v: string) =>
    expenseCategories.find((c) => c.value === v)?.label ?? v;
  const methodLabel = (v: string) =>
    paymentMethods.find((m) => m.value === v)?.label ?? v;

  const expenseSlices =
    data?.expensesByCategory
      .map((e) => ({
        label: catLabel(e.category),
        value: Number(e.total)}))
      .filter((s) => s.value > 0)
      .sort((a, b) => b.value - a.value)
      .map((s, i) => ({
        ...s,
        colorVar: `var(--c${(i % 8) + 1})`})) ?? [];

  const methodSlices = data
    ? (["cash", "click", "terminal"] as const).map((m, i) => ({
        label: methodLabel(m),
        value: Number(data.incomeByMethod[m]),
        colorVar: `var(--c${i + 1})`}))
    : [];

  const profitPositive = Number(data?.profit ?? 0) >= 0;
  const structure = data?.structure;
  const remainingPositive = structure
    ? Number(structure.remaining) >= 0
    : false;

  const structureSlices = structure
    ? [
        {
          key: "driver",
          label: roles.driver ?? t("reports.finance.roleDriver"),
          value: Number(structure.byRole.driver.amount),
          colorVar: "var(--c1)"},
        {
          key: "washer",
          label: roles.washer ?? t("reports.finance.roleWasher"),
          value: Number(structure.byRole.washer.amount),
          colorVar: "var(--c3)"},
        {
          key: "packager",
          label: roles.packager ?? t("reports.finance.rolePackager"),
          value: Number(structure.byRole.packager.amount),
          colorVar: "var(--c4)"},
        {
          key: "operator",
          label: roles.operator ?? t("reports.finance.roleOperator"),
          value: Number(structure.byRole.operator.amount),
          colorVar: "var(--c5)"},
        {
          key: "on_site_washer",
          label: roles.on_site_washer ?? t("reports.finance.roleOnSiteWasher"),
          value: Number(structure.byRole.on_site_washer?.amount ?? 0),
          colorVar: "var(--c7)"},
        {
          key: "operating",
          label: t("reports.finance.structureOperating"),
          value: Number(structure.operating),
          colorVar: "var(--c6)"},
        {
          key: "remaining",
          label: t("reports.finance.structureRemaining"),
          value: Math.max(0, Number(structure.remaining)),
          colorVar: "var(--c2)"},
      ]
    : [];

  const operatingExpenseSlices =
    data?.expensesByCategory
      .filter((e) => e.category !== "salary")
      .map((e) => ({
        label: catLabel(e.category),
        value: Number(e.total)}))
      .filter((s) => s.value > 0)
      .sort((a, b) => b.value - a.value)
      .map((s, i) => ({
        ...s,
        colorVar: `var(--c${(i % 8) + 1})`})) ?? [];

  const serviceBars =
    data?.revenueByService.map((s) => ({
      label: s.name,
      value: Number(s.revenue)})) ?? [];

  const typeBars = (() => {
    const totals = new Map<string, number>();
    for (const tp of data?.incomeByType ?? []) {
      const key = tp.type === "debt" ? "debt_repayment" : tp.type;
      totals.set(key, (totals.get(key) ?? 0) + Number(tp.total));
    }
    // Barcha turlar — 0 bo‘lsa ham legendda
    return (["order", "advance", "debt_repayment"] as const).map((id, i) => {
      const typeKey = `reports.finance.type.${id}` as const;
      const label = t(typeKey);
      return {
        label: label === typeKey ? id : label,
        value: totals.get(id) ?? 0,
        colorVar: `var(--c${i + 1})`};
    });
  })();

  return (
    <div>
      <PageHeader
        title={t("reports.finance.title")}
        description={t("reports.finance.description")}
        icon={PieChart}
        action={
          <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:flex-wrap sm:items-center">
            <DateRangeFilter
              value={range}
              onChange={setRange}
              variant="solid"
            />
            <CsvExportButton
              filename={`xarajatlar-${String(data?.from ?? "").slice(0, 10) || "davr"}`}
              title="Xarajatlar (kategoriya bo'yicha)"
              from={data?.from}
              to={data?.to}
              headers={["Kategoriya", "Summa", "Daromad %"]}
              rows={
                data?.expensesByCategory.map((row) => ({
                  Kategoriya: catLabel(row.category),
                  Summa: row.total,
                  "Daromad %": row.percentOfRevenue ?? ""})) ?? []
              }
            />
          </div>
        }
      />
{isLoading || !data ? (
        <LoadingState />
      ) : (
        <div className="space-y-6">
          <div className="space-y-3">
            <SectionHeading>{t("reports.sections.pnl")}</SectionHeading>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <FinanceSummaryCard
                icon={TrendingUp}
                label={t("reports.kpi.revenue")}
                value={formatMoney(data.revenue)}
                tone="green"
                hint={t("reports.hints.revenue")}
              />
              <FinanceSummaryCard
                icon={TrendingDown}
                label={t("reports.kpi.expenses")}
                value={formatMoney(data.totalExpenses)}
                tone="red"
                hint={t("reports.hints.expenses")}
              />
              <FinanceSummaryCard
                icon={Wallet}
                label={t("reports.kpi.profit")}
                value={formatMoney(data.profit)}
                tone={profitPositive ? "green" : "red"}
                hint={t("reports.hints.profit")}
              />
              <FinanceSummaryCard
                icon={Percent}
                label={t("reports.finance.margin")}
                value={`${data.margin}%`}
                tone="violet"
                hint={t("reports.hints.margin")}
              />
            </div>
            <p className="text-xs text-muted-foreground">
              {t("reports.finance.pnlBasisNote")}
            </p>
            <p className="text-xs text-muted-foreground">
              {t("reports.finance.companyWideNote")}
            </p>
          </div>

          {data.revenueByFulfillmentMode ? (
            <div className="space-y-3">
              <SectionHeading>
                {t("reports.finance.revenueByChannel")}
              </SectionHeading>
              <p className="text-xs text-muted-foreground">
                {t("reports.finance.revenueByChannelNote")}
              </p>
              <div className="grid gap-3 sm:grid-cols-2">
                <MetricCard
                  label={t("fulfillmentMode.workshop")}
                  value={formatMoney(data.revenueByFulfillmentMode.workshop)}
                  icon={Factory}
                  tone="green"
                />
                <MetricCard
                  label={t("fulfillmentMode.on_site")}
                  value={formatMoney(data.revenueByFulfillmentMode.on_site)}
                  icon={MapPin}
                  tone="violet"
                />
              </div>
            </div>
          ) : null}

          {/* Ish jarayoni: yetkazilgan = 100% */}
          {structure ? (
            <div className="space-y-3">
              <SectionHeading>
                {t("reports.finance.structureTitle")}
              </SectionHeading>
              <p className="text-xs text-muted-foreground">
                {t("reports.finance.structureNote")}
              </p>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <FinanceSummaryCard
                  icon={PackageCheck}
                  label={t("reports.finance.completedOrders")}
                  value={formatNumber(data.completed.count)}
                  tone="blue"
                  hint={t("reports.finance.structureBaseHint")}
                  footer={
                    <p className="text-xs tabular-nums text-muted-foreground">
                      {formatMoney(structure.base)}
                    </p>
                  }
                />
                <FinanceSummaryCard
                  icon={HandCoins}
                  label={t("reports.finance.structureLabor")}
                  value={`${structure.laborPercent}%`}
                  tone="amber"
                  hint={t("reports.finance.structureLaborHint")}
                  footer={
                    <p className="text-xs tabular-nums text-muted-foreground">
                      {formatMoney(structure.labor)}
                    </p>
                  }
                />
                <FinanceSummaryCard
                  icon={Building2}
                  label={t("reports.finance.structureOperating")}
                  value={`${structure.operatingPercent}%`}
                  tone="red"
                  hint={t("reports.finance.structureOperatingHint")}
                  footer={
                    <p className="text-xs tabular-nums text-muted-foreground">
                      {formatMoney(structure.operating)}
                    </p>
                  }
                />
                <FinanceSummaryCard
                  icon={Percent}
                  label={t("reports.finance.structureRemaining")}
                  value={`${structure.remainingPercent}%`}
                  tone={remainingPositive ? "green" : "red"}
                  hint={t("reports.finance.structureRemainingHint")}
                  footer={
                    <p className="text-xs tabular-nums text-muted-foreground">
                      {formatMoney(structure.remaining)}
                    </p>
                  }
                />
              </div>
              <div className="grid gap-4 lg:grid-cols-2">
                <ChartCard title={t("reports.finance.structureDonut")}>
                  {structureSlices.some((s) => s.value > 0) ? (
                    <DonutChart
                      slices={structureSlices}
                      centerValue={formatMoney(structure.base)}
                      centerLabel={t("reports.finance.structureBase")}
                      formatValue={(n) => formatMoney(n)}
                      legendBelow
                      legendIncludeZero
                    />
                  ) : Number(structure.base) <= 0 ? (
                    <ChartEmpty label={t("reports.empty")} />
                  ) : (
                    <p className="py-6 text-sm text-muted-foreground">
                      {t("reports.finance.structureLossNote")}
                    </p>
                  )}
                </ChartCard>
                <ChartCard title={t("reports.finance.structureOpsDonut")}>
                  {operatingExpenseSlices.length ? (
                    <DonutChart
                      slices={operatingExpenseSlices}
                      centerValue={formatMoney(structure.operating)}
                      centerLabel={t("reports.finance.structureOperating")}
                      formatValue={(n) => formatMoney(n)}
                      legendBelow
                    />
                  ) : (
                    <ChartEmpty label={t("reports.empty")} />
                  )}
                </ChartCard>
              </div>
            </div>
          ) : null}

          {cashFlow && (
            <div className="space-y-3">
              <SectionHeading>
                {t("reports.finance.cashFlowTitle")}
              </SectionHeading>
              <p className="text-xs text-muted-foreground">
                {t("reports.finance.cashFlowNote")}
              </p>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {cashFlow.accounts.map((acc) => {
                  const meta = CASH_FLOW_ACCOUNTS[acc.account] ?? {
                    icon: Wallet,
                    tone: "bg-muted text-muted-foreground"};
                  const Icon = meta.icon;
                  const inflow = Number(acc.inflow);
                  const outflow = Number(acc.outflow);
                  return (
                    <Card key={acc.account} className="overflow-hidden">
                      <CardContent className="flex h-full flex-col p-3.5 sm:p-4">
                        <div className="flex items-start gap-3">
                          <div
                            className={cn(
                              "flex size-9 shrink-0 items-center justify-center rounded-lg",
                              meta.tone,
                            )}
                          >
                            <Icon className="size-4" strokeWidth={1.75} />
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-xs font-medium text-muted-foreground">
                              {t(`finance.ledger.account.${acc.account}`)}
                            </p>
                            <p className="mt-0.5 truncate text-lg font-semibold tabular-nums tracking-tight">
                              {formatMoney(acc.closing)}
                            </p>
                          </div>
                        </div>

                        <div className="mt-3 space-y-1.5 rounded-lg border border-border/60 bg-muted/30 px-2.5 py-2">
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <span className="text-muted-foreground">
                              {t("reports.finance.cashFlowOpening")}
                            </span>
                            <span className="tabular-nums text-foreground/80">
                              {formatMoney(acc.opening)}
                            </span>
                          </div>
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <span className="text-muted-foreground">
                              {t("reports.finance.cashFlowInflow")}
                            </span>
                            <span
                              className={cn(
                                "tabular-nums font-medium",
                                inflow > 0
                                  ? "text-teal-700 dark:text-teal-400"
                                  : "text-muted-foreground/70",
                              )}
                            >
                              {inflow > 0 ? "+" : ""}
                              {formatMoney(acc.inflow)}
                            </span>
                          </div>
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <span className="text-muted-foreground">
                              {t("reports.finance.cashFlowOutflow")}
                            </span>
                            <span
                              className={cn(
                                "tabular-nums font-medium",
                                outflow > 0
                                  ? "text-rose-700/90 dark:text-rose-400"
                                  : "text-muted-foreground/70",
                              )}
                            >
                              {outflow > 0 ? "−" : ""}
                              {formatMoney(acc.outflow)}
                            </span>
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                  );
                })}
              </div>
            </div>
          )}

          <div className="grid gap-4 lg:grid-cols-2">
            <ChartCard
              title={t("reports.finance.revenueByService")}
              hint={t("reports.hints.revenueByService")}
            >
              {serviceBars.length ? (
                <HBarChart
                  items={serviceBars}
                  formatValue={(n) => formatMoney(n)}
                  maxRows={serviceBars.length}
                />
              ) : (
                <ChartEmpty label={t("reports.empty")} />
              )}
            </ChartCard>
            <ChartCard title={t("reports.finance.incomeByType")}>
              {data ? (
                <HBarChart
                  items={typeBars}
                  formatValue={(n) => formatMoney(n)}
                  maxRows={typeBars.length}
                />
              ) : (
                <ChartEmpty label={t("reports.empty")} />
              )}
            </ChartCard>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <ChartCard title={t("reports.finance.expensesByCategory")}>
              {expenseSlices.length ? (
                <DonutChart
                  slices={expenseSlices}
                  centerValue={formatMoney(data.totalExpenses)}
                  centerLabel={t("reports.kpi.expenses")}
                  formatValue={(n) => formatMoney(n)}
                />
              ) : (
                <ChartEmpty label={t("reports.empty")} />
              )}
            </ChartCard>
            <ChartCard title={t("reports.finance.incomeByMethod")}>
              {data ? (
                <DonutChart
                  slices={methodSlices}
                  centerValue={formatMoney(data.revenue)}
                  centerLabel={t("reports.kpi.revenue")}
                  formatValue={(n) => formatMoney(n)}
                  legendIncludeZero
                />
              ) : (
                <ChartEmpty label={t("reports.empty")} />
              )}
            </ChartCard>
          </div>

          <div className="space-y-3">
            <SectionHeading>{t("reports.sections.risk")}</SectionHeading>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <FinanceSummaryCard
                icon={Coins}
                label={t("reports.kpi.debt")}
                value={formatMoney(data.debt)}
                tone="amber"
                hint={t("reports.hints.debt")}
              />
              <FinanceSummaryCard
                icon={HandCoins}
                label={t("reports.finance.totalWaived")}
                value={formatMoney(data.totalWaived ?? 0)}
                tone="amber"
                hint={t("reports.hints.totalWaived")}
                footer={
                  <Link
                    to="/finance/waivers?view=applied"
                    className="text-xs font-medium text-primary hover:underline"
                  >
                    {t("reports.finance.waiversDetail")}
                  </Link>
                }
              />
              <FinanceSummaryCard
                icon={XCircle}
                label={t("reports.finance.cancelLoss")}
                value={formatMoney(data.cancelLoss)}
                tone="red"
                hint={t("reports.hints.cancelLoss")}
              />
              <FinanceSummaryCard
                icon={Tag}
                label={t("reports.finance.discounts")}
                value={formatMoney(data.discounts)}
                tone="violet"
                hint={t("reports.hints.discounts")}
              />
              {/* Yo'qotish — kechish va bekor qilishdan alohida: bu buyum
                  jismonan yo'qolgani, ya'ni mijozga tovon to'lash masalasi. */}
              <FinanceSummaryCard
                icon={PackageX}
                label={t("reports.finance.losses")}
                value={formatMoney(losses?.totals.netLoss ?? 0)}
                tone="red"
                hint={t("reports.hints.losses")}
                footer={
                  losses && losses.totals.unresolvedCount > 0 ? (
                    <span className="text-xs font-medium text-amber-600">
                      {t("reports.finance.lossesUnresolved", {
                        count: losses.totals.unresolvedCount,
                      })}
                    </span>
                  ) : undefined
                }
              />
            </div>
          </div>

          {/* Tafsilot — faqat yo'qotish bo'lganda; aks holda bo'sh jadval
              sahifani band qilardi. */}
          {losses && losses.items.length > 0 ? (
            <div className="space-y-3">
              <SectionHeading>{t("reports.sections.losses")}</SectionHeading>
              <div className="overflow-x-auto rounded-xl border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>{t("reports.losses.item")}</TableHead>
                      <TableHead>{t("common.fields.customer")}</TableHead>
                      <TableHead>{t("reports.losses.reason")}</TableHead>
                      <TableHead className="text-right">
                        {t("reports.losses.compensated")}
                      </TableHead>
                      <TableHead className="text-right">
                        {t("reports.losses.penalty")}
                      </TableHead>
                      <TableHead className="text-right">
                        {t("reports.losses.netLoss")}
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {losses.items.map((row) => (
                      <TableRow key={row.itemId}>
                        <TableCell>
                          <Link
                            to={`/orders/${row.orderId}/items/${row.itemId}`}
                            className="font-medium text-primary hover:underline"
                          >
                            {row.shortId}
                          </Link>
                          {row.unresolved ? (
                            <Badge variant="warning" className="ml-2">
                              {t("itemDetail.loss.unresolved")}
                            </Badge>
                          ) : null}
                        </TableCell>
                        <TableCell>{row.customerName}</TableCell>
                        <TableCell className="max-w-[18rem]">
                          <span className="line-clamp-2 text-xs text-muted-foreground">
                            {row.lostReason ?? "—"}
                          </span>
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {formatMoney(row.compensatedAmount)}
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {formatMoney(row.penaltyAmount)}
                        </TableCell>
                        <TableCell className="text-right font-medium tabular-nums">
                          {formatMoney(row.netLoss)}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </div>
          ) : null}
        </div>
      )}
    </div>
  );
}
