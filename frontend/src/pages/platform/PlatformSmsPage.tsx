import { lowerFirst } from '@/modules/text/join-text';
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowDownToLine,
  ArrowUpFromLine,
  Building2,
  CheckCircle2,
  ExternalLink,
  Info,
  MessageSquareText,
  Search,
  Server,
  Settings2,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import {
  EmptyState,
  HintTooltip,
  InfoCallout,
  LoadingState,
  MonthSelect,
  PageHeader,
  StatusTile,
} from '@/components/common';
import { segmentTabsList, segmentTabsShell, segmentTabsTrigger } from '@/components/common';
import { Badge, type BadgeProps } from '@/components/ui/badge';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useUrlTabs } from '@/hooks/useUrlTabs';
import { PlatformSmsTab } from '@/components/platform';
import { PlatformPaymentsTab } from './PlatformPaymentsTab';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Sheet, SheetContent, SheetTitle } from '@/components/ui/sheet';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { useFormatDate, useTranslation } from '@/i18n';
import { formatMoney, formatNumber } from '@/lib/number-format';
import { cn } from '@/lib/utils';
import {
  usePlatformSmsMessages,
  usePlatformSmsOverview,
  type PlatformSmsCompany,
  type PlatformSmsOverview,
} from '@/modules/platform-sms';

const P = 'platformSms';

// «Sozlamalar» — avval «Sozlamalar → SMS» da edi (2026-12-07, owner: «ha,
// ko'chir»): narx, ustama, tekin SMS — pul qarori, texnik kalit emas; SMS
// bitta bo'limda. Rejected: Eskiz ulanishini «Sozlamalar» da qoldirish — bir
// mavzu ikki joyga bo'linardi.
const SMS_TABS = ['companies', 'topups', 'settings'] as const;
type SmsTab = (typeof SMS_TABS)[number];
const TAB_ICONS = { companies: Building2, topups: Wallet, settings: Settings2 } as const;

/** Toshkent bo'yicha joriy oy `YYYY-MM` (server ham shu chegarani oladi). */
function currentMonth(): string {
  return new Date(Date.now() + 5 * 3_600_000).toISOString().slice(0, 7);
}

type State = 'platform' | 'not_allowed' | 'company' | 'noBalance' | 'empty' | 'on';

const STATE_VARIANT: Record<State, BadgeProps['variant']> = {
  platform: 'muted',
  not_allowed: 'muted',
  company: 'muted',
  noBalance: 'danger',
  empty: 'warning',
  on: 'success',
};

/** Korxona SMS holati — jadvaldagi bitta belgi. */
function stateOf(c: PlatformSmsCompany, isCurrent = true): State {
  if (c.smsOff) return c.smsOff;
  // O'tgan oyning «ketmadi»si bugungi holat emas — faqat joriy oyda.
  if (!isCurrent) return c.balance <= 0 && c.billing === 'at_cost' ? 'empty' : 'on';
  if (c.month.noBalance > 0) return 'noBalance';
  const needsBalance =
    c.billing === 'at_cost' || (c.month.freeLimit > 0 && c.month.parts >= c.month.freeLimit);
  if (needsBalance && c.balance <= 0) return 'empty';
  return 'on';
}

/** E'tibor kerakligi yuqorida, keyin shu oy ko'p sarflagani. */
function rank(c: PlatformSmsCompany, isCurrent: boolean): number {
  const s = stateOf(c, isCurrent);
  return s === 'noBalance' ? 0 : s === 'empty' ? 1 : 2;
}

/**
 * Super admin «SMS xizmati» (owner 2026-12-06: «javobgarlik bo'ynimda» —
 * kimda qancha balans, qancha to'ldirgan, qancha ishlatgan, nima jo'natdi).
 * «Korxonalar» va «To'ldirishlar» — faqat ko'rish (korxona SMS'ini o'zgartirish
 * korxona sahifasidagi «SMS» oynasida); platforma SMS qoidalari — «Sozlamalar» tabi. Avval xulosa (nima qilish kerak), keyin
 * kartalar, keyin korxonalar; qatorni bosganda — o'sha korxona nima jo'natdi.
 */
