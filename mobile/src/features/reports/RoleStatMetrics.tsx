import {
  Activity,
  Banknote,
  CheckCircle2,
  Clock,
  Package,
  Percent,
  RefreshCw,
  ShoppingBag,
  Truck,
  XCircle,
} from 'lucide-react-native';
import type { WorkforceDetail } from '@/modules/reports';
import { formatQualityScore, formatWorkShareCount } from '@/modules/payroll';
import { MetricCard, MetricGrid } from '~/components/ui';
import { useTranslation } from '~/i18n';
import { formatNumber } from '~/lib/format';

/**
 * Statistikaning tepasi — ROLGA mos ko'rsatkichlar (web `WorkerScorecard`
 * bilan bir xil manba: `data.scorecard`). Ilgari mobil hamma rolga sex
 * kartochkalarini chizardi («Bajarilgan ish», «Hajm», «Sifat»): operator va
 * kassir telefonda faqat nollarni ko'rardi, haydovchining umumiy soni esa
 * ish haqi hisobidan (buyurtma yopilgan kun) olinardi.
 *
 * Pul kartochkasi yo'q — pul «Hisobim» / «Hisob» tabida.
 */
export function RoleStatMetrics({ data }: { data: WorkforceDetail }) {
  const { t } = useTranslation();
  const sc = data.scorecard;

  if (sc?.kind === 'driver') {
    return (
      <MetricGrid>
        <MetricCard
          label={t('dashboard.myStats.pickups')}
          value={formatNumber(sc.pickups)}
          icon={Package}
          tone="primary"
        />
        <MetricCard
          label={t('dashboard.myStats.deliveries')}
          value={formatNumber(sc.deliveries)}
          icon={Truck}
        />
        <MetricCard
          label={t('reports.orders.onTimeRate')}
          value={sc.onTimeRate != null ? `${sc.onTimeRate}%` : t('reports.hints.na')}
          icon={Clock}
        />
        <MetricCard
          label={t('reports.workforce.activeDays')}
          value={formatNumber(sc.activeDays)}
          icon={Activity}
        />
      </MetricGrid>
    );
  }

  if (sc?.kind === 'operator') {
    return (
      <MetricGrid>
        <MetricCard
          label={t('reports.orders.created')}
          value={formatNumber(sc.ordersCreated)}
          icon={ShoppingBag}
          tone="primary"
        />
        <MetricCard
          label={t('reports.workforce.cancelRate')}
          value={`${sc.cancelRate}%`}
          icon={XCircle}
        />
        <MetricCard
          label={t('reports.customers.conversion')}
          value={sc.conversionRate != null ? `${sc.conversionRate}%` : t('reports.hints.na')}
          icon={Percent}
        />
        <MetricCard
          label={t('reports.workforce.activeDays')}
          value={formatNumber(sc.activeDays)}
          icon={Activity}
        />
      </MetricGrid>
    );
  }

  if (sc?.kind === 'cashier') {
    return (
      <MetricGrid>
        <MetricCard
          label={t('reports.workforce.paymentsRecorded')}
          value={formatNumber(sc.paymentsRecorded)}
          icon={Banknote}
          tone="primary"
        />
        <MetricCard
          label={t('reports.workforce.confirmed')}
          value={formatNumber(sc.confirmed)}
          icon={CheckCircle2}
        />
      </MetricGrid>
    );
  }

  // Sex ishi (yuvuvchi, qadoqlovchi, joyida yuvuvchi, sexda ishlagan menejer).
  return (
    <MetricGrid>
      <MetricCard
        label={t('dashboard.myStats.doneThisMonth')}
        value={formatWorkShareCount(data.workCount)}
        icon={CheckCircle2}
        tone="primary"
      />
      <MetricCard
        label={t('dashboard.myStats.volume')}
        value={formatNumber(data.totalMeasure ?? 0)}
        icon={Package}
      />
      <MetricCard
        label={t('dashboard.myStats.quality')}
        value={formatQualityScore(data.rewashRate)}
        icon={RefreshCw}
        tone={
          Number(data.rewashRate ?? 0) > 15
            ? 'destructive'
            : Number(data.rewashRate ?? 0) > 5
              ? 'warning'
              : 'success'
        }
      />
      <MetricCard
        label={t('reports.workforce.activeDays')}
        value={formatNumber(data.activeDays ?? 0)}
        icon={Activity}
      />
    </MetricGrid>
  );
}
