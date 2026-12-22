import type { ReactNode } from 'react';
import { useSearchParams } from 'react-router-dom';
import { EmptyState, LoadingState, PageHeader } from '@/components/common';
import { Button } from '@/components/ui/button';
import { useTranslation } from '@/i18n';
import { formatDayRange } from '@/lib/format-date';
import { useWorkshopWeek, weekVerdict } from '@/modules/operations';
import { noonOf } from '../day-key';
import { FlowCard } from './FlowCard';
import { LateReasonsCard } from './LateReasonsCard';
import { LinesAnalysis } from './LinesAnalysis';
import { OnTimeCard } from './OnTimeCard';
import { WeekSwitcher } from './WeekSwitcher';

/**
 * «Umumiy → Tahlil» (maket `2026-12-23-tsex-tahlil`): tepada hafta yakuni,
 * pastda isboti. Faqat rahbar va menejer (`GET operations/workshop/week`).
 */
export function WeekAnalysis({ tabs }: { tabs: ReactNode }) {
  const { t, locale } = useTranslation();
  const [params, setParams] = useSearchParams();
  const { data, isError, refetch } = useWorkshopWeek(params.get('week'));
  const go = (week: string | null) =>
    week
      ? () =>
          setParams(
            (prev) => {
              const next = new URLSearchParams(prev);
              next.set('week', week);
              return next;
            },
            { replace: true },
          )
      : null;

  const range = data ? formatDayRange(noonOf(data.week), noonOf(data.to), locale) : '';
  const name = data?.current ? t('workshopWeek.current') : data?.last ? t('workshopWeek.last') : null;
  const verdict = data ? weekVerdict(data, name ?? t('workshopWeek.inWeek', { range }), t) : null;
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        {tabs}
        {data ? (
          <WeekSwitcher
            label={name ? t('workshopWeek.named', { name, range }) : range}
            onPrev={go(data.prev)}
            onNext={go(data.next)}
          />
        ) : null}
      </div>
      {data && verdict ? (
        <>
          <PageHeader title={verdict.title} description={verdict.text || undefined} />
          <FlowCard data={data} />
          <div className="grid items-start gap-6 lg:grid-cols-[340px_minmax(0,1fr)] lg:gap-4">
            <OnTimeCard weeks={data.onTime} />
            <LateReasonsCard data={data} />
          </div>
          <LinesAnalysis lines={data.lines} />
        </>
      ) : isError ? (
        <EmptyState
          title={t('workshopWeek.loadError')}
          action={<Button onClick={() => void refetch()}>{t('readiness.retry')}</Button>}
        />
      ) : (
        <LoadingState />
      )}
    </div>
  );
}