export function PlatformSmsPage() {
  const { t } = useTranslation();
  const [month, setMonth] = useState(currentMonth);
  const { data, isLoading } = usePlatformSmsOverview(month);
  const [open, setOpen] = useState<PlatformSmsCompany | null>(null);
  const isCurrent = month === currentMonth();
  const [tab, setTab] = useUrlTabs<SmsTab>('tab', SMS_TABS, 'companies');

  return (
    <div className="space-y-4">
      <PageHeader
        title={t(`${P}.title`)}
        description={t(`${P}.description`)}
        icon={MessageSquareText}
      />
      {/* Standart tablar (owner 2026-12-07: SMS to'ldirishlari «Tariflar va
          obuna» dan shu yerga). Tab qatorida tugma yo'q — oy tanlagich
          o'z tabining ichida. */}
      <Tabs value={tab} onValueChange={(v) => setTab(v as SmsTab)}>
        <div className={segmentTabsShell}>
          <TabsList className={segmentTabsList}>
            {SMS_TABS.map((value) => {
              const Icon = TAB_ICONS[value];
              return (
                <TabsTrigger key={value} value={value} className={segmentTabsTrigger}>
                  <Icon className="size-4 shrink-0 opacity-70" />
                  {t(`${P}.tabs.${value}`)}
                </TabsTrigger>
              );
            })}
          </TabsList>
        </div>
      </Tabs>
      {tab === 'settings' ? (
        <PlatformSmsTab />
      ) : tab === 'topups' ? (
        <PlatformPaymentsTab kind="sms" />
      ) : isLoading || !data ? (
        <LoadingState />
      ) : (
        <>
          <Attention data={data} isCurrent={isCurrent} />
          <div className="flex items-center justify-end gap-2">
            {/* Har oy alohida (owner 2026-12-07: «hamma oyni ko'rsatadigan»). */}
            <MonthSelect value={month} onChange={setMonth} monthsBack={36} className="w-44" />
          </div>
          <ProfitCard profit={data.profit} />
          <Tiles data={data} />
          <CompaniesTable companies={data.companies} isCurrent={isCurrent} onOpen={setOpen} />
        </>
      )}
      <Sheet open={open !== null} onOpenChange={(next) => !next && setOpen(null)}>
        <SheetContent
          side="right"
          className="w-full gap-0 overflow-y-auto bg-card p-0 text-foreground sm:max-w-2xl"
          onOpenAutoFocus={(e) => e.preventDefault()}
        >
          {open ? <CompanyMessages company={open} /> : null}
        </SheetContent>
      </Sheet>
    </div>
  );
}

