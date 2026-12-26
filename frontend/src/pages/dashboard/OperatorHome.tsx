import { useState } from 'react';
import { Archive, BadgeCheck, ChevronRight, PackageCheck, PhoneCall, Plus, Sparkles, Truck, type LucideIcon } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { PageHeader } from '@/components/common';
import { CallStartDialog } from '@/components/order-requests/CallStartDialog';
import { OwnOrdersCard } from '@/components/orders/OwnOrdersCard';
import { OperatorTodo } from '@/components/order-requests/OperatorTodo';
import { Button } from '@/components/ui/button';
import { useTranslation } from '@/i18n';
import { canCreateOrder } from '@/lib/role-access';
import { formatDurationMinutes } from '@/lib/stage-duration';
import { cn } from '@/lib/utils';
import { useCompanyAllowedActions } from '@/modules/companies';
import { useQualityStats } from '@/modules/follow-ups';
import { useLeadHolders, useMyTodo } from '@/modules/order-requests';
import { useOperatorReadyCounts, useOwnOrders, useWarehouseCounts } from '@/modules/orders';
import { useMyLeadResults } from '@/modules/reports';
import { MyPayLine } from './_components';

const K = 'operatorHome';
const TODAY = { period: 'today', dateFrom: '', dateTo: '' };

/**
 * Operatorning bosh sahifasi (maket `2026-12-26-murojaatlar-tuzilish.html`, 5-ekran).
 * Sarlavhaning o'zi — ish: nechta mijozga javob kerak; menyudagi son bilan bitta.
 * Ilgari tepada salomlashuv va korxona sonlari turar, kutayotgan mijozlar esa
 * «Natijalarim» ichida edi. Mijoz kutmasa sarlavha o'zi ochgan buyurtmalarga o'tadi
 * (2026-12-27): «Hamma mijozga javob berilgan» ostida 7 ta kechikkan buyurtma yashirin edi. «Jarayonda», «Omborda» va mijozlar soni olib tashlandi:
 * ular operatorga ish bermaydi.
 */
export function OperatorHome() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const allowedActions = useCompanyAllowedActions();
  const todo = useMyTodo();
  const [callOpen, setCallOpen] = useState(false);
  const own = useOwnOrders();
  const { mine, unowned } = todo.todo;
  const need = mine + unowned;
  const orders = own.data?.total ?? 0;
  const loading = todo.isLoading || own.isLoading;
  const who = mine && unowned
    ? t(`${K}.both`, { mine, unowned })
    : mine
      ? t(`${K}.onlyMine`)
      : t(`${K}.onlyUnowned`);
  return (
    <div className="space-y-6">
      <PageHeader
        title={
          loading
            ? t('nav.dashboard')
            : need
              ? t(`${K}.title`, { count: need })
              : orders
                ? t(`${K}.titleOrders`, { count: orders })
                : t(`${K}.titleClear`)
        }
        description={
          loading
            ? undefined
            : need
              ? orders
                ? `${who} ${t(`${K}.alsoOrders`, { count: orders })}`
                : who
              : orders
                ? t(`${K}.clearOrders`)
                : t(`${K}.clear`)
        }
        action={
          <>
            {canCreateOrder('operator', allowedActions) ? (
              <Button asChild variant="outline">
                <Link to="/orders/new">
                  <Plus aria-hidden />
                  {t('dashboard.actions.newOrder')}
                </Link>
              </Button>
            ) : null}
            <Button variant="outline" onClick={() => setCallOpen(true)}>
              <PhoneCall aria-hidden />
              {t('orderRequests.inbox.callStart.button')}
            </Button>
          </>
        }
      />
      {/* Kutayotgan mijoz yo'q, lekin buyurtma bor: «hech kim yo'q» degan karta ortiqcha. */}
      {need || todo.today.length || loading || !orders ? <OperatorTodo data={todo} /> : null}
      {!need && !loading ? <AiTalks /> : null}
      {own.data ? <OwnOrdersCard data={own.data} /> : null}
      <TodayStrip />
      <OtherWork />
      <MyPayLine />
      {callOpen ? (
        <CallStartDialog
          initialPhone=""
          onClose={() => setCallOpen(false)}
          onOpened={(id, order) => navigate(`/order-requests?scope=all&id=${id}${order ? '&order=1' : ''}`)}
        />
      ) : null}
    </div>
  );
}

/** Mijoz AI bilan gaplashayotgan bo'lsa — operator buni bilib tursin. */
function AiTalks() {
  const { t } = useTranslation();
  const count = useLeadHolders(true).data?.holders.find((h) => h.kind === 'ai')?.open ?? 0;
  if (!count) return null;
  return (
    <Link
      to="/order-requests?scope=all"
      className="flex items-start gap-2.5 rounded-xl bg-card px-4 py-3.5 text-sm leading-snug shadow-[var(--shadow-card)] transition-colors hover:bg-muted/40 sm:px-5"
    >
      <Sparkles className="mt-px size-[18px] shrink-0 text-violet-700 dark:text-violet-300" aria-hidden />
      {t(`${K}.aiTalks`, { count })}
    </Link>
  );
}

