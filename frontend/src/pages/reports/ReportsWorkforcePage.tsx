import { useMemo, useState, type ComponentProps } from "react";
import { useNavigate } from "react-router-dom";
import {
  Users,
  Wallet,
  UsersRound,
  ChevronRight,
  Package,
  RotateCcw,
  Truck,
  Timer,
  ShoppingBag,
  Receipt,
  Archive,
  GitCompare,
  Coins,
  TrendingUp,
  Award,
  Ruler,
  Scale,
  PackageCheck,
  PackageOpen,
  Banknote,
  HandCoins,
  Briefcase,
  XCircle,
  UserRoundSearch,
} from "lucide-react";
import {
  PageHeader,
  LoadingState, segmentTabsShell,
  segmentTabsList,
  segmentTabsTrigger,
  segmentTabsCountBadge } from "@/components/common";
import {
  DateRangeFilter,
  type DateRangeValue,
} from "@/components/common/DateRangeFilter";
import { MetricCard, SectionHeading } from "@/pages/dashboard/_components";
import { ChartCard, HBarChart, ChartEmpty, TableEmpty } from "@/components/charts";
import { Card, CardContent } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  useWorkforceReport,
  type WorkforceRow,
  type WorkforceRoleSummaries,
} from "@/modules/reports";
import { cn, formatMoney } from "@/lib/utils";
import { useTranslation } from "@/i18n";
import { useLabels } from "@/i18n/useLabels";
import { CsvExportButton } from "@/components/common/CsvExportButton";
import { ChannelScopeTabs } from "@/components/reports/ChannelScopeTabs";
import { WorkforceJobSections } from "@/components/reports/WorkforceJobSections";
import {
  channelScopeToFulfillmentMode,
  type ChannelScope,
} from "@/components/reports/channel-scope";
import { useManagerAccess } from '@/lib/use-manager-access';

/** Maosh kartasi: «Xodimlar maoshini ko'rish» o'chiq menejerda chizilmaydi. */
function PayMetricCard(props: ComponentProps<typeof MetricCard>) {
  const { staffPay } = useManagerAccess();
  return staffPay ? <MetricCard {...props} /> : null;
}

const ROLE_ORDER_ALL: WorkforceRow["role"][] = [
  "washer",
  "on_site_washer",
  "packager",
  "driver",
  "operator",
  "cashier",
  "manager",
];

const ROLE_ORDER_WORKSHOP: WorkforceRow["role"][] = [
  "washer",
  "packager",
  "driver",
  "operator",
];

const ROLE_ORDER_ON_SITE: WorkforceRow["role"][] = ["on_site_washer"];

function rolesForScope(scope: ChannelScope): WorkforceRow["role"][] {
  if (scope === "workshop") return ROLE_ORDER_WORKSHOP;
  if (scope === "on_site") return ROLE_ORDER_ON_SITE;
  return ROLE_ORDER_ALL;
}

function fmtPct(v: string | null | undefined) {
  if (v == null) return "—";
  const n = Number(v);
  if (!Number.isFinite(n)) return "—";
  return Number.isInteger(n) ? `${n}%` : `${n.toFixed(1)}%`;
}

function fmtDelta(n: number, asMoney = false) {
  const abs = Math.abs(n);
  const text = asMoney
    ? formatMoney(abs)
    : Number.isInteger(abs)
      ? String(abs)
      : abs.toFixed(1);
  if (n > 0.05) return `+${text}`;
  if (n < -0.05) return `−${text}`;
  return asMoney ? formatMoney(0) : "0";
}

