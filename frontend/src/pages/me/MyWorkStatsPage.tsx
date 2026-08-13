import { useState } from 'react';
import { Activity } from 'lucide-react';
import { PageHeader, LoadingState } from '@/components/common';
import {
  DateRangeFilter,
  type DateRangeValue,
} from '@/components/common/DateRangeFilter';
import { WorkerDetailStats } from '@/components/reports';
import { useMyWorkforceDetail } from '@/modules/reports';
import { useTranslation } from '@/i18n';

/** Ish statistikasi — admin xodim detail bilan bir xil kontent. */
export function MyWorkStatsPage() {
  const { t } = useTranslation();
  const [range, setRange] = useState<DateRangeValue>({
    period: 'thisMonth',
    dateFrom: '',
    dateTo: '',
  });

  const workforce = useMyWorkforceDetail(range);
  const data = workforce.data;

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('nav.myStats')}
        description={t('myStats.description')}
        icon={Activity}
        action={
          <DateRangeFilter value={range} onChange={setRange} variant="solid" />
        }
      />
      {workforce.isLoading || !data ? (
        <LoadingState />
      ) : (
        <WorkerDetailStats data={data} range={range} workerId="me" />
      )}
    </div>
  );
}