/** Nima qilish kerak — so'z bilan, birinchi. Hech narsa bo'lmasa bitta yashil qator. */
function Attention({ data, isCurrent }: { data: PlatformSmsOverview; isCurrent: boolean }) {
  const { t } = useTranslation();
  const blocked = isCurrent ? data.companies.filter((c) => stateOf(c) === 'noBalance') : [];
  const items: React.ReactNode[] = [];
  if (data.shortfall == null) {
    items.push(
      <InfoCallout key="eskiz" tone="warning">
        {t(`${P}.attention.eskizUnknown`)}
      </InfoCallout>,
    );
  } else if (data.shortfall > 0) {
    items.push(
      <InfoCallout key="eskiz" tone="warning" title={t(`${P}.attention.shortfallTitle`, { amount: formatMoney(data.shortfall) })}>
        {t(`${P}.attention.shortfallText`)}
      </InfoCallout>,
    );
  }
  if (blocked.length > 0) {
    items.push(
      <InfoCallout
        key="blocked"
        tone="warning"
        title={t(`${P}.attention.blockedTitle`, { count: blocked.length })}
      >
        {blocked
          .slice(0, 5)
          .map((c) => c.name)
          .join(', ')}
        {blocked.length > 5 ? ` ${t(`${P}.attention.andMore`, { count: blocked.length - 5 })}` : ''}
      </InfoCallout>,
    );
  }
  if (data.unconfirmedTopups > 0) {
    items.push(
      <InfoCallout key="topups" tone="warning" compact>
        {t(`${P}.attention.unconfirmed`, { count: data.unconfirmedTopups })}{' '}
        <Link to="/platform/sms?tab=topups&status=pending" className="font-medium text-primary hover:underline">
          {t(`${P}.attention.openPayments`)}
        </Link>
      </InfoCallout>,
    );
  }
  // Eski backend javobida bo'lmasligi mumkin — deploy oralig'ida sahifa yiqilmasin.
  if (data.unsettledPromos?.count > 0) {
    items.push(
      <InfoCallout key="unsettled" tone="warning" compact>
        {t(`${P}.attention.unsettledPromos`, {
          count: data.unsettledPromos.count,
          amount: formatMoney(data.unsettledPromos.held),
        })}
      </InfoCallout>,
    );
  }
  if (items.length === 0) {
    return (
      <InfoCallout tone="info" icon={CheckCircle2} compact>
        {t(`${P}.attention.allGood`)}
      </InfoCallout>
    );
  }
  return <div className="space-y-2">{items}</div>;
}

/** Ishorali summa: «+ 1 000 so'm» / «− 1 000 so'm». */
function signed(n: number) {
  return `${n < 0 ? '−' : '+'} ${formatMoney(Math.abs(n))}`;
}

/**
 * «SMS foydasi» (owner 2026-12-07: «qancha foyda ko'ryabman, hammasi hisob bo'lib
 * ko'rinadimi»). Avval xulosa so'z bilan (foyda/zarar, o'tgan oyga nisbatan),
 * keyin pul qatorma-qator: yechilgan → minus har xarajat → sof foyda. Formula
 * backend `smsProfit`. Eski «Cleanet daromadi» va «Tekin SMS» plitalari shu
 * blokka ko'chdi — bitta fakt bitta joyda.
 */