/** «Bugungi ishim» — «Natijalarim» dagi «Bugun» davrining o'zi, kechagi shu payt bilan. */
function TodayStrip() {
  const { t } = useTranslation();
  const { data } = useMyLeadResults(TODAY);
  const count = (n: number) => t('myLeads.count', { count: n });
  const time = (m: number | null | undefined) => (m == null ? null : formatDurationMinutes(Math.round(m), t));
  const yesterday = (value: string | null) => (value ? t('orderRequests.overview.today.yesterday', { value }) : null);
  const facts = [
    { key: 'took', value: data ? count(data.kpi.took) : '—', sub: data ? yesterday(count(data.previous.took)) : null },
    {
      key: 'converted',
      value: data ? count(data.kpi.converted) : '—',
      sub: data ? yesterday(count(data.previous.converted)) : null,
    },
    {
      key: 'reply',
      value: time(data?.kpi.medianFirstContactMin) ?? '—',
      sub: yesterday(time(data?.previous.medianFirstContactMin)),
    },
  ];
  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-base font-semibold">{t(`${K}.today.title`)}</h2>
        <Link to="/my-work" className="inline-flex items-center gap-1 text-sm font-semibold text-primary hover:underline">
          {t('nav.myWork')}
          <ChevronRight className="size-4" aria-hidden />
        </Link>
      </div>
      <dl className="grid grid-cols-3 divide-x divide-divider overflow-hidden rounded-xl bg-card shadow-[var(--shadow-card)]">
        {facts.map((f) => (
          <div key={f.key} className="flex min-w-0 flex-col px-3 py-3.5 sm:px-5">
            <dt className="break-words text-[13px] leading-snug text-muted-foreground">{t(`${K}.today.${f.key}`)}</dt>
            <dd className="mt-0.5 break-words text-base font-bold leading-tight tracking-tight tabular-nums sm:text-2xl">{f.value}</dd>
            {f.sub ? <dd className="mt-0.5 break-words text-[13px] leading-snug text-muted-foreground">{f.sub}</dd> : null}
          </div>
        ))}
      </dl>
    </section>
  );
}

/** Mijozga javobdan boshqa ish: yetkazish va baho qo'ng'iroqlari. */
function OtherWork() {
  const { t } = useTranslation();
  const ready = useOperatorReadyCounts().data;
  const warehouse = useWarehouseCounts().data;
  const quality = useQualityStats().data?.queue;
  const cards: { key: string; icon: LucideIcon; to: string; count: number; tone: keyof typeof TONE }[] = [
    { key: 'overdue', icon: Truck, to: '/ready-orders', count: ready?.urgency.overdue ?? 0, tone: 'red' },
    { key: 'ready', icon: PackageCheck, to: '/ready-orders', count: ready?.unscheduled ?? 0, tone: 'green' },
    { key: 'warehouse', icon: Archive, to: '/warehouse', count: warehouse?.overdue ?? 0, tone: 'amber' },
    {
      key: 'quality',
      icon: BadgeCheck,
      to: '/follow-ups/quality',
      count: (quality?.overdue ?? 0) + (quality?.today ?? 0),
      tone: 'amber',
    },
  ];
  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-baseline gap-x-2.5">
        <h2 className="text-base font-semibold">{t(`${K}.shared.title`)}</h2>
        <span className="text-[13px] text-muted-foreground">{t(`${K}.shared.hint`)}</span>
      </div>
      <div className="grid gap-3 max-sm:gap-0 max-sm:divide-y max-sm:divide-divider max-sm:overflow-hidden max-sm:rounded-xl max-sm:bg-card max-sm:shadow-[var(--shadow-card)] sm:grid-cols-2 xl:grid-cols-4">
        {cards.map(({ key, icon: Icon, to, count, tone }) => (
          <Link
            key={key}
            to={to}
            className="flex items-center gap-3 bg-card px-4 py-3.5 transition-colors hover:bg-muted/40 sm:rounded-xl sm:shadow-[var(--shadow-card)]"
          >
            <span
              className={cn(
                'flex size-9 shrink-0 items-center justify-center rounded-lg',
                count ? TONE[tone] : 'bg-muted text-muted-foreground',
              )}
            >
              <Icon className="size-[18px]" aria-hidden />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block break-words text-sm font-semibold leading-snug">{t(`${K}.other.${key}`)}</span>
              <span className="block text-[13px] leading-snug text-muted-foreground">
                {count ? t(`${K}.other.${key === 'quality' ? 'people' : 'orders'}`, { count }) : t(`${K}.other.none`)}
              </span>
            </span>
            <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
          </Link>
        ))}
      </div>
    </section>
  );
}

const TONE = {
  red: 'bg-red-500/10 text-red-700 dark:text-red-400',
  green: 'bg-primary/10 text-primary',
  amber: 'bg-amber-500/10 text-amber-700 dark:text-amber-400',
} as const;
