import { useState } from 'react';
import { LoadingState } from '@/components/common';
import {
  DateRangeFilter,
  type DateRangeValue,
} from '@/components/common/DateRangeFilter';
import { WorkerDetailStats } from '@/components/reports';
import { useMyPayPeriod } from '@/modules/payroll';
import { useMyWorkforceDetail } from '@/modules/reports';

/**
 * «Natijalarim → Statistika» — ish natijasi (sifat, xizmatlar, buyurtmalar),
 * admin xodim sahifasidagi bilan bir xil kontent, lekin PULSIZ
 * (`withPay={false}`): pul «Hisobim» da.
 */
export function MyWorkStatsPanel() {
  // Odatiy davr — korxonaning JORIY TO'LOV DAVRI: haftada to'lansa to'lov
  // haftasi (aniq sanalar bilan), aks holda shu oy. Ilgari har doim kalendar
  // oy edi — haftada haq oladigan xodim «bu hafta qancha ishladim?» degan
  // savolga javobni filtrni qo'lda o'zgartirib topardi. `picked` — odam
  // o'zi tanlagan davr (u ustun).
  const { period } = useMyPayPeriod();
  const [picked, setPicked] = useState<DateRangeValue | null>(null);
  const range: DateRangeValue =
    picked ??
    (period?.kind === 'week'
      ? { period: 'custom', dateFrom: period.from, dateTo: period.to }
      : { period: 'thisMonth', dateFrom: '', dateTo: '' });
  const setRange = setPicked;
  const workforce = useMyWorkforceDetail(range);
  const data = workforce.data;

  return (
    <div className="space-y-5">
      <div className="flex justify-end">
        <DateRangeFilter value={range} onChange={setRange} variant="solid" />
      </div>
      {workforce.isLoading || !data ? (
        <LoadingState kind="data" />
      ) : (
        <WorkerDetailStats data={data} range={range} workerId="me" withPay={false} />
      )}
    </div>
  );
}