function ProfitCard({ profit: p }: { profit: PlatformSmsOverview['profit'] }) {
  const { t } = useTranslation();
  const R = `${P}.profit`;
  const ax = p.approx ? '≈ ' : '';
  const costs: [string, number][] = [
    ['free', p.freeCost],
    ['codes', p.codesCost],
    ['other', p.other ?? 0],
    ['gift', p.gift],
    ['clickFee', p.clickFee],
    ['markup', -p.markup],
  ];
  const [causeKey, causeAmount] = costs.reduce((m, c) => (c[1] > m[1] ? c : m), ['', 0] as [string, number]);
  const prev = p.prev;
  const prevActive = prev.charged > 0 || (prev.eskizTotal ?? 0) > 0 || prev.gift > 0;
  const diff = p.net - prev.net;
  const verdict =
    p.net > 0
      ? t(`${R}.verdictProfit`, { amount: `${ax}${signed(p.net)}` })
      : p.net < 0
        ? t(`${R}.verdictLoss`, { amount: `${ax}${formatMoney(Math.abs(p.net))}` })
        : t(`${R}.verdictZero`);
  const sub: string[] = [];
  if (p.net > 0 && p.charged > 0) sub.push(t(`${R}.perHundred`, { n: Math.round((p.net / p.charged) * 100) }));
  if (p.net < 0 && causeKey) {
    sub.push(t(`${R}.lossCause`, { what: t(`${R}.causes.${causeKey}`), amount: formatMoney(causeAmount) }));
  }
  if (prevActive && diff !== 0) {
    sub.push(t(diff > 0 ? `${R}.vsPrevUp` : `${R}.vsPrevDown`, { amount: formatMoney(Math.abs(diff)) }));
  }
  const why: string[] = [];
  if (p.eskizTotal == null) why.push(t(`${R}.approxEskiz`));
  if (p.pendingHeld > 0) why.push(t(`${R}.approxPending`, { amount: formatMoney(p.pendingHeld) }));
  if (p.approx && p.eskizTotal != null && p.pendingHeld === 0) why.push(t(`${R}.approxEstimate`));

  const row = (label: React.ReactNode, value: React.ReactNode, opts?: { strong?: boolean; muted?: boolean; top?: boolean }) => (
    <div
      className={cn(
        'flex items-baseline justify-between gap-4 py-1.5 text-sm',
        opts?.top && 'mt-1 border-t border-border/70 pt-2.5',
        opts?.strong && 'font-semibold',
        opts?.muted && 'text-muted-foreground',
      )}
    >
      <span className="min-w-0">{label}</span>
      <span className="shrink-0 tabular-nums">{value}</span>
    </div>
  );
  const minus = (n: number) => (n === 0 ? formatMoney(0) : signed(-n));
  // Qism × bir qism narxi — taxmin; nolda «≈» kerak emas.
  const approxMinus = (n: number) => (n === 0 ? formatMoney(0) : `≈ ${signed(-n)}`);

  return (
    <Card className="gap-0 p-5">
      <div className="flex items-start gap-3">
        <span
          className={cn(
            'flex size-9 shrink-0 items-center justify-center rounded-lg',
            p.net < 0 ? 'bg-amber-500/12 text-amber-700 dark:text-amber-400' : 'bg-primary/10 text-primary',
          )}
        >
          <TrendingUp className="size-4" />
        </span>
        <div className="min-w-0 space-y-1">
          <p className="text-xs font-medium text-muted-foreground">{t(`${R}.title`)}</p>
          <p
            className={cn(
              'text-lg font-semibold tracking-[-0.01em]',
              p.net < 0 ? 'text-amber-700 dark:text-amber-400' : p.net > 0 ? 'text-emerald-700 dark:text-emerald-400' : '',
            )}
          >
            {verdict}
          </p>
          {sub.length ? <p className="text-sm text-muted-foreground">{sub.join(' ')}</p> : null}
        </div>
      </div>

      <div className="mt-4 max-w-2xl">
        {row(t(`${R}.charged`), formatMoney(p.charged))}
        {row(t(`${R}.chargedEskiz`), minus(p.chargedEskiz), { muted: true })}
        {row(t(`${R}.markup`), `${p.approx && p.eskizTotal != null && p.pendingHeld === 0 ? '≈ ' : ''}${formatMoney(p.markup)}`, { strong: true, top: true })}
        {row(t(`${R}.free`, { parts: formatNumber(p.freeParts) }), approxMinus(p.freeCost), { muted: true })}
        {row(t(`${R}.codes`, { parts: formatNumber(p.codeParts) }), approxMinus(p.codesCost), { muted: true })}
        {row(
          <span className="inline-flex items-center gap-1.5">
            {t(`${R}.other`)}
            <HintTooltip label={t(`${R}.otherInfo`)}>
              <Info className="size-3.5 opacity-70" aria-label={t(`${R}.otherInfo`)} />
            </HintTooltip>
          </span>,
          p.other == null ? t(`${R}.otherUnknown`) : minus(p.other),
          { muted: true },
        )}
        {row(t(`${R}.gift`), minus(p.gift), { muted: true })}
        {p.clickFeeMissing
          ? row(
              t(`${R}.clickFeeMissing`),
              <Link to="/platform/sms?tab=settings" className="font-medium text-primary hover:underline">
                {t(`${R}.clickFeeSet`)}
              </Link>,
              { muted: true },
            )
          : p.clickFee > 0
            ? row(
                t(`${R}.clickFee`, { pct: formatNumber(p.clickFeePct ?? 0) }),
                minus(p.clickFee),
                { muted: true },
              )
            : null}
        {row(t(`${R}.net`), `${ax}${signed(p.net)}`, { strong: true, top: true })}
      </div>

      {p.eskizTotal != null || why.length ? (
        <div className="mt-3 space-y-1 border-t border-border/70 pt-3 text-xs text-muted-foreground">
          {p.eskizTotal != null ? (
            <p>
              {t(`${R}.eskizCheck`, {
                amount: formatMoney(p.eskizTotal),
                parts: formatNumber(p.eskizParts ?? 0),
              })}
            </p>
          ) : null}
          {why.map((w) => (
            <p key={w}>{w}</p>
          ))}
        </div>
      ) : null}
    </Card>
  );
}

