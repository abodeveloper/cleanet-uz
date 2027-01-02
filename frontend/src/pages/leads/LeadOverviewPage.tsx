import { ChevronRight, MessageSquareText } from 'lucide-react';
import { useDeclineReasons } from '@/modules/order-requests/hooks/useDeclineReasons';
import { Link } from 'react-router-dom';
import { StaffGuideButton } from '@/components/guide/StaffGuideButton';
import { EmptyState, LoadingState, PageHeader } from '@/components/common';
import { AssignManyMenu } from '@/components/order-requests/AssignRequestMenu';
import { LeadTeamTable } from '@/components/order-requests/LeadTeamTable';
import { Button } from '@/components/ui/button';
import { useNow } from '@/hooks/useNow';
import { useFormatDate, useTranslation } from '@/i18n';
import { formatDurationMinutes } from '@/lib/stage-duration';
import { useManagerAccess } from '@/lib/use-manager-access';
import { formatNumber } from '@/lib/utils';
import { leadDecisions, useInboxTeam, type InboxTeam } from '@/modules/order-requests';
import { useLeadResultsReport, type LeadResultsReport } from '@/modules/reports';
import { lowerFirst } from '@/modules/text/join-text';
import { AttentionList } from '../workshop/AttentionList';

const K = 'orderRequests.overview';
const TODAY = { period: 'today', dateFrom: '', dateTo: '' };

/**
 * «Murojaatlar → Umumiy holat» (rahbar, menejer; maket
 * `2026-12-26-murojaatlar-tuzilish.html`, 1-ekran). Bitta savol: hozir kimga javob
 * kerak va men nima qilaman. Tepadan pastga: xulosa, qaror kerak bo'lganlari, kimda
 * qancha, bugungi natija. Suhbatlashish — `OrderRequestsPage`: nazorat bilan ish
 * bitta tab qatorida turganda ikkisi ham topilmasdi (egasi, 2026-12-26).
 */
export function LeadOverviewPage() {
  const { t } = useTranslation();
  const { formatDateTime } = useFormatDate();
  const now = useNow();
  const { customers: canAssign } = useManagerAccess();
  const { data: team, isError, refetch } = useInboxTeam(true);
  const { data: results } = useLeadResultsReport(TODAY);
  if (!team) {
    return (
      <>
        <PageHeader title={t('nav.leadOverview')} />
        {isError ? (
          <EmptyState title={t(`${K}.loadError`)} action={<Button onClick={() => void refetch()}>{t('readiness.retry')}</Button>} />
        ) : (
          <LoadingState />
        )}
      </>
    );
  }
  const verdict = overviewVerdict(team, now, t);
  const rows = leadDecisions(team, now, { canAssign, date: (iso) => lowerFirst(formatDateTime(iso)) }, t);
  const today = results
    ? new Map(results.operators.map((o) => [o.id, { took: o.took, converted: o.converted }]))
    : null;
  return (
    <div className="space-y-6">
      <PageHeader
        title={verdict.title}
        description={verdict.text}
        help={(compact) => <StaffGuideButton now={{ manager: 'leads' }} compact={compact} />}
      />
      {/* Telefonda suhbatlar menyuning ichida qoladi — bu yerdan bir bosishda. */}
      <Button asChild className="h-11 w-full sm:hidden">
        <Link to="/order-requests">
          <MessageSquareText aria-hidden />
          {t(`${K}.openChats`)}
        </Link>
      </Button>
      <AttentionList
        rows={rows}
        title={t(`${K}.decisions`)}
        none={t(`${K}.noDecisions`)}
        renderAction={({ action }) =>
          'to' in action ? (
            <Button asChild variant="outline" className="max-sm:w-full">
              <Link to={action.to}>{action.label}</Link>
            </Button>
          ) : (
            <AssignManyMenu
              ids={action.assign}
              label={action.label}
              exclude={action.owner}
              variant="outline"
              className="max-sm:w-full"
            />
          )
        }
      />
      <LeadTeamTable team={team} today={today} now={now} />
      {results ? <TodayStrip data={results} /> : null}
    </div>
  );
}

