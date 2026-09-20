import { useState } from 'react';
import { useParams, useSearchParams, Link } from 'react-router-dom';
import { ArrowLeft, UserCircle, HandCoins, UserCog } from 'lucide-react';
import { PageHeader, LoadingState } from '@/components/common';
import {
  DateRangeFilter,
  type DateRangeValue,
} from '@/components/common/DateRangeFilter';
import { Button } from '@/components/ui/button';
import { useWorkforceDetail } from '@/modules/reports';
import { useTranslation } from '@/i18n';
import { useLabels } from '@/i18n/useLabels';
import { canAccessFinance, canManageUsers } from '@/lib/role-access';
import { useAuthStore } from '@/stores/auth-store';
import { WorkerDetailStats } from '@/components/reports';

export function ReportsWorkerDetailPage() {
  const { t } = useTranslation();
  const { roles } = useLabels();
  const role = useAuthStore((s) => s.user?.role);
  const canOpenPayrollAccount = canAccessFinance(role);
  const canOpenUserProfile = canManageUsers(role);
  const { workerId } = useParams<{ workerId: string }>();
  // Davr URL'dan ham kelishi mumkin: ish haqi oynasidan «Ish statistikasi»
  // bosilganda AYNAN yopilayotgan davr ochilsin. Ilgari hisobot doim
  // «shu oy» bilan ochilar, odam davrni qo'lda qidirib topishi kerak edi.
  const [searchParams] = useSearchParams();
  const [range, setRange] = useState<DateRangeValue>(() => {
    const from = searchParams.get('from') ?? '';
    const to = searchParams.get('to') ?? '';
    if (from && to) {
      return { period: 'custom', dateFrom: from, dateTo: to };
    }
    return { period: 'thisMonth', dateFrom: '', dateTo: '' };
  });
  const { data, isLoading } = useWorkforceDetail(workerId, range);

  return (
    <div>
      <PageHeader
        title={data?.workerName ?? t('reports.workforce.worker')}
        description={
          data?.role
            ? roles[data.role]
            : t('reports.workforce.detailDescription')
        }
        icon={UserCircle}
        action={
          <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:flex-wrap sm:items-center">
            <DateRangeFilter value={range} onChange={setRange} variant="solid" />
            {workerId && canOpenUserProfile ? (
              <Button variant="outline" className="w-full sm:w-auto" asChild>
                <Link to={`/users/${workerId}`}>
                  <UserCog className="size-4" />
                  {t('reports.workforce.openUserProfile')}
                </Link>
              </Button>
            ) : null}
            {workerId && canOpenPayrollAccount ? (
              <Button variant="outline" className="w-full sm:w-auto" asChild>
                <Link to={`/payroll/accounts/${workerId}`}>
                  <HandCoins className="size-4" />
                  {t('payBreakdown.openAccount')}
                </Link>
              </Button>
            ) : null}
            <Button variant="outline" className="w-full sm:w-auto" asChild>
              <Link to="/reports/workforce">
                <ArrowLeft className="size-4" />
                {t('common.actions.back')}
              </Link>
            </Button>
          </div>
        }
      />
      {isLoading || !data || !workerId ? (
        <LoadingState />
      ) : (
        <WorkerDetailStats data={data} range={range} workerId={workerId} />
      )}
    </div>
  );
}
