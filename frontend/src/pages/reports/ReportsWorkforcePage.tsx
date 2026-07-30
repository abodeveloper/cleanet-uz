import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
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
  Layers,
  Ruler,
  Scale,
  PackageCheck,
  PackageOpen,
  Banknote,
  HandCoins,
  Briefcase,
  XCircle,
} from 'lucide-react';
import {
  PageHeader,
  LoadingState,
  DateRangeActiveBanner,
  segmentTabsShell,
  segmentTabsList,
  segmentTabsTrigger,
  segmentTabsCountBadge,
} from '@/components/common';
import { DateRangeFilter, type DateRangeValue } from '@/components/common/DateRangeFilter';
import { MetricCard, SectionHeading } from '@/pages/dashboard/_components';
import { ChartCard, HBarChart, ChartEmpty } from '@/components/charts';
import { Card, CardContent } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  useWorkforceReport,
  type WorkforceRow,
  type WorkforceRoleSummaries,
} from '@/modules/reports';
import { cn, formatMoney } from '@/lib/utils';
import { useTranslation } from '@/i18n';
import { useLabels } from '@/i18n/useLabels';
import { CsvExportButton } from '@/components/common/CsvExportButton';

const ROLE_ORDER: WorkforceRow['role'][] = [
  'washer',
  'packager',
  'driver',
  'operator',
  'cashier',
  'company_admin',
];

function fmtPct(v: string | null | undefined) {
  if (v == null) return '—';
  const n = Number(v);
  if (!Number.isFinite(n)) return '—';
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
  return asMoney ? formatMoney(0) : '0';
}

