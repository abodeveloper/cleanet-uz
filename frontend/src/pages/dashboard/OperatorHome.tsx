import { PayReceiptTodo } from './_components/PayReceiptTodo';
import { useState } from 'react';
import {
  Archive,
  BadgeCheck,
  BellPlus,
  CalendarClock,
  ChevronRight,
  MessagesSquare,
  PackageCheck,
  PhoneCall,
  Plus,
  ShoppingBag,
  Sparkles,
  type LucideIcon,
} from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { HOME_CARDS, HomeCard } from '@/components/common/HomeCard';
import { OperatorGuideButton } from '@/components/guide/OperatorGuideButton';
import { CallStartDialog } from '@/components/order-requests/CallStartDialog';
import { OperatorTodo } from '@/components/order-requests/OperatorTodo';
import { OwnOrdersCard } from '@/components/orders/OwnOrdersCard';
import { useFormatDate, useTranslation } from '@/i18n';
import { canCreateOrder } from '@/lib/role-access';
import { formatDurationMinutes } from '@/lib/stage-duration';
import { cn } from '@/lib/utils';
import { useCompanyAllowedActions } from '@/modules/companies';
import { useQualityStats } from '@/modules/follow-ups';
import {
  myTodoSince,
  requestDisplayName,
  useLeadHolders,
  useMyStages,
  useMyTodo,
  type MyTodoRow,
} from '@/modules/order-requests';
import { STAGE_DOT } from '@/modules/order-requests/utils/lead-steps';
import { operatorProblems, problemCount, useLogisticsOps } from '@/modules/operations';
import { useOperatorReadyCounts, useOwnOrders, useWarehouseCounts } from '@/modules/orders';
import { useMyLeadResults } from '@/modules/reports';
import { lowerFirst } from '@/modules/text/join-text';
import { useAuthStore } from '@/stores/auth-store';
import { DashboardHero, MyPayLine } from './_components';
import { LOGISTICS_HOME_SHOWN, LogisticsSection } from './_components/LogisticsSection';

const K = 'operatorHome';
const TODAY = { period: 'today', dateFrom: '', dateTo: '' };

/**
 * Operatorning bosh sahifasi (maket `2026-12-27-operator-2-*.png`). Asosiy karta
 * salom va eng muhim ishni aytadi, keyin kutayotgan mijozlar, bosqichlar va o'zi
 * ochgan buyurtmalar.
 *
 * 2026-12-26 da rasmli karta va sonli kartalar «operatorga ish bermaydi» deb olib
 * tashlangan edi — egasi rad etdi: sahifa quruq ro'yxatga aylangan. Endi sonlar
 * KORXONANIKI emas, operatorning O'ZINIKI va har biri o'sha ishni ochadi.
 */