export function ReportsWorkforcePage() {
  const { t } = useTranslation();
  const { roles } = useLabels();
  const [range, setRange] = useState<DateRangeValue>({
    period: "thisMonth",
    dateFrom: "",
    dateTo: ""});
  const [channelScope, setChannelScope] = useState<ChannelScope>("all");
  const fulfillmentMode = channelScopeToFulfillmentMode(channelScope);
  const { data, isLoading } = useWorkforceReport({
    ...range,
    fulfillmentMode});

  const { staffPay } = useManagerAccess();
  const rolesWithData = useMemo(() => {
    if (!data) return [];
    const order = rolesForScope(channelScope);
    return order.filter(
      (role) =>
        // Menejer tabi faqat maoshdan iborat — maosh yopiq bo'lsa kerak emas.
        (staffPay || role !== "manager") &&
        data.rows.some((r) => r.role === role),
    );
  }, [data, channelScope, staffPay]);

  const companyStats = useMemo(() => {
    if (!data) return null;
    const rows = data.rows;
    const baseTotal = rows.reduce((s, r) => s + Number(r.baseAmount), 0);
    const variableTotal = rows.reduce(
      (s, r) => s + Number(r.variableAmount),
      0,
    );
    const top = [...rows].sort(
      (a, b) => Number(b.earned) - Number(a.earned),
    )[0];
    // Tsex ishi — ish yozuvlaridan (`jobRows`), lavozimdan emas: kassir yoki
    // haydovchi yuvgan bo'lsa ham kiradi, «Ish turi bo'yicha» bilan bir xil son.
    const perWorker = new Map<string, { counted: number; returned: number }>();
    for (const j of data.jobRows ?? []) {
      const agg = perWorker.get(j.workerId) ?? { counted: 0, returned: 0 };
      agg.counted += j.itemsCounted;
      agg.returned += j.itemsReturned;
      perWorker.set(j.workerId, agg);
    }
    const production = data.jobRows
      ? [...perWorker.values()].map((w) => ({
          itemsCounted: w.counted,
          rewashRate:
            w.counted + w.returned > 0
              ? String((w.returned / (w.counted + w.returned)) * 100)
              : "0",
        }))
      : rows.filter(
          (r) =>
            r.role === "washer" ||
            r.role === "packager" ||
            r.role === "on_site_washer",
        );
    const itemsParticipated = production.reduce(
      (s, r) => s + r.itemsCounted,
      0,
    );
    const rewashRates = production
      .map((r) => Number(r.rewashRate))
      .filter((n) => Number.isFinite(n));
    const avgRewash =
      rewashRates.length > 0
        ? rewashRates.reduce((a, b) => a + b, 0) / rewashRates.length
        : null;
    const trips = rows
      .filter((r) => r.role === "driver")
      .reduce((s, r) => s + r.pickupCount + r.deliveryCount, 0);
    return {
      baseTotal,
      variableTotal,
      top,
      itemsParticipated,
      avgRewash,
      trips,
      roleCount: rolesWithData.length};
  }, [data, rolesWithData]);

  const [activeRole, setActiveRole] = useState<string>("");
  const tabValue =
    activeRole && rolesWithData.includes(activeRole as WorkforceRow["role"])
      ? activeRole
      : (rolesWithData[0] ?? "");

  return (
    <div>
      <PageHeader
        title={t("reports.workforce.title")}
        description={t("reports.workforce.description")}
        icon={UserRoundSearch}
        action={<DateRangeFilter value={range} onChange={setRange} variant="solid" />}
        inline={
          staffPay ? (
            <CsvExportButton
              filename={`xodimlar-${String(data?.from ?? "").slice(0, 10) || "davr"}`}
              title="Xodimlar ish haqi"
              from={data?.from}
              to={data?.to}
              headers={[
                "Xodim",
                "Rol",
                "Asosiy oylik",
                "Ish bo‘yicha haq",
                "Jami",
                "Buyumlar",
              ]}
              rows={
                data?.rows.map((row) => ({
                  Xodim: row.workerName,
                  Rol: roles[row.role] ?? row.role,
                  "Asosiy oylik": row.baseAmount,
                  "Ish bo‘yicha haq": row.variableAmount,
                  Jami: row.earned,
                  Buyumlar: row.workCount})) ?? []
              }
            />
            ) : null
        }
      />
<ChannelScopeTabs
        value={channelScope}
        onChange={setChannelScope}
        className="mb-4"
      />

      {isLoading || !data || !companyStats ? (
        <LoadingState kind="data" />
      ) : channelScope === "on_site" ? (
        <div className="space-y-6">
          <div className="space-y-3">
            <SectionHeading>
              {t("reports.channelViews.workforceOnSiteTitle")}
            </SectionHeading>
            <p className="text-sm text-muted-foreground">
              {t("reports.channelViews.workforceOnSiteIntro")}
            </p>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <MetricCard
                label={t("reports.workforce.workerCount")}
                value={data.rows.length}
                icon={UsersRound}
                tone="blue"
              />
              <PayMetricCard
                label={t("reports.workforce.totalPay")}
                value={formatMoney(data.totalPay)}
                icon={Wallet}
                tone="green"
              />
              <MetricCard
                label={t("reports.workforce.itemsParticipatedWasher")}
                value={companyStats.itemsParticipated}
                icon={PackageCheck}
                tone="blue"
              />
              <MetricCard
                label={t("reports.workforce.rewash")}
                value={
                  companyStats.avgRewash != null
                    ? fmtPct(companyStats.avgRewash.toFixed(1))
                    : t("reports.hints.na")
                }
                icon={RotateCcw}
                tone="violet"
              />
            </div>
          </div>
          {data.rows.length === 0 ? (
            <Card>
              <CardContent className="p-0">
                <TableEmpty label={t("reports.empty")} icon={Users} />
              </CardContent>
            </Card>
          ) : (
            <RoleSection
              role="on_site_washer"
              rows={data.rows.filter((r) => r.role === "on_site_washer")}
              summary={data.roleSummaries}
            />
          )}
        </div>
      ) : (
        <div className="space-y-6">
          {channelScope === "workshop" ? (
            <div className="space-y-1">
              <SectionHeading>
                {t("reports.channelViews.workforceWorkshopTitle")}
              </SectionHeading>
              <p className="text-sm text-muted-foreground">
                {t("reports.channelViews.workforceWorkshopIntro")}
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              <SectionHeading>{t("reports.channelScope.all")}</SectionHeading>
              <div className="grid gap-3 sm:grid-cols-2">
                <Card className="border-l-[3px] border-l-emerald-500">
                  <CardContent className="space-y-1 p-4">
                    <p className="text-sm font-semibold">
                      {t("fulfillmentMode.workshop")}
                    </p>
                    {staffPay ? (
                    <p className="text-lg font-semibold tabular-nums">
                      {formatMoney(
                        Number(data.roleSummaries.washer?.totalPay ?? 0) +
                          Number(data.roleSummaries.packager?.totalPay ?? 0) +
                          Number(data.roleSummaries.driver?.totalPay ?? 0) +
                          Number(data.roleSummaries.operator?.totalPay ?? 0),
                      )}
                    </p>
                    ) : null}
                    <p className="text-xs text-muted-foreground">
                      {(data.roleSummaries.washer?.workerCount ?? 0) +
                        (data.roleSummaries.packager?.workerCount ?? 0) +
                        (data.roleSummaries.driver?.workerCount ?? 0) +
                        (data.roleSummaries.operator?.workerCount ?? 0)}{" "}
                      {t("reports.workforce.workerCount").toLowerCase()}
                    </p>
                  </CardContent>
                </Card>
                <Card className="border-l-[3px] border-l-indigo-500">
                  <CardContent className="space-y-1 p-4">
                    <p className="text-sm font-semibold">
                      {t("fulfillmentMode.on_site")}
                    </p>
                    {staffPay ? (
                    <p className="text-lg font-semibold tabular-nums">
                      {formatMoney(
                        data.roleSummaries.on_site_washer?.totalPay ?? 0,
                      )}
                    </p>
                    ) : null}
                    <p className="text-xs text-muted-foreground">
                      {data.roleSummaries.on_site_washer?.workerCount ?? 0}{" "}
                      {t("reports.workforce.workerCount").toLowerCase()}
                    </p>
                  </CardContent>
                </Card>
              </div>
            </div>
          )}

          {staffPay ? (
          <div className="space-y-3">
            <SectionHeading>
              {t("reports.sections.workforcePay")}
            </SectionHeading>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              <PayMetricCard
                label={t("reports.workforce.totalPay")}
                value={formatMoney(data.totalPay)}
                icon={Wallet}
                tone="green"
                hint={t("reports.hints.totalPay")}
              />
              <PayMetricCard
                label={t("reports.workforce.base")}
                value={formatMoney(companyStats.baseTotal)}
                icon={Coins}
                tone="blue"
                hint={t("reports.hints.workforceBase")}
              />
              <PayMetricCard
                label={t("reports.workforce.variable")}
                value={formatMoney(companyStats.variableTotal)}
                icon={TrendingUp}
                tone="teal"
                hint={t("reports.hints.workforceVariable")}
              />
              <PayMetricCard
                label={t("reports.workforce.avgPay")}
                value={formatMoney(
                  data.workerCount > 0
                    ? Number(data.totalPay) / data.workerCount
                    : 0,
                )}
                icon={Banknote}
                tone="violet"
                hint={t("reports.hints.avgPay")}
              />
            </div>
          </div>
          ) : null}

          <div className="space-y-3">
            <SectionHeading>
              {t("reports.sections.workforceOps")}
            </SectionHeading>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              <MetricCard
                label={t("reports.workforce.workerCount")}
                value={data.workerCount}
                icon={UsersRound}
                tone="blue"
                hint={t("reports.hints.workerCount")}
              />
              <MetricCard
                label={t("reports.workforce.rolesActive")}
                value={companyStats.roleCount}
                icon={Briefcase}
                tone="teal"
                hint={t("reports.hints.rolesActive")}
              />
              <PayMetricCard
                label={t("reports.workforce.topEarner")}
                value={companyStats.top?.workerName ?? "—"}
                icon={Award}
                tone="amber"
                sub={
                  companyStats.top
                    ? formatMoney(companyStats.top.earned)
                    : undefined
                }
                hint={t("reports.hints.topEarner")}
              />
              <MetricCard
                label={t("reports.workforce.itemsParticipated")}
                value={companyStats.itemsParticipated}
                icon={Package}
                tone="blue"
                hint={t("reports.hints.workforceItems")}
              />
              <MetricCard
                label={t("reports.workforce.rewash")}
                value={
                  companyStats.avgRewash != null
                    ? fmtPct(companyStats.avgRewash.toFixed(1))
                    : t("reports.hints.na")
                }
                icon={RotateCcw}
                tone="violet"
                hint={t("reports.hints.rewashRate")}
              />
              <MetricCard
                label={t("reports.workforce.compareTrips")}
                value={companyStats.trips}
                icon={Truck}
                tone="teal"
                hint={t("reports.hints.workforceTrips")}
              />
            </div>
          </div>

          <WorkforceJobSections rows={data.jobRows ?? []} />

          {rolesWithData.length === 0 ? (
            <Card>
              <CardContent className="p-0">
                <TableEmpty label={t("reports.empty")} icon={Users} />
              </CardContent>
            </Card>
          ) : (
            <div className="space-y-3">
              <SectionHeading>{t("reports.workforce.byRole")}</SectionHeading>
              <Tabs value={tabValue} onValueChange={setActiveRole}>
                <div className={segmentTabsShell}>
                  <TabsList className={segmentTabsList}>
                    {rolesWithData.map((role) => {
                      const count = data.rows.filter(
                        (r) => r.role === role,
                      ).length;
                      return (
                        <TabsTrigger
                          key={role}
                          value={role}
                          className={segmentTabsTrigger}
                        >
                          {roles[role] ?? role}
                          <span className={segmentTabsCountBadge}>{count}</span>
                        </TabsTrigger>
                      );
                    })}
                  </TabsList>
                </div>

                {rolesWithData.map((role) => {
                  const rows = data.rows.filter((r) => r.role === role);
                  return (
                    <TabsContent
                      key={role}
                      value={role}
                      className="mt-4 space-y-4"
                    >
                      <RoleSection
                        role={role}
                        rows={rows}
                        summary={data.roleSummaries}
                      />
                    </TabsContent>
                  );
                })}
              </Tabs>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

type RankRow = {
  workerId: string;
  workerName: string;
  primary: number;
  primaryLabel: string;
  share: number | null;
  secondary: number | null;
  secondaryLabel: string;
  workShare: number | null;
  pay: number;
  payPerUnit: number | null;
  vsAvg: number;
};

function RoleSection({
  role,
  rows,
  summary}: {
  role: WorkforceRow["role"];
  rows: WorkforceRow[];
  summary: WorkforceRoleSummaries;
}) {
  const { t } = useTranslation();
  const navigate = useNavigate();

  const isProduction =
    role === "washer" || role === "packager" || role === "on_site_washer";
  const isDriver = role === "driver";
  const isOperator = role === "operator";
  const isCashier = role === "cashier";
  // Menejerning o'lchanadigan ishi yo'q (sexda ishlamaydi, faqat nazorat) —
  // reyting maosh bo'yicha va «Ish haqi» ustuni ikki marta chizilmaydi.
  const payOnly = !isProduction && !isDriver && !isOperator && !isCashier;
  const { staffPay } = useManagerAccess();
  const participateLabel =
    role === "washer" || role === "on_site_washer"
      ? t("reports.workforce.itemsParticipatedWasher")
      : role === "packager"
        ? t("reports.workforce.itemsParticipatedPackager")
        : t("reports.workforce.itemsParticipated");

  const ranked = useMemo((): RankRow[] => {
    const mapped = rows.map((r) => {
      // Har bir shox to'rttasini ham to'ldiradi — boshlang'ich qiymat kerak emas.
      let primary: number;
      let primaryLabel: string;
      let secondary: number | null;
      let secondaryLabel: string;
      let workShare: number | null = null;

      if (isProduction) {
        // Reyting: ishtirok (butun son). Ulush alohida ustunda.
        primary = r.itemsCounted;
        primaryLabel = String(r.itemsCounted);
        workShare = Number(r.workCount);
        secondary = Number(r.rewashRate);
        secondaryLabel = fmtPct(r.rewashRate);
      } else if (isDriver) {
        primary = r.pickupCount + r.deliveryCount;
        primaryLabel = `${r.pickupCount} / ${r.deliveryCount}`;
        secondary = Number(r.cashCollected);
        secondaryLabel = formatMoney(r.cashCollected);
      } else if (isOperator) {
        primary = r.orderCount;
        primaryLabel = String(r.orderCount);
        secondary =
          r.orderCount > 0 ? (r.ordersCancelled / r.orderCount) * 100 : 0;
        secondaryLabel = fmtPct(secondary.toFixed(1));
      } else if (isCashier) {
        primary = r.paymentsRecorded;
        primaryLabel = String(r.paymentsRecorded);
        secondary = Number(r.paymentsAmount);
        secondaryLabel = formatMoney(r.paymentsAmount);
      } else {
        primary = Number(r.earned);
        primaryLabel = formatMoney(r.earned);
        secondary = null;
        secondaryLabel = "—";
      }

      const pay = Number(r.earned);
      const payPerUnit =
        isProduction && Number(r.workCount) > 0
          ? pay / Number(r.workCount)
          : null;

      return {
        workerId: r.workerId,
        workerName: r.workerName,
        primary,
        primaryLabel,
        share: null as number | null,
        secondary,
        secondaryLabel,
        workShare,
        pay,
        payPerUnit,
        vsAvg: 0};
    });

    mapped.sort((a, b) => b.primary - a.primary);
    const totalPrimary = mapped.reduce((s, r) => s + r.primary, 0);
    const avg =
      mapped.length > 0
        ? mapped.reduce((s, r) => s + r.primary, 0) / mapped.length
        : 0;

    return mapped.map((r) => ({
      ...r,
      share: totalPrimary > 0 ? (r.primary / totalPrimary) * 100 : null,
      vsAvg: r.primary - avg}));
  }, [rows, isProduction, isDriver, isOperator, isCashier]);

  const primaryCol = isProduction
    ? participateLabel
    : isDriver
      ? t("reports.workforce.compareTrips")
      : isOperator
        ? t("reports.workforce.compareOrders")
        : isCashier
          ? t("reports.workforce.comparePayments")
          : null;

  const secondaryCol = isProduction
    ? t("reports.workforce.rewash")
    : isDriver
      ? t("reports.workforce.cashCollected")
      : isOperator
        ? t("reports.workforce.cancelRate")
        : isCashier
          ? t("reports.workforce.amount")
          : null;

  const chartPrimary = ranked.map((r) => ({
    label: r.workerName,
    value: r.primary}));

  const chartSecondary = ranked
    .filter((r) => r.secondary != null)
    .map((r) => ({
      label: r.workerName,
      value: r.secondary as number,
      colorVar: isProduction || isOperator ? "var(--c6)" : undefined}))
    .sort((a, b) => b.value - a.value);

  const primarySubtitle = isProduction
    ? t("reports.workforce.compareParticipateSub")
    : isDriver
      ? t("reports.workforce.compareTripsSub")
      : isOperator
        ? t("reports.workforce.compareOrdersSub")
        : isCashier
          ? t("reports.workforce.comparePaymentsSub")
          : t("reports.workforce.comparePaySub");

  const secondaryTitle = isProduction
    ? t("reports.workforce.compareRewash")
    : isDriver
      ? t("reports.workforce.compareCash")
      : isOperator
        ? t("reports.workforce.compareCancel")
        : t("reports.workforce.comparePay");

  const secondarySubtitle = isProduction
    ? t("reports.workforce.compareRewashSub")
    : isDriver
      ? t("reports.workforce.compareCashSub")
      : isOperator
        ? t("reports.workforce.compareCancelSub")
        : t("reports.workforce.comparePaySub");

  const primaryFormat = (n: number) =>
    isCashier || isDriver || isOperator || isProduction
      ? String(Math.round(n * 10) / 10)
      : formatMoney(n);

  const secondaryFormat = (n: number) =>
    isProduction || isOperator ? fmtPct(n.toFixed(1)) : formatMoney(n);

  const showCharts = ranked.length >= 2;

  return (
    <div className="space-y-5">
      {role === "washer" && (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <PayMetricCard
            label={t("reports.workforce.pay")}
            value={formatMoney(summary.washer.totalPay)}
            icon={Wallet}
            tone="green"
            hint={t("reports.workforce.hintPay")}
          />
          <MetricCard
            label={t("reports.workforce.itemsParticipatedWasher")}
            value={summary.washer.itemsParticipated}
            icon={PackageCheck}
            tone="blue"
            sub={t("reports.workforce.workShareSub", {
              share: summary.washer.workShare})}
            hint={t("reports.workforce.hintItemsParticipated")}
          />
          <MetricCard
            label={t("reports.workforce.rewash")}
            value={fmtPct(summary.washer.avgRewashRate)}
            icon={RotateCcw}
            tone="violet"
            hint={t("reports.workforce.hintRewash")}
          />
          <MetricCard
            label={t("reports.workforce.measureSqm")}
            value={Number(summary.washer.measureSqm).toLocaleString()}
            icon={Ruler}
            tone="teal"
            hint={t("reports.workforce.hintMeasureSqm")}
          />
          <MetricCard
            label={t("reports.workforce.measureKg")}
            value={Number(summary.washer.measureKg).toLocaleString()}
            icon={Scale}
            tone="teal"
            hint={t("reports.workforce.hintMeasureKg")}
          />
          <MetricCard
            label={t("reports.workforce.workerCount")}
            value={summary.washer.workerCount}
            icon={UsersRound}
            tone="blue"
            hint={t("reports.hints.workerCount")}
          />
        </div>
      )}

      {role === "on_site_washer" && summary.on_site_washer && (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <PayMetricCard
            label={t("reports.workforce.pay")}
            value={formatMoney(summary.on_site_washer.totalPay)}
            icon={Wallet}
            tone="green"
            hint={t("reports.workforce.hintPay")}
          />
          <MetricCard
            label={t("reports.workforce.itemsParticipatedWasher")}
            value={summary.on_site_washer.itemsParticipated}
            icon={PackageCheck}
            tone="blue"
            sub={t("reports.workforce.workShareSub", {
              share: summary.on_site_washer.workShare})}
            hint={t("reports.workforce.hintItemsParticipated")}
          />
          <MetricCard
            label={t("reports.workforce.rewash")}
            value={fmtPct(summary.on_site_washer.avgRewashRate)}
            icon={RotateCcw}
            tone="violet"
            hint={t("reports.workforce.hintRewash")}
          />
          <MetricCard
            label={t("reports.workforce.measureSqm")}
            value={Number(summary.on_site_washer.measureSqm).toLocaleString()}
            icon={Ruler}
            tone="teal"
            hint={t("reports.workforce.hintMeasureSqm")}
          />
          <MetricCard
            label={t("reports.workforce.measureKg")}
            value={Number(summary.on_site_washer.measureKg).toLocaleString()}
            icon={Scale}
            tone="teal"
            hint={t("reports.workforce.hintMeasureKg")}
          />
          <MetricCard
            label={t("reports.workforce.workerCount")}
            value={summary.on_site_washer.workerCount}
            icon={UsersRound}
            tone="blue"
            hint={t("reports.hints.workerCount")}
          />
        </div>
      )}

      {role === "packager" && (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <PayMetricCard
            label={t("reports.workforce.pay")}
            value={formatMoney(summary.packager.totalPay)}
            icon={Wallet}
            tone="green"
            hint={t("reports.workforce.hintPay")}
          />
          <MetricCard
            label={t("reports.workforce.itemsParticipatedPackager")}
            value={summary.packager.itemsParticipated}
            icon={Package}
            tone="blue"
            sub={t("reports.workforce.workShareSub", {
              share: summary.packager.workShare})}
            hint={t("reports.workforce.hintItemsParticipated")}
          />
          <MetricCard
            label={t("reports.workforce.rewash")}
            value={fmtPct(summary.packager.avgRewashRate)}
            icon={RotateCcw}
            tone="violet"
            hint={t("reports.workforce.hintRewash")}
          />
          <MetricCard
            label={t("reports.workforce.ordersStored")}
            value={summary.packager.ordersStored}
            icon={Archive}
            tone="amber"
            hint={t("reports.workforce.hintStored")}
          />
          <MetricCard
            label={t("reports.workforce.measureSqm")}
            value={Number(summary.packager.measureSqm).toLocaleString()}
            icon={Ruler}
            tone="teal"
            hint={t("reports.workforce.hintMeasureSqm")}
          />
          <MetricCard
            label={t("reports.workforce.measureKg")}
            value={Number(summary.packager.measureKg).toLocaleString()}
            icon={Scale}
            tone="teal"
            hint={t("reports.workforce.hintMeasureKg")}
          />
        </div>
      )}

      {role === "driver" && (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <MetricCard
            label={t("dashboard.myStats.pickups")}
            value={summary.driver.pickups}
            icon={PackageCheck}
            tone="blue"
            hint={t("reports.workforce.hintPickups")}
          />
          <MetricCard
            label={t("dashboard.myStats.deliveries")}
            value={summary.driver.deliveries}
            icon={PackageOpen}
            tone="teal"
            hint={t("reports.workforce.hintDeliveries")}
          />
          <MetricCard
            label={t("reports.orders.onTimeRate")}
            value={
              summary.driver.onTimeRate != null
                ? fmtPct(summary.driver.onTimeRate)
                : t("reports.hints.na")
            }
            icon={Timer}
            tone="green"
            hint={t("reports.hints.onTimeRate")}
          />
          <MetricCard
            label={t("reports.workforce.cashCollected")}
            value={formatMoney(summary.driver.cashCollected)}
            icon={Banknote}
            tone="violet"
            hint={t("reports.workforce.hintCash")}
          />
          <MetricCard
            label={t("reports.workforce.revenueDelivered")}
            value={formatMoney(summary.driver.revenueDelivered)}
            icon={Receipt}
            tone="teal"
            hint={t("reports.workforce.hintRevenueDelivered")}
          />
          <PayMetricCard
            label={t("reports.workforce.pay")}
            value={formatMoney(summary.driver.totalPay)}
            icon={Wallet}
            tone="green"
            hint={t("reports.workforce.hintPay")}
          />
        </div>
      )}

      {role === "operator" && (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <MetricCard
            label={t("reports.workforce.compareOrders")}
            value={summary.operator.ordersCreated}
            icon={ShoppingBag}
            tone="blue"
            hint={t("reports.workforce.hintOrders")}
          />
          <MetricCard
            label={t("reports.workforce.cancelRate")}
            value={fmtPct(summary.operator.cancelRate)}
            icon={XCircle}
            tone="red"
            hint={t("reports.workforce.hintCancel")}
          />
          <MetricCard
            label={t("reports.workforce.revenueGenerated")}
            value={formatMoney(summary.operator.revenue)}
            icon={Receipt}
            tone="teal"
            hint={t("reports.workforce.hintRevenue")}
          />
          <PayMetricCard
            label={t("reports.workforce.pay")}
            value={formatMoney(summary.operator.totalPay)}
            icon={Wallet}
            tone="green"
            hint={t("reports.workforce.hintPay")}
          />
        </div>
      )}

      {role === "cashier" && (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <MetricCard
            label={t("reports.workforce.paymentsRecorded")}
            value={summary.cashier.paymentsRecorded}
            icon={Receipt}
            tone="blue"
            hint={t("reports.workforce.hintPayments")}
          />
          <MetricCard
            label={t("reports.workforce.amount")}
            value={formatMoney(summary.cashier.amount)}
            icon={Banknote}
            tone="green"
            hint={t("reports.workforce.hintAmount")}
          />
          <PayMetricCard
            label={t("reports.workforce.pay")}
            value={formatMoney(summary.cashier.totalPay)}
            icon={HandCoins}
            tone="teal"
            hint={t("reports.workforce.hintPay")}
          />
        </div>
      )}

      {role === "manager" && (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <PayMetricCard
            label={t("reports.workforce.pay")}
            value={formatMoney(rows.reduce((s, r) => s + Number(r.earned), 0))}
            icon={Wallet}
            tone="green"
            hint={t("reports.workforce.hintPay")}
          />
          <MetricCard
            label={t("reports.workforce.workerCount")}
            value={rows.length}
            icon={UsersRound}
            tone="blue"
            hint={t("reports.hints.workerCount")}
          />
          <PayMetricCard
            label={t("reports.workforce.avgPay")}
            value={formatMoney(
              rows.length > 0
                ? rows.reduce((s, r) => s + Number(r.earned), 0) / rows.length
                : 0,
            )}
            icon={Wallet}
            tone="teal"
            hint={t("reports.hints.avgPay")}
          />
        </div>
      )}

      {/* Reyting — asosiy solishtirish */}
      <div className="space-y-3">
        <div>
          <SectionHeading>
            <span className="inline-flex items-center gap-2">
              <GitCompare className="size-4" />
              {t("reports.workforce.compareTitle")}
            </span>
          </SectionHeading>
          <p className="mt-1 text-sm text-muted-foreground">
            {t("reports.workforce.compareIntro")}
          </p>
        </div>

        <Card>
          <CardContent className="p-0">
            {ranked.length === 0 ? (
              <TableEmpty label={t("reports.empty")} icon={Users} />
            ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    <TableHead className="w-14">
                      {t("reports.workforce.rank")}
                    </TableHead>
                    <TableHead>{t("reports.workforce.worker")}</TableHead>
                    {primaryCol && (
                      <TableHead className="text-right">{primaryCol}</TableHead>
                    )}
                    {isProduction && (
                      <TableHead className="text-right">
                        {t("reports.workforce.workShare")}
                      </TableHead>
                    )}
                    {ranked.length >= 2 && (
                      <TableHead className="text-right">
                        {t("reports.workforce.teamShare")}
                      </TableHead>
                    )}
                    {ranked.length >= 2 && (
                      <TableHead className="text-right">
                        {t("reports.workforce.vsAvg")}
                      </TableHead>
                    )}
                    {secondaryCol && (
                      <TableHead className="text-right">
                        {secondaryCol}
                      </TableHead>
                    )}
                    {staffPay && isProduction && (
                      <TableHead className="text-right">
                        {t("reports.workforce.payPerUnit")}
                      </TableHead>
                    )}
                    {staffPay ? (
                      <TableHead className="text-right">
                        {t("reports.workforce.pay")}
                      </TableHead>
                    ) : null}
                    <TableHead className="w-10" />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {ranked.map((r, i) => {
                    const rewashHigh =
                      isProduction &&
                      r.secondary != null &&
                      r.secondary >= 20;
                    return (
                      <TableRow
                        key={r.workerId}
                        className="group cursor-pointer"
                        onClick={() =>
                          navigate(`/users/${r.workerId}?tab=results`)
                        }
                      >
                        <TableCell>
                          <span
                            className={cn(
                              "inline-flex size-7 items-center justify-center rounded-full text-xs font-semibold tabular-nums",
                              i === 0 &&
                                "bg-amber-500/15 text-amber-800 dark:text-amber-300",
                              i === 1 &&
                                "bg-slate-500/15 text-slate-700 dark:text-slate-300",
                              i === 2 &&
                                "bg-orange-500/12 text-orange-800 dark:text-orange-300",
                              i > 2 && "bg-muted text-muted-foreground",
                            )}
                          >
                            {i + 1}
                          </span>
                        </TableCell>
                        <TableCell>
                          <span className="font-medium transition-colors group-hover:text-primary">
                            {r.workerName}
                          </span>
                        </TableCell>
                        {primaryCol && (
                          <TableCell className="text-right text-base font-semibold tabular-nums tracking-tight">
                            {r.primaryLabel}
                          </TableCell>
                        )}
                        {isProduction && (
                          <TableCell className="text-right tabular-nums text-muted-foreground">
                            {r.workShare != null
                              ? Number.isInteger(r.workShare)
                                ? String(r.workShare)
                                : r.workShare.toFixed(2)
                              : "—"}
                          </TableCell>
                        )}
                        {ranked.length >= 2 && (
                          <TableCell className="text-right">
                            <div className="ml-auto flex w-[4.5rem] flex-col items-end gap-1">
                              <span className="text-sm tabular-nums text-muted-foreground">
                                {r.share != null
                                  ? fmtPct(r.share.toFixed(1))
                                  : "—"}
                              </span>
                              {r.share != null ? (
                                <div className="h-1 w-full overflow-hidden rounded-full bg-muted">
                                  <div
                                    className="h-full rounded-full bg-primary/55"
                                    style={{
                                      width: `${Math.min(100, Math.max(0, r.share))}%`,
                                    }}
                                  />
                                </div>
                              ) : null}
                            </div>
                          </TableCell>
                        )}
                        {ranked.length >= 2 && (
                          <TableCell className="text-right">
                            <span
                              className={cn(
                                "inline-flex rounded-md px-1.5 py-0.5 text-xs font-semibold tabular-nums",
                                r.vsAvg > 0.05 &&
                                  "bg-emerald-500/12 text-emerald-700 dark:text-emerald-400",
                                r.vsAvg < -0.05 &&
                                  "bg-rose-500/12 text-rose-700 dark:text-rose-400",
                                Math.abs(r.vsAvg) <= 0.05 &&
                                  "text-muted-foreground",
                              )}
                            >
                              {fmtDelta(
                                r.vsAvg,
                                payOnly,
                              )}
                            </span>
                          </TableCell>
                        )}
                        {secondaryCol && (
                          <TableCell
                            className={cn(
                              "text-right tabular-nums",
                              rewashHigh
                                ? "font-medium text-rose-700 dark:text-rose-400"
                                : "text-muted-foreground",
                            )}
                          >
                            {r.secondaryLabel}
                          </TableCell>
                        )}
                        {staffPay && isProduction && (
                          <TableCell className="text-right tabular-nums text-muted-foreground">
                            {r.payPerUnit != null
                              ? formatMoney(r.payPerUnit)
                              : "—"}
                          </TableCell>
                        )}
                        {staffPay ? (
                          <TableCell className="text-right font-semibold tabular-nums text-foreground">
                            {formatMoney(r.pay)}
                          </TableCell>
                        ) : null}
                        <TableCell className="text-right">
                          <ChevronRight className="ml-auto size-4 text-muted-foreground/40 transition-all group-hover:translate-x-0.5 group-hover:text-primary" />
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
            )}
          </CardContent>
        </Card>

        {showCharts && (
          <div className="grid gap-4 lg:grid-cols-2">
            <ChartCard
              title={
                isProduction
                  ? t("reports.workforce.compareParticipate")
                  : isDriver
                    ? t("reports.workforce.compareTrips")
                    : isOperator
                      ? t("reports.workforce.compareOrders")
                      : isCashier
                        ? t("reports.workforce.comparePayments")
                        : t("reports.workforce.comparePay")
              }
              subtitle={primarySubtitle}
            >
              {chartPrimary.some((p) => p.value > 0) ? (
                <HBarChart
                  items={chartPrimary}
                  formatValue={primaryFormat}
                  maxRows={10}
                />
              ) : (
                <ChartEmpty label={t("reports.empty")} />
              )}
            </ChartCard>
            {!payOnly && (
              <ChartCard title={secondaryTitle} subtitle={secondarySubtitle}>
                {chartSecondary.some((p) => p.value > 0) ? (
                  <HBarChart
                    items={chartSecondary}
                    formatValue={secondaryFormat}
                    maxRows={10}
                  />
                ) : (
                  <ChartEmpty label={t("reports.empty")} />
                )}
              </ChartCard>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