export function ReportsWorkforcePage() {
  const { t } = useTranslation();
  const { roles } = useLabels();
  const [range, setRange] = useState<DateRangeValue>({
    period: 'thisMonth',
    dateFrom: '',
    dateTo: '',
  });
  const { data, isLoading } = useWorkforceReport(range);

  const rolesWithData = useMemo(() => {
    if (!data) return [];
    return ROLE_ORDER.filter((role) => data.rows.some((r) => r.role === role));
  }, [data]);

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
    const production = rows.filter(
      (r) => r.role === 'washer' || r.role === 'packager',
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
      .filter((r) => r.role === 'driver')
      .reduce((s, r) => s + r.pickupCount + r.deliveryCount, 0);
    return {
      baseTotal,
      variableTotal,
      top,
      itemsParticipated,
      avgRewash,
      trips,
      roleCount: rolesWithData.length,
    };
  }, [data, rolesWithData]);

  const [activeRole, setActiveRole] = useState<string>('');
  const tabValue =
    activeRole && rolesWithData.includes(activeRole as WorkforceRow['role'])
      ? activeRole
      : (rolesWithData[0] ?? '');

  return (
    <div>
      <PageHeader
        title={t('reports.workforce.title')}
        description={t('reports.workforce.description')}
        icon={Users}
        action={
          <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:flex-wrap sm:items-stretch">
            <DateRangeFilter value={range} onChange={setRange} variant="solid" />
            <CsvExportButton
              filename={`xodimlar-${String(data?.from ?? '').slice(0, 10) || 'davr'}`}
              title="Xodimlar ish haqi"
              from={data?.from}
              to={data?.to}
              headers={[
                'Xodim',
                'Rol',
                'Asosiy oylik',
                'Ish bo‘yicha haq',
                'Jami',
                'Buyumlar',
              ]}
              rows={
                data?.rows.map((row) => ({
                  Xodim: row.workerName,
                  Rol: roles[row.role] ?? row.role,
                  'Asosiy oylik': row.baseAmount,
                  'Ish bo‘yicha haq': row.variableAmount,
                  Jami: row.earned,
                  Buyumlar: row.workCount,
                })) ?? []
              }
            />
          </div>
        }
      />

      <DateRangeActiveBanner
        value={range}
        onClear={() => setRange({ period: '', dateFrom: '', dateTo: '' })}
        className="mb-4"
      />

      {isLoading || !data || !companyStats ? (
        <LoadingState />
      ) : (
        <div className="space-y-6">
          <div className="space-y-3">
            <SectionHeading>{t('reports.sections.workforcePay')}</SectionHeading>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              <MetricCard
                label={t('reports.workforce.totalPay')}
                value={formatMoney(data.totalPay)}
                icon={Wallet}
                tone="green"
                hint={t('reports.hints.totalPay')}
              />
              <MetricCard
                label={t('reports.workforce.base')}
                value={formatMoney(companyStats.baseTotal)}
                icon={Coins}
                tone="blue"
                hint={t('reports.hints.workforceBase')}
              />
              <MetricCard
                label={t('reports.workforce.variable')}
                value={formatMoney(companyStats.variableTotal)}
                icon={TrendingUp}
                tone="teal"
                hint={t('reports.hints.workforceVariable')}
              />
              <MetricCard
                label={t('reports.workforce.avgPay')}
                value={formatMoney(
                  data.workerCount > 0
                    ? Number(data.totalPay) / data.workerCount
                    : 0,
                )}
                icon={Banknote}
                tone="violet"
                hint={t('reports.hints.avgPay')}
              />
            </div>
          </div>

          <div className="space-y-3">
            <SectionHeading>{t('reports.sections.workforceOps')}</SectionHeading>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              <MetricCard
                label={t('reports.workforce.workerCount')}
                value={data.workerCount}
                icon={UsersRound}
                tone="blue"
                hint={t('reports.hints.workerCount')}
              />
              <MetricCard
                label={t('reports.workforce.rolesActive')}
                value={companyStats.roleCount}
                icon={Briefcase}
                tone="teal"
                hint={t('reports.hints.rolesActive')}
              />
              <MetricCard
                label={t('reports.workforce.topEarner')}
                value={companyStats.top?.workerName ?? '—'}
                icon={Award}
                tone="amber"
                sub={
                  companyStats.top
                    ? formatMoney(companyStats.top.earned)
                    : undefined
                }
                hint={t('reports.hints.topEarner')}
              />
              <MetricCard
                label={t('reports.workforce.itemsParticipated')}
                value={companyStats.itemsParticipated}
                icon={Package}
                tone="blue"
                hint={t('reports.hints.workforceItems')}
              />
              <MetricCard
                label={t('reports.workforce.rewash')}
                value={
                  companyStats.avgRewash != null
                    ? fmtPct(companyStats.avgRewash.toFixed(1))
                    : t('reports.hints.na')
                }
                icon={RotateCcw}
                tone="violet"
                hint={t('reports.hints.rewashRate')}
              />
              <MetricCard
                label={t('reports.workforce.compareTrips')}
                value={companyStats.trips}
                icon={Truck}
                tone="teal"
                hint={t('reports.hints.workforceTrips')}
              />
              <MetricCard
                label={t('reports.workforce.byRole')}
                value={rolesWithData.length}
                icon={Layers}
                tone="default"
                sub={rolesWithData
                  .slice(0, 3)
                  .map((r) => roles[r] ?? r)
                  .join(', ')}
                hint={t('reports.hints.rolesActive')}
              />
              <MetricCard
                label={t('nav.employeeAccounts')}
                value={data.workerCount}
                icon={HandCoins}
                tone="green"
                to="/payroll/accounts"
                sub={t('reports.workforce.openAccounts')}
                hint={t('reports.hints.workforceAccounts')}
              />
            </div>
          </div>

          {rolesWithData.length === 0 ? (
            <Card>
              <CardContent className="py-10 text-center text-sm text-muted-foreground">
                {t('reports.empty')}
              </CardContent>
            </Card>
          ) : (
            <div className="space-y-3">
              <SectionHeading>{t('reports.workforce.byRole')}</SectionHeading>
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
  summary,
}: {
  role: WorkforceRow['role'];
  rows: WorkforceRow[];
  summary: WorkforceRoleSummaries;
}) {
  const { t } = useTranslation();

  const isProduction = role === 'washer' || role === 'packager';
  const isDriver = role === 'driver';
  const isOperator = role === 'operator';
  const isCashier = role === 'cashier';
  const participateLabel =
    role === 'washer'
      ? t('reports.workforce.itemsParticipatedWasher')
      : role === 'packager'
        ? t('reports.workforce.itemsParticipatedPackager')
        : t('reports.workforce.itemsParticipated');

  const ranked = useMemo((): RankRow[] => {
    const mapped = rows.map((r) => {
      let primary = 0;
      let primaryLabel = '';
      let secondary: number | null = null;
      let secondaryLabel = '';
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
        secondaryLabel = '—';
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
        vsAvg: 0,
      };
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
      vsAvg: r.primary - avg,
    }));
  }, [rows, isProduction, isDriver, isOperator, isCashier]);

  const primaryCol = isProduction
    ? participateLabel
    : isDriver
      ? t('reports.workforce.compareTrips')
      : isOperator
        ? t('reports.workforce.compareOrders')
        : isCashier
          ? t('reports.workforce.comparePayments')
          : t('reports.workforce.pay');

  const secondaryCol = isProduction
    ? t('reports.workforce.rewash')
    : isDriver
      ? t('reports.workforce.cashCollected')
      : isOperator
        ? t('reports.workforce.cancelRate')
        : isCashier
          ? t('reports.workforce.amount')
          : null;

  const chartPrimary = ranked.map((r) => ({
    label: r.workerName,
    value: r.primary,
  }));

  const chartSecondary = ranked
    .filter((r) => r.secondary != null)
    .map((r) => ({
      label: r.workerName,
      value: r.secondary as number,
      colorVar: isProduction || isOperator ? 'var(--c6)' : undefined,
    }))
    .sort((a, b) => b.value - a.value);

  const primarySubtitle = isProduction
    ? t('reports.workforce.compareParticipateSub')
    : isDriver
      ? t('reports.workforce.compareTripsSub')
      : isOperator
        ? t('reports.workforce.compareOrdersSub')
        : isCashier
          ? t('reports.workforce.comparePaymentsSub')
          : t('reports.workforce.comparePaySub');

  const secondaryTitle = isProduction
    ? t('reports.workforce.compareRewash')
    : isDriver
      ? t('reports.workforce.compareCash')
      : isOperator
        ? t('reports.workforce.compareCancel')
        : t('reports.workforce.comparePay');

  const secondarySubtitle = isProduction
    ? t('reports.workforce.compareRewashSub')
    : isDriver
      ? t('reports.workforce.compareCashSub')
      : isOperator
        ? t('reports.workforce.compareCancelSub')
        : t('reports.workforce.comparePaySub');

  const primaryFormat = (n: number) =>
    isCashier || isDriver || isOperator || isProduction
      ? String(Math.round(n * 10) / 10)
      : formatMoney(n);

  const secondaryFormat = (n: number) =>
    isProduction || isOperator
      ? fmtPct(n.toFixed(1))
      : formatMoney(n);

  const showCharts = ranked.length >= 2;

  return (
    <div className="space-y-5">
      {role === 'washer' && (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <MetricCard
            label={t('reports.workforce.pay')}
            value={formatMoney(summary.washer.totalPay)}
            icon={Wallet}
            tone="green"
            hint={t('reports.workforce.hintPay')}
          />
          <MetricCard
            label={t('reports.workforce.itemsParticipatedWasher')}
            value={summary.washer.itemsParticipated}
            icon={PackageCheck}
            tone="blue"
            sub={t('reports.workforce.workShareSub', {
              share: summary.washer.workShare,
            })}
            hint={t('reports.workforce.hintItemsParticipated')}
          />
          <MetricCard
            label={t('reports.workforce.rewash')}
            value={fmtPct(summary.washer.avgRewashRate)}
            icon={RotateCcw}
            tone="violet"
            hint={t('reports.workforce.hintRewash')}
          />
          <MetricCard
            label={t('reports.workforce.measureSqm')}
            value={Number(summary.washer.measureSqm).toLocaleString()}
            icon={Ruler}
            tone="teal"
            hint={t('reports.workforce.hintMeasureSqm')}
          />
          <MetricCard
            label={t('reports.workforce.measureKg')}
            value={Number(summary.washer.measureKg).toLocaleString()}
            icon={Scale}
            tone="teal"
            hint={t('reports.workforce.hintMeasureKg')}
          />
          <MetricCard
            label={t('reports.workforce.workerCount')}
            value={summary.washer.workerCount}
            icon={UsersRound}
            tone="blue"
            hint={t('reports.hints.workerCount')}
          />
        </div>
      )}

      {role === 'packager' && (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <MetricCard
            label={t('reports.workforce.pay')}
            value={formatMoney(summary.packager.totalPay)}
            icon={Wallet}
            tone="green"
            hint={t('reports.workforce.hintPay')}
          />
          <MetricCard
            label={t('reports.workforce.itemsParticipatedPackager')}
            value={summary.packager.itemsParticipated}
            icon={Package}
            tone="blue"
            sub={t('reports.workforce.workShareSub', {
              share: summary.packager.workShare,
            })}
            hint={t('reports.workforce.hintItemsParticipated')}
          />
          <MetricCard
            label={t('reports.workforce.rewash')}
            value={fmtPct(summary.packager.avgRewashRate)}
            icon={RotateCcw}
            tone="violet"
            hint={t('reports.workforce.hintRewash')}
          />
          <MetricCard
            label={t('reports.workforce.ordersStored')}
            value={summary.packager.ordersStored}
            icon={Archive}
            tone="amber"
            hint={t('reports.workforce.hintStored')}
          />
          <MetricCard
            label={t('reports.workforce.measureSqm')}
            value={Number(summary.packager.measureSqm).toLocaleString()}
            icon={Ruler}
            tone="teal"
            hint={t('reports.workforce.hintMeasureSqm')}
          />
          <MetricCard
            label={t('reports.workforce.measureKg')}
            value={Number(summary.packager.measureKg).toLocaleString()}
            icon={Scale}
            tone="teal"
            hint={t('reports.workforce.hintMeasureKg')}
          />
        </div>
      )}

      {role === 'driver' && (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <MetricCard
            label={t('dashboard.myStats.pickups')}
            value={summary.driver.pickups}
            icon={PackageCheck}
            tone="blue"
            hint={t('reports.workforce.hintPickups')}
          />
          <MetricCard
            label={t('dashboard.myStats.deliveries')}
            value={summary.driver.deliveries}
            icon={PackageOpen}
            tone="teal"
            hint={t('reports.workforce.hintDeliveries')}
          />
          <MetricCard
            label={t('reports.orders.onTimeRate')}
            value={
              summary.driver.onTimeRate != null
                ? fmtPct(summary.driver.onTimeRate)
                : t('reports.hints.na')
            }
            icon={Timer}
            tone="green"
            hint={t('reports.hints.onTimeRate')}
          />
          <MetricCard
            label={t('reports.workforce.cashCollected')}
            value={formatMoney(summary.driver.cashCollected)}
            icon={Banknote}
            tone="violet"
            hint={t('reports.workforce.hintCash')}
          />
          <MetricCard
            label={t('reports.workforce.revenueDelivered')}
            value={formatMoney(summary.driver.revenueDelivered)}
            icon={Receipt}
            tone="teal"
            hint={t('reports.workforce.hintRevenueDelivered')}
          />
          <MetricCard
            label={t('reports.workforce.pay')}
            value={formatMoney(summary.driver.totalPay)}
            icon={Wallet}
            tone="green"
            hint={t('reports.workforce.hintPay')}
          />
        </div>
      )}

      {role === 'operator' && (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <MetricCard
            label={t('reports.workforce.compareOrders')}
            value={summary.operator.ordersCreated}
            icon={ShoppingBag}
            tone="blue"
            hint={t('reports.workforce.hintOrders')}
          />
          <MetricCard
            label={t('reports.workforce.cancelRate')}
            value={fmtPct(summary.operator.cancelRate)}
            icon={XCircle}
            tone="red"
            hint={t('reports.workforce.hintCancel')}
          />
          <MetricCard
            label={t('reports.workforce.revenueGenerated')}
            value={formatMoney(summary.operator.revenue)}
            icon={Receipt}
            tone="teal"
            hint={t('reports.workforce.hintRevenue')}
          />
          <MetricCard
            label={t('reports.workforce.pay')}
            value={formatMoney(summary.operator.totalPay)}
            icon={Wallet}
            tone="green"
            hint={t('reports.workforce.hintPay')}
          />
        </div>
      )}

      {role === 'cashier' && (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <MetricCard
            label={t('reports.workforce.paymentsRecorded')}
            value={summary.cashier.paymentsRecorded}
            icon={Receipt}
            tone="blue"
            hint={t('reports.workforce.hintPayments')}
          />
          <MetricCard
            label={t('reports.workforce.amount')}
            value={formatMoney(summary.cashier.amount)}
            icon={Banknote}
            tone="green"
            hint={t('reports.workforce.hintAmount')}
          />
          <MetricCard
            label={t('reports.workforce.pay')}
            value={formatMoney(summary.cashier.totalPay)}
            icon={HandCoins}
            tone="teal"
            hint={t('reports.workforce.hintPay')}
          />
        </div>
      )}

      {role === 'company_admin' && (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <MetricCard
            label={t('reports.workforce.pay')}
            value={formatMoney(rows.reduce((s, r) => s + Number(r.earned), 0))}
            icon={Wallet}
            tone="green"
            hint={t('reports.workforce.hintPay')}
          />
          <MetricCard
            label={t('reports.workforce.workerCount')}
            value={rows.length}
            icon={UsersRound}
            tone="blue"
            hint={t('reports.hints.workerCount')}
          />
          <MetricCard
            label={t('reports.workforce.avgPay')}
            value={formatMoney(
              rows.length > 0
                ? rows.reduce((s, r) => s + Number(r.earned), 0) / rows.length
                : 0,
            )}
            icon={Wallet}
            tone="teal"
            hint={t('reports.hints.avgPay')}
          />
        </div>
      )}

      {/* Reyting — asosiy solishtirish */}
      <div className="space-y-3">
        <div>
          <SectionHeading>
            <span className="inline-flex items-center gap-2">
              <GitCompare className="size-4" />
              {t('reports.workforce.compareTitle')}
            </span>
          </SectionHeading>
          <p className="mt-1 text-sm text-muted-foreground">
            {t('reports.workforce.compareIntro')}
          </p>
        </div>

        <Card>
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-12">{t('reports.workforce.rank')}</TableHead>
                    <TableHead>{t('reports.workforce.worker')}</TableHead>
                    <TableHead className="text-right">{primaryCol}</TableHead>
                    {isProduction && (
                      <TableHead className="text-right">
                        {t('reports.workforce.workShare')}
                      </TableHead>
                    )}
                    {ranked.length >= 2 && (
                      <TableHead className="text-right">
                        {t('reports.workforce.teamShare')}
                      </TableHead>
                    )}
                    {ranked.length >= 2 && (
                      <TableHead className="text-right">
                        {t('reports.workforce.vsAvg')}
                      </TableHead>
                    )}
                    {secondaryCol && (
                      <TableHead className="text-right">{secondaryCol}</TableHead>
                    )}
                    {isProduction && (
                      <TableHead className="text-right">
                        {t('reports.workforce.payPerUnit')}
                      </TableHead>
                    )}
                    <TableHead className="text-right">
                      {t('reports.workforce.pay')}
                    </TableHead>
                    <TableHead className="w-8" />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {ranked.map((r, i) => (
                    <TableRow key={r.workerId}>
                      <TableCell className="tabular-nums text-muted-foreground">
                        {i + 1}
                      </TableCell>
                      <TableCell className="font-medium">
                        <Link
                          to={`/reports/workforce/${r.workerId}`}
                          className="hover:text-primary hover:underline"
                        >
                          {r.workerName}
                        </Link>
                      </TableCell>
                      <TableCell className="text-right font-semibold tabular-nums">
                        {r.primaryLabel}
                      </TableCell>
                      {isProduction && (
                        <TableCell className="text-right tabular-nums text-muted-foreground">
                          {r.workShare != null
                            ? Number.isInteger(r.workShare)
                              ? String(r.workShare)
                              : r.workShare.toFixed(2)
                            : '—'}
                        </TableCell>
                      )}
                      {ranked.length >= 2 && (
                        <TableCell className="text-right tabular-nums text-muted-foreground">
                          {r.share != null ? fmtPct(r.share.toFixed(1)) : '—'}
                        </TableCell>
                      )}
                      {ranked.length >= 2 && (
                        <TableCell
                          className={cn(
                            'text-right tabular-nums',
                            r.vsAvg > 0.05 && 'text-emerald-600 dark:text-emerald-400',
                            r.vsAvg < -0.05 && 'text-rose-600 dark:text-rose-400',
                          )}
                        >
                          {fmtDelta(r.vsAvg, !isProduction && !isDriver && !isOperator && !isCashier)}
                        </TableCell>
                      )}
                      {secondaryCol && (
                        <TableCell className="text-right tabular-nums text-muted-foreground">
                          {r.secondaryLabel}
                        </TableCell>
                      )}
                      {isProduction && (
                        <TableCell className="text-right tabular-nums text-muted-foreground">
                          {r.payPerUnit != null
                            ? formatMoney(r.payPerUnit)
                            : '—'}
                        </TableCell>
                      )}
                      <TableCell className="text-right font-semibold tabular-nums">
                        {formatMoney(r.pay)}
                      </TableCell>
                      <TableCell>
                        <Link to={`/reports/workforce/${r.workerId}`}>
                          <ChevronRight className="size-4 text-muted-foreground" />
                        </Link>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>

        {showCharts && (
          <div className="grid gap-4 lg:grid-cols-2">
            <ChartCard
              title={
                isProduction
                  ? t('reports.workforce.compareParticipate')
                  : isDriver
                    ? t('reports.workforce.compareTrips')
                    : isOperator
                      ? t('reports.workforce.compareOrders')
                      : isCashier
                        ? t('reports.workforce.comparePayments')
                        : t('reports.workforce.comparePay')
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
                <ChartEmpty label={t('reports.empty')} />
              )}
            </ChartCard>
            <ChartCard title={secondaryTitle} subtitle={secondarySubtitle}>
              {chartSecondary.some((p) => p.value > 0) ? (
                <HBarChart
                  items={chartSecondary}
                  formatValue={secondaryFormat}
                  maxRows={10}
                />
              ) : (
                <ChartEmpty label={t('reports.empty')} />
              )}
            </ChartCard>
          </div>
        )}
      </div>
    </div>
  );
}