export function OperatorHome() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const user = useAuthStore((s) => s.user);
  const allowedActions = useCompanyAllowedActions();
  const todo = useMyTodo();
  const [callOpen, setCallOpen] = useState(false);
  const own = useOwnOrders();
  const need = todo.todo.mine + todo.todo.unowned;
  const late = own.data?.counts.late ?? 0;
  const orders = own.data?.total ?? 0;
  const trips = useLogisticsOps();
  const problems = trips.data ? operatorProblems(trips.data) : [];
  const loading = todo.isLoading || own.isLoading || trips.isLoading;
  const hello = t('dashboard.welcome.title', { name: user?.fullName?.split(' ')[0] ?? '' });

  // Eng uzoq kutgani: o'ziniki ham, hech kim olmagani ham.
  const oldest = [...todo.mine, ...todo.unowned]
    .map((row) => ({ row, since: myTodoSince(row) }))
    .filter((r): r is { row: MyTodoRow; since: string } => Boolean(r.since))
    .sort((a, b) => a.since.localeCompare(b.since))[0];
  const waited = oldest ? Math.max(1, Math.round((todo.now - Date.parse(oldest.since)) / 60_000)) : 0;
  const lateText = late ? t(`${K}.alsoLate`, { count: late }) : '';
  const text = need
    ? [
        oldest
          ? t(`${K}.oldest`, {
              name: requestDisplayName(oldest.row.item, t),
              time: formatDurationMinutes(waited, t),
            })
          : '',
        lateText,
      ]
        .filter(Boolean)
        .join(' ')
    : late
      ? t(`${K}.nextLate`, { count: late })
      : problems.length
        ? t(`${K}.nextLogistics`, { count: problems.length })
        : orders
        ? t(`${K}.nextOrders`, { count: orders })
        : t(`${K}.clear`);
  return (
    <div className="space-y-6">
      <DashboardHero
        scene="heroOperator"
        eyebrow={loading ? undefined : hello}
        help={
          <OperatorGuideButton
            now="start"
            compact
            className="-my-1 size-6 text-white/80 hover:bg-white/15 hover:text-white"
          />
        }
        title={loading ? hello : need ? t(`${K}.title`, { count: need }) : t(`${K}.titleClear`)}
        subtitle={loading ? undefined : text}
        sideBySide
        cta={
          canCreateOrder('operator', allowedActions)
            ? { to: '/orders/new', label: t('dashboard.actions.newOrder'), icon: Plus }
            : undefined
        }
        secondaryCta={{ onClick: () => setCallOpen(true), label: t('orderRequests.inbox.callStart.button'), icon: PhoneCall }}
      />
      {/* Kutayotgan mijoz kartalardan ham oldin: birinchi ish shu. */}
      {need || todo.today.length ? <OperatorTodo data={todo} /> : null}
      {!need && !loading ? <AiTalks /> : null}
      {trips.data && problems.length ? (
        <LogisticsSection
          report={trips.data}
          problems={problems}
          total={problemCount(trips.data)}
          now={trips.dataUpdatedAt}
        />
      ) : null}
      <PayReceiptTodo />
      <StageCards />
      {/* Yuqorida turgan buyurtma pastda ikkinchi marta chiqmasin. */}
      <OwnOrdersCard
        data={own.data}
        shownAbove={problems.slice(0, LOGISTICS_HOME_SHOWN).flatMap((p) => p.order?.id ?? [])}
      />
      <OtherWork />
      <TodayStrip />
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

/**
 * «Murojaatlarim» — «Bosqichlar» sahifasining o'z sonlari, bosilsa o'sha bosqich
 * ochiladi. «Yangi» hali hech kimniki emas: u hamma operatorga bir xil ko'rinadi.
 */
function StageCards() {
  const { t } = useTranslation();
  const { formatDateTime } = useFormatDate();
  const { data } = useMyStages();
  const S = `${K}.stageCards`;
  const to = (stage: string) => `/order-requests/stages?stage=${stage}`;
  const label = (stage: string) => t(`orderRequests.inbox.board.col.${stage}`);
  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-base font-semibold">{t(`${S}.title`)}</h2>
        <MoreLink to="/order-requests/stages">{t('nav.leadStages')}</MoreLink>
      </div>
      <div className={HOME_CARDS}>
        <HomeCard
          label={label('new')}
          dot={STAGE_DOT.new}
          value={data?.new}
          note={t(data?.new ? `${S}.new` : `${S}.noNew`)}
          icon={BellPlus}
          tone={data?.new ? 'amber' : 'none'}
          noteTone={data?.new ? 'amber' : 'none'}
          to={to('new')}
        />
        <HomeCard
          label={label('working')}
          dot={STAGE_DOT.working}
          value={data?.working}
          note={
            data?.workingNeed
              ? t(`${S}.need`, { count: data.workingNeed })
              : t(data?.working ? `${S}.answered` : `${S}.none`)
          }
          icon={MessagesSquare}
          tone={data?.working ? 'blue' : 'none'}
          noteTone={data?.workingNeed ? 'red' : 'none'}
          to={to('working')}
        />
        <HomeCard
          label={label('later')}
          dot={STAGE_DOT.later}
          value={data?.later}
          note={
            data?.nextCallAt
              ? t(`${S}.nextCall`, { at: lowerFirst(formatDateTime(data.nextCallAt)) })
              : t(`${S}.none`)
          }
          icon={CalendarClock}
          tone={data?.later ? 'blue' : 'none'}
          to={to('later')}
        />
        <HomeCard
          label={label('converted')}
          dot={STAGE_DOT.converted}
          value={data?.converted}
          note={t(`${S}.week`)}
          icon={ShoppingBag}
          tone={data?.converted ? 'green' : 'none'}
          to={to('converted')}
        />
      </div>
    </section>
  );
}

function MoreLink({ to, children }: { to: string; children: string }) {
  return (
    <Link
      to={to}
      className="inline-flex items-center gap-1 text-sm font-semibold text-primary hover:underline max-sm:-my-3 max-sm:py-3"
    >
      {children}
      <ChevronRight className="size-4" aria-hidden />
    </Link>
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
      className="flex items-start gap-2.5 rounded-xl bg-card px-4 py-3.5 text-sm leading-snug shadow-[var(--shadow-card)] card-hover sm:px-5"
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
        <MoreLink to="/my-work">{t('nav.myWork')}</MoreLink>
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

/** Mijozga javobdan boshqa ish. Kechikkan yetkazish bu yerda emas — «Logistika» da. */
function OtherWork() {
  const { t } = useTranslation();
  const ready = useOperatorReadyCounts().data;
  const warehouse = useWarehouseCounts().data;
  const quality = useQualityStats().data?.queue;
  const cards: { key: string; icon: LucideIcon; to: string; count: number; tone: keyof typeof TONE }[] = [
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
      <div className="grid gap-3 max-sm:gap-0 max-sm:divide-y max-sm:divide-divider max-sm:overflow-hidden max-sm:rounded-xl max-sm:bg-card max-sm:shadow-[var(--shadow-card)] sm:grid-cols-3">
        {cards.map(({ key, icon: Icon, to, count, tone }) => (
          <Link
            key={key}
            to={to}
            className="flex items-center gap-3 bg-card px-4 py-3.5 card-hover sm:rounded-xl sm:shadow-[var(--shadow-card)]"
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
  green: 'bg-primary/10 text-primary',
  amber: 'bg-amber-500/10 text-amber-700 dark:text-amber-400',
} as const;