/** Sarlavhaning o'zi javob: nechta mijozga javob kerak, eng uzog'i qancha kutdi. */
function overviewVerdict(
  team: InboxTeam,
  now: number,
  t: (k: string, p?: Record<string, string | number>) => string,
): { title: string; text: string } {
  const lines = [team.unassigned, ...team.members];
  const sum = (pick: (l: InboxTeam['unassigned']) => number) => lines.reduce((n, l) => n + pick(l), 0);
  const waiting = sum((l) => l.waiting);
  const due = sum((l) => l.dueOverdue);
  const open = sum((l) => l.open);
  if (!waiting && !due) {
    return {
      title: t(`${K}.verdict.clear`),
      text: open ? t(`${K}.verdict.open`, { count: open }) : t(`${K}.verdict.empty`),
    };
  }
  const oldest = lines.map((l) => l.oldestWaitingSince).filter((x): x is string => !!x).sort()[0];
  return {
    title: t(`${K}.verdict.title`, { count: waiting + due }),
    text: [
      waiting && due
        ? t(`${K}.verdict.both`, { waiting, due })
        : due
          ? t(`${K}.verdict.due`)
          : null,
      oldest
        ? t(`${K}.verdict.oldest`, {
            time: formatDurationMinutes(Math.max(1, Math.round((now - Date.parse(oldest)) / 60_000)), t),
          })
        : null,
    ]
      .filter(Boolean)
      .join(' '),
  };
}

/** Bugungi natija — hisobotning «Bugun» davridagi sonlarning o'zi, kechagi shu payt bilan. */
function TodayStrip({ data }: { data: LeadResultsReport }) {
  const { t } = useTranslation();
  const { name: reasonName } = useDeclineReasons();
  const { summary: s, previous: p } = data;
  const count = (n: number) => t('myLeads.count', { count: formatNumber(n) });
  const time = (m: number | null) => (m == null ? '—' : formatDurationMinutes(Math.round(m), t));
  const yesterday = (value: string) => t(`${K}.today.yesterday`, { value });
  const reasons = data.declineReasons.slice(0, 2).map((r) => reasonName(r.reason));
  const facts = [
    { key: 'requests', value: count(s.requests), sub: yesterday(count(p.requests)) },
    { key: 'converted', value: count(s.converted), sub: yesterday(count(p.converted)) },
    {
      key: 'lost',
      value: count(s.lost),
      sub: s.lost && reasons.length ? reasons.join(', ') : yesterday(count(p.lost)),
    },
    {
      key: 'reply',
      value: time(s.medianFirstContactMin),
      sub: p.medianFirstContactMin == null ? null : yesterday(time(p.medianFirstContactMin)),
    },
  ];
  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-base font-semibold">{t(`${K}.today.title`)}</h2>
        <Link to="/customer-results" className="inline-flex items-center gap-1 text-sm font-semibold text-primary hover:underline">
          {t(`${K}.today.report`)}
          <ChevronRight className="size-4" aria-hidden />
        </Link>
      </div>
      <dl className="grid grid-cols-2 overflow-hidden rounded-xl bg-card shadow-[var(--shadow-card)] max-lg:[&>*:nth-child(n+3)]:border-t max-lg:[&>*:nth-child(even)]:border-l lg:grid-cols-4 lg:[&>*+*]:border-l">
        {facts.map((f) => (
          <div key={f.key} className="flex min-w-0 flex-col border-divider px-4 py-3.5 sm:px-5">
            <dt className="text-[13px] leading-snug text-muted-foreground">{t(`${K}.today.${f.key}`)}</dt>
            <dd className="mt-0.5 break-words text-xl font-bold tabular-nums tracking-tight sm:text-2xl">{f.value}</dd>
            {f.sub ? <dd className="mt-0.5 text-[13px] leading-snug text-muted-foreground">{f.sub}</dd> : null}
          </div>
        ))}
      </dl>
    </section>
  );
}