function Tiles({ data }: { data: PlatformSmsOverview }) {
  const { t } = useTranslation();
  const m = data.month;
  return (
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      <StatusTile
        icon={Building2}
        label={t(`${P}.tiles.prepaid`)}
        info={t(`${P}.tiles.prepaidInfo`)}
        value={formatMoney(data.prepaidTotal)}
        hint={t(`${P}.tiles.prepaidHint`, { count: data.prepaidCompanies })}
      />
      <StatusTile
        icon={Server}
        label={t(`${P}.tiles.eskiz`)}
        info={t(`${P}.tiles.eskizInfo`, {
          reserve: formatMoney(data.reserve),
          free: formatMoney(data.freeLeftCost),
        })}
        value={data.eskiz == null ? '—' : formatMoney(data.eskiz)}
        hint={
          data.shortfall == null ? (
            t(`${P}.tiles.eskizUnknown`)
          ) : data.shortfall > 0 ? (
            <span className="font-medium text-red-600 dark:text-red-400">
              {t(`${P}.tiles.eskizShort`, { amount: formatMoney(data.shortfall) })}
            </span>
          ) : (
            t(`${P}.tiles.eskizEnough`)
          )
        }
      />
      <StatusTile
        icon={ArrowDownToLine}
        label={t(`${P}.tiles.topped`)}
        value={formatMoney(m.toppedUp)}
        hint={t(`${P}.tiles.toppedHint`, { count: m.topups })}
      />
      <StatusTile
        icon={ArrowUpFromLine}
        label={t(`${P}.tiles.spent`)}
        info={t(`${P}.tiles.spentInfo`)}
        value={formatMoney(m.spent)}
        hint={t(`${P}.tiles.spentHint`, {
          service: formatMoney(m.serviceSpent),
          promo: formatMoney(m.promoSpent),
        })}
      />
    </div>
  );
}

