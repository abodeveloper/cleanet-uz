import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Activity, CalendarDays } from 'lucide-react';
import {
  LoadingState,
  segmentTabsList,
  segmentTabsShell,
  segmentTabsTrigger,
} from '@/components/common';
import {
  DateRangeFilter,
  type DateRangeValue,
} from '@/components/common/DateRangeFilter';
import { WorkerActivityDaysCard } from '@/components/payroll/WorkerActivityDaysCard';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useUrlTabs } from '@/hooks/useUrlTabs';
import { useTranslation } from '@/i18n';
import { cn } from '@/lib/utils';
import { useWorkforceDetail } from '@/modules/reports';
import { WorkerDetailStats } from './WorkerDetailStats';

const RESULT_VIEWS = ['stats', 'days'] as const;
type ResultView = (typeof RESULT_VIEWS)[number];

/**
 * Xodim kartasining «Natijalar» tabi (`/users/:id?tab=results`) — xodimning
 * o'z «Natijalarim» sahifasi bilan bir xil savol: «qanday ishlayapti?».
 * Ikki bo'lim: statistika (sifat, xizmatlar, buyurtmalar) va ishlangan
 * kunlar. PUL bu yerda YO'Q (`withPay={false}`) — u «Hisob» tabida; ilgari
 * statistika alohida sahifa edi (`/reports/workforce/:id`) va pulni hisob
 * bilan ikkinchi marta ko'rsatardi.
 */
export function WorkerResultsPanel({
  workerId,
  withWorkDays = true,
}: {
  workerId: string;
  /** Rahbarda «Ish kunlari» yo'q: unga maosh va ish kuni yuritilmaydi. */
  withWorkDays?: boolean;
}) {
  const { t } = useTranslation();
  const [urlView, setView] = useUrlTabs<ResultView>('view', RESULT_VIEWS, 'stats');
  const view: ResultView = withWorkDays ? urlView : 'stats';
  // Davr URL'dan ham kelishi mumkin (`?from=&to=`) — ish haqi oynasidan
  // «Ish statistikasi» bosilganda aynan o'sha davr ochilsin.
  const [params] = useSearchParams();
  const [range, setRange] = useState<DateRangeValue>(() => {
    const from = params.get('from') ?? '';
    const to = params.get('to') ?? '';
    return from && to
      ? { period: 'custom', dateFrom: from, dateTo: to }
      : { period: 'thisMonth', dateFrom: '', dateTo: '' };
  });
  const { data, isLoading } = useWorkforceDetail(view === 'stats' ? workerId : undefined, range);

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <Tabs value={view} onValueChange={(v) => setView(v as ResultView)}>
          <div className={segmentTabsShell}>
            <TabsList className={cn(segmentTabsList, 'flex-row')}>
              <TabsTrigger value="stats" className={segmentTabsTrigger}>
                <Activity className="size-4 shrink-0 opacity-70" />
                {t('users.results.stats')}
              </TabsTrigger>
              {withWorkDays ? (
                <TabsTrigger value="days" className={segmentTabsTrigger}>
                  <CalendarDays className="size-4 shrink-0 opacity-70" />
                  {t('users.results.days')}
                </TabsTrigger>
              ) : null}
            </TabsList>
          </div>
        </Tabs>
        {view === 'stats' ? (
          <DateRangeFilter value={range} onChange={setRange} variant="solid" />
        ) : null}
      </div>

      {view === 'days' ? (
        <WorkerActivityDaysCard workerId={workerId} />
      ) : isLoading || !data ? (
        <LoadingState kind="data" />
      ) : (
        <WorkerDetailStats data={data} range={range} workerId={workerId} withPay={false} />
      )}
    </div>
  );
}
