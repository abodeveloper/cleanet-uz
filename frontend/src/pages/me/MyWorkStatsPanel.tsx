import { useState } from 'react';
import { LoadingState } from '@/components/common';
import {
  DateRangeFilter,
  type DateRangeValue,
} from '@/components/common/DateRangeFilter';
import { WorkerDetailStats } from '@/components/reports';
import { useMyWorkforceDetail } from '@/modules/reports';

/**
 * «Natijalarim → Statistika» — ish natijasi (sifat, xizmatlar, buyurtmalar),
 * admin xodim sahifasidagi bilan bir xil kontent, lekin PULSIZ
 * (`withPay={false}`): pul «Hisobim» da.
 */
export function MyWorkStatsPanel() {
  const [range, setRange] = useState<DateRangeValue>({
    period: 'thisMonth',
    dateFrom: '',
    dateTo: '',
  });
  const workforce = useMyWorkforceDetail(range);
  const data = workforce.data;

  return (
    <div className="space-y-5">
      <div className="flex justify-end">
        <DateRangeFilter value={range} onChange={setRange} variant="solid" />
      </div>
      {workforce.isLoading || !data ? (
        <LoadingState />
      ) : (
        <WorkerDetailStats data={data} range={range} workerId="me" withPay={false} />
      )}
    </div>
  );
}