function CompaniesTable({
  companies,
  isCurrent,
  onOpen,
}: {
  companies: PlatformSmsCompany[];
  isCurrent: boolean;
  onOpen: (c: PlatformSmsCompany) => void;
}) {
  const { t } = useTranslation();
  const { formatDate } = useFormatDate();
  const [q, setQ] = useState('');
  const rows = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return companies
      .filter((c) => !needle || c.name.toLowerCase().includes(needle))
      .sort(
        (a, b) =>
          rank(a, isCurrent) - rank(b, isCurrent) ||
          b.month.spent - a.month.spent ||
          b.balance - a.balance,
      );
  }, [companies, q, isCurrent]);

  return (
    <Card className="gap-0 py-0">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b px-4 py-3 sm:px-5">
        <div>
          <h2 className="text-base font-semibold">{t(`${P}.table.title`)}</h2>
          <p className="text-sm text-muted-foreground">{t(`${P}.table.hint`)}</p>
        </div>
        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={t(`${P}.table.search`)}
            className="pl-9"
          />
        </div>
      </div>
      {rows.length === 0 ? (
        <EmptyState bare title={t(`${P}.table.empty`)} />
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t('common.fields.company')}</TableHead>
              <TableHead>{t(`${P}.table.state`)}</TableHead>
              <TableHead className="text-right">{t(`${P}.table.balance`)}</TableHead>
              <TableHead className="text-right">{t(`${P}.table.toppedUp`)}</TableHead>
              <TableHead className="text-right">{t(`${P}.table.parts`)}</TableHead>
              <TableHead className="text-right">{t(`${P}.table.spent`)}</TableHead>
              <TableHead className="text-right">{t(`${P}.table.revenue`)}</TableHead>
              <TableHead className="text-right">{t(`${P}.table.notSent`)}</TableHead>
              <TableHead className="whitespace-nowrap">{t(`${P}.table.lastTopup`)}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((c) => {
              const state = stateOf(c, isCurrent);
              return (
                <TableRow
                  key={c.id}
                  className="cursor-pointer"
                  onClick={() => onOpen(c)}
                >
                  <TableCell className="max-w-[16rem]">
                    <div className="flex items-center gap-2">
                      <span className="truncate font-medium">{c.name}</span>
                      {c.archived ? <Badge variant="muted">{t(`${P}.table.archived`)}</Badge> : null}
                    </div>
                  </TableCell>
                  <TableCell>
                    <Badge variant={STATE_VARIANT[state]} className="whitespace-nowrap">
                      {t(`${P}.state.${state}`)}
                    </Badge>
                  </TableCell>
                  <TableCell
                    className={cn(
                      'text-right font-medium tabular-nums',
                      c.balance < 0 && 'text-red-600 dark:text-red-400',
                    )}
                  >
                    {formatMoney(c.balance)}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    <div>{formatMoney(c.toppedUp)}</div>
                    {c.gift > 0 ? (
                      <div className="text-xs text-muted-foreground">
                        {t(`${P}.table.gift`, { amount: formatMoney(c.gift) })}
                      </div>
                    ) : null}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    <div>{formatNumber(c.month.parts)}</div>
                    {c.month.freeLimit > 0 ? (
                      <div className="text-xs text-muted-foreground">
                        {t(`${P}.table.ofFree`, { limit: formatNumber(c.month.freeLimit) })}
                      </div>
                    ) : null}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    <div>{formatMoney(c.month.spent)}</div>
                    {c.month.promoSends > 0 ? (
                      <div className="text-xs text-muted-foreground">
                        {t(`${P}.table.promoSends`, { count: c.month.promoSends })}
                      </div>
                    ) : null}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {c.month.revenueApprox ? '≈ ' : ''}
                    {formatMoney(c.month.revenue)}
                  </TableCell>
                  <TableCell
                    className={cn(
                      'text-right tabular-nums',
                      c.month.notSent > 0 ? 'font-medium' : 'text-muted-foreground',
                    )}
                  >
                    {formatNumber(c.month.notSent)}
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-sm text-muted-foreground">
                    {c.lastTopupAt ? formatDate(c.lastTopupAt) : '—'}
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      )}
    </Card>
  );
}

const BILLED_KEY = { quota: 'free', balance: 'balance', cleanet: 'cleanet' } as const;

/** Bitta korxona nima jo'natdi — o'ng tomondan ochiladigan oyna. */
function CompanyMessages({ company }: { company: PlatformSmsCompany }) {
  const { t } = useTranslation();
  const { formatDateTime } = useFormatDate();
  const { data, isLoading } = usePlatformSmsMessages(company.id);

  const serviceStatus = (s: string) =>
    s === 'pending' || s === 'sent'
      ? t(`${P}.sent.status.${s}`)
      : t(`customerMessages.reasons.${s}`);

  return (
    <div className="space-y-5 p-5 pr-12">
      <div className="space-y-1">
        <SheetTitle>{company.name}</SheetTitle>
        <p className="text-sm text-muted-foreground">
          {t(`${P}.sent.summary`, {
            balance: formatMoney(company.balance),
            topped: formatMoney(company.toppedUp),
            spent: formatMoney(company.month.spent),
          })}
        </p>
        <Link
          to={`/companies/${company.id}?tab=subscription`}
          className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline"
        >
          {t(`${P}.sent.openCompany`)}
          <ExternalLink className="size-3.5" />
        </Link>
      </div>

      {isLoading || !data ? (
        <LoadingState bare />
      ) : (
        <>
          <section className="space-y-2">
            <h3 className="text-sm font-semibold">{t(`${P}.sent.promoTitle`)}</h3>
            {data.promo.length === 0 ? (
              <p className="text-sm text-muted-foreground">{t(`${P}.sent.promoEmpty`)}</p>
            ) : (
              <ul className="divide-y rounded-xl ring-1 ring-border/70">
                {data.promo.map((p) => (
                  <li key={p.id} className="space-y-1 px-4 py-3">
                    <div className="flex items-center justify-between gap-3 text-xs text-muted-foreground">
                      <span>{p.at ? formatDateTime(p.at) : '—'}</span>
                      <Badge variant="muted">{t(`${P}.sent.promoStatus.${p.status}`)}</Badge>
                    </div>
                    <p className="line-clamp-2 text-sm">{p.text ?? '—'}</p>
                    <p className="text-xs text-muted-foreground">
                      {t(`${P}.sent.promoResult`, {
                        sent: formatNumber(p.sent),
                        total: formatNumber(p.total),
                        delivered: formatNumber(p.delivered),
                      })}
                      {p.status === 'cancelled'
                        ? null
                        : `, ${
                            p.cost != null
                              ? formatMoney(p.cost)
                              : lowerFirst(t(`${P}.sent.held`, { amount: formatMoney(p.held) }))
                          }`}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="space-y-2">
            <h3 className="text-sm font-semibold">{t(`${P}.sent.serviceTitle`)}</h3>
            <p className="text-xs text-muted-foreground">{t(`${P}.sent.serviceNote`)}</p>
            {data.service.length === 0 ? (
              <p className="text-sm text-muted-foreground">{t(`${P}.sent.serviceEmpty`)}</p>
            ) : (
              <div className="overflow-hidden rounded-xl ring-1 ring-border/70">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>{t(`${P}.sent.when`)}</TableHead>
                      <TableHead>{t(`${P}.sent.kind`)}</TableHead>
                      <TableHead>{t(`${P}.sent.state`)}</TableHead>
                      <TableHead className="text-right">{t(`${P}.sent.paidBy`)}</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {data.service.map((s) => {
                      const ok = s.status === 'pending' || s.status === 'sent';
                      return (
                        <TableRow key={s.id}>
                          <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                            {formatDateTime(s.at)}
                          </TableCell>
                          <TableCell className="text-sm">
                            <div>{t(`settings.platform.smsKind.${s.kind}`)}</div>
                            <div className="text-xs text-muted-foreground tabular-nums">
                              ••{s.phoneTail}
                              {s.parts > 1 ? `, ${t(`${P}.sent.parts`, { count: s.parts })}` : ''}
                            </div>
                          </TableCell>
                          <TableCell className="max-w-[14rem]">
                            <Badge variant={ok ? 'success' : 'warning'}>
                              {ok ? serviceStatus(s.status) : t(`${P}.sent.status.notSent`)}
                            </Badge>
                            {ok ? null : (
                              <div className="mt-1 text-xs text-muted-foreground">
                                {serviceStatus(s.status)}
                              </div>
                            )}
                          </TableCell>
                          <TableCell className="text-right text-sm tabular-nums">
                            {s.billed ? (
                              <>
                                <div>{t(`${P}.sent.billed.${BILLED_KEY[s.billed]}`)}</div>
                                {s.cost != null && s.billed === 'balance' ? (
                                  <div className="text-xs text-muted-foreground">{formatMoney(s.cost)}</div>
                                ) : null}
                              </>
                            ) : (
                              <span className="text-muted-foreground">—</span>
                            )}
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
