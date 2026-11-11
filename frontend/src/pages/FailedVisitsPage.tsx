import { useState } from 'react';
import { UserX } from 'lucide-react';
import { EmptyState, LoadingState, PageHeader } from '@/components/common';
import { useTranslation } from '@/i18n';
import { useLogisticsOps, type LogisticsOrderCard } from '@/modules/operations';
import { AssignDriverDialog } from './operations/logistics/AssignDriverDialog';
import { FailedVisitsCard } from './operations/logistics/FailedVisitsCard';

/** «Bajarilmagan ishlar» — mijoz topilmagan olib kelishlar, hal bo'lguncha shu yerda. */
export function FailedVisitsPage() {
  const { t } = useTranslation();
  const { data, isLoading } = useLogisticsOps();
  const [assignTarget, setAssignTarget] = useState<LogisticsOrderCard | null>(null);
  const rows = data?.failedVisits ?? [];
  return (
    <div className="space-y-6">
      <PageHeader
        title={t('nav.failedVisits')}
        description={t('operations.logistics.failedVisits.description')}
        icon={UserX}
      />
      {isLoading ? (
        <LoadingState label={t('common.loading')} />
      ) : rows.length === 0 ? (
        <EmptyState title={t('operations.logistics.failedVisits.empty')} />
      ) : (
        <FailedVisitsCard rows={rows} onAssign={setAssignTarget} />
      )}
      <AssignDriverDialog
        target={assignTarget}
        drivers={data?.drivers ?? []}
        now={Date.now()}
        onClose={() => setAssignTarget(null)}
      />
    </div>
  );
}
