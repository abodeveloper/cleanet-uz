import { Activity, ChevronRight, Phone, type LucideIcon } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useTranslation } from '@/i18n';
import { formatDurationMinutes } from '@/lib/stage-duration';
import { cn } from '@/lib/utils';
import { myTodoSince, requestDisplayName, useMyTodo } from '@/modules/order-requests';
import { useMyLeadResults } from '@/modules/reports';
import { SectionHeading } from './SectionHeading';

const K = 'myLeads.today';
const TODAY = { period: 'today', dateFrom: '', dateTo: '' };
const MONTH = { period: 'thisMonth', dateFrom: '', dateTo: '' };

/**
 * «Bugungi ishim» — operator bosh sahifasida o'zi haqida (egasi, 2026-12-23):
 * ilgari u yerda faqat korxona sonlari va haqi turardi.
 */
export function MyLeadsTodayCard() {
  const { t } = useTranslation();
  const today = useMyLeadResults(TODAY).data?.kpi;
  const month = useMyLeadResults(MONTH).data?.kpi;
  const { rows, now, isLoading, unownedWaiting } = useMyTodo();
  const waiting = rows.filter((r) => r.kind !== 'later');
  // O'zida ish yo'q, lekin hech kim olmagan mijoz kutyapti — «kutayotgan mijoz
  // yo'q» deyish menyudagi songa zid edi (2026-12-23).
  const free = !isLoading && !waiting.length && unownedWaiting > 0;
  const oldest = waiting[0];
  const since = oldest ? myTodoSince(oldest) : null;
  const facts = [
    { key: 'took', value: today ? t('myLeads.count', { count: today.took }) : '—' },
    { key: 'converted', value: today ? t('myLeads.count', { count: today.converted }) : '—' },
    {
      key: 'reply',
      value: today?.medianFirstContactMin == null ? '—' : formatDurationMinutes(today.medianFirstContactMin, t),
    },
  ];
  return (
    <section className="space-y-3">
      <SectionHeading>{t(`${K}.title`)}</SectionHeading>
      <div className="overflow-hidden rounded-xl bg-card shadow-[var(--shadow-card)]">
        <dl className="grid grid-cols-3 divide-x divide-divider">
          {facts.map((f) => (
            <div key={f.key} className="flex min-w-0 flex-col px-3 py-3.5 sm:px-5">
              <dd className="break-words text-lg font-bold leading-tight tracking-tight tabular-nums sm:text-2xl">{f.value}</dd>
              <dt className="mt-1 break-words text-[13px] leading-snug text-muted-foreground">{t(`${K}.${f.key}`)}</dt>
            </div>
          ))}
        </dl>
        <div className="grid divide-divider border-t border-divider max-lg:divide-y lg:grid-cols-2 lg:divide-x">
          <RowLink
            to={free ? '/order-requests' : '/my-work'}
            icon={Phone}
            urgent={waiting.length > 0 || free}
            title={
              isLoading
                ? t('common.loadingData')
                : waiting.length
                  ? t(`${K}.waiting`, { count: waiting.length })
                  : free
                    ? t(`${K}.free`, { count: unownedWaiting })
                    : t(`${K}.nobody`)
            }
            text={
              oldest && since
                ? t(`${K}.oldest`, {
                    name: requestDisplayName(oldest.item, t),
                    time: formatDurationMinutes(Math.max(1, Math.round((now - new Date(since).getTime()) / 60_000)), t),
                  })
                : free
                  ? t(`${K}.freeHint`)
                  : null
            }
          />
          <RowLink
            to="/my-work"
            icon={Activity}
            title={t('nav.myWork')}
            text={
              month?.contacted
                ? t(`${K}.month`, { contacted: month.contacted, converted: month.converted })
                : month
                  ? t(`${K}.monthEmpty`)
                  : null
            }
          />
        </div>
      </div>
    </section>
  );
}

function RowLink({
  to,
  icon: Icon,
  title,
  text,
  urgent = false,
}: {
  to: string;
  icon: LucideIcon;
  title: string;
  text: string | null;
  urgent?: boolean;
}) {
  return (
    <Link to={to} className="flex items-center gap-3.5 px-4 py-3.5 transition-colors hover:bg-muted/40 sm:px-5">
      <span
        className={cn(
          'flex size-10 shrink-0 items-center justify-center rounded-lg',
          urgent ? 'bg-red-500/10 text-red-700 dark:text-red-400' : 'bg-muted text-muted-foreground',
        )}
      >
        <Icon className="size-[18px]" aria-hidden />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block break-words font-semibold leading-snug">{title}</span>
        {text ? <span className="mt-0.5 block break-words text-sm leading-snug text-muted-foreground">{text}</span> : null}
      </span>
      <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
    </Link>
  );
}
