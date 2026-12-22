import { joinLabels, lowerFirst, withRole } from '@/modules/text/join-text';
import { Link, useSearchParams } from 'react-router-dom';
import {
  ArrowUpRight,
  CalendarClock,
  Factory,
  ChevronLeft,
  ChevronRight,
  Percent,
  RotateCcw,
  ShieldCheck,
  UserRound,
  Wallet,
  X,
} from 'lucide-react';
import { EmptyState, InfoCallout, LoadingState } from '@/components/common';
import { ChartCard, RankedList, SplitMeter } from '@/components/charts';
import { CHART_PALETTE, SERIES } from '@/components/charts/palette';
import { toDatetimeLocalValue } from '@/lib/format-date';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  ItemShortIdChip,
  OrderNumberChip,
} from '@/components/reports/WorkLineCells';
import { useFormatDate, useTranslation } from '@/i18n';
import { useLabels } from '@/i18n/useLabels';
import { formatMoney } from '@/lib/number-format';
import { businessTodayYmd } from '@/lib/resolve-date-range';
import { cn } from '@/lib/utils';
import {
  rewashChargeNoteKey,
  rewashEventsOf,
  rewashHasLimit,
  rewashLimitView,
  rewashRuleSentence,
  shiftMonth,
  useRewashOverview,
  type RewashEvent,
  type RewashLimit,
  type RewashRule,
  type RewashWorkerRow,
} from '@/modules/payroll';
import { MetricCard } from '@/pages/dashboard/_components';

/**
 * «Natijalar» bo'limi — oy kesimida QANCHA (raqamlar) → KIMDAN (xodimlar) →
 * NEGA (sabablar) → QAYSI GILAM (tarix). Xodim qatorini bosish pastdagi
 * tarixni o'sha xodimga saralaydi (sahifadan chiqarmaydi); hisobga o'tish —
 * qatordagi alohida tugma.
 *
 * Oyna — KALENDAR OYI (`?month=YYYY-MM`), limit bilan bir xil. Summalar
 * xodim hisobidagi yozuvlarning o'zidan — «Hisob → Jarimalar» bilan raqam
 * doim mos. Qoidaning o'zi — «Qoida» bo'limida; bu yerda faqat bir qatorli
 * eslatma va kutilayotgan o'zgarish.
 */
export function RewashResultsTab({ onOpenRule }: { onOpenRule: () => void }) {
  const { t } = useTranslation();
  const { formatMonth } = useFormatDate();
  const current = businessTodayYmd().slice(0, 7);
  const [params, setParams] = useSearchParams();
  const raw = params.get('month') ?? '';
  const month = /^\d{4}-\d{2}$/.test(raw) && raw <= current ? raw : current;
  const workerId = params.get('worker');
  const patchParams = (patch: Record<string, string | null>) =>
    setParams(
      (prev) => {
        const p = new URLSearchParams(prev);
        for (const [k, v] of Object.entries(patch)) {
          if (v) p.set(k, v);
          else p.delete(k);
        }
        return p;
      },
      { replace: true },
    );
  // Oy almashganda tanlangan xodim tushib qoladi: u yangi oyda bo'lmasligi mumkin.
  const setMonth = (next: string) =>
    patchParams({ month: next === current ? null : next, worker: null });
  const setWorker = (id: string | null) => patchParams({ worker: id });

  const { data, isLoading } = useRewashOverview(month);

  const [y, m] = month.split('-').map(Number);
  const withLimit = data ? rewashHasLimit(data.rule.mode) : false;
  const selected = data?.workers.find((w) => w.workerId === workerId) ?? null;
  const events = data ? rewashEventsOf(data.events, selected?.workerId ?? null) : [];

  return (
    <div className="space-y-4">

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <MonthSwitch
          label={formatMonth(y!, m! - 1)}
          canNext={month < current}
          onPrev={() => setMonth(shiftMonth(month, -1))}
          onNext={() => setMonth(shiftMonth(month, 1))}
          onCurrent={month !== current ? () => setMonth(current) : undefined}
        />
      </div>

      {data ? (
        <RuleStrip rule={data.rule} pending={data.pending ?? null} onOpenRule={onOpenRule} />
      ) : null}

      {isLoading || !data ? (
        <LoadingState kind="data" />
      ) : data.totals.returns === 0 ? (
        <EmptyState
          icon={RotateCcw}
          title={t('rewashPage.empty')}
          description={t('rewashPage.emptyHint')}
        />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
            <MetricCard
              label={t('rewashPage.metrics.returns')}
              value={data.totals.returns}
              icon={RotateCcw}
              tone="amber"
              sub={
                <SplitMeter
                  parts={[
                    { label: t('rewashPage.metrics.fromClient'), value: data.totals.client, color: 'var(--c3)' },
                    { label: t('rewashPage.metrics.fromShop'), value: data.totals.shop, color: 'var(--c1)' },
                  ]}
                />
              }
            />
            <MetricCard
              label={t('rewashPage.metrics.rate')}
              value={data.totals.rate != null ? `${data.totals.rate}%` : '—'}
              icon={Percent}
              tone={rateTone(data.totals.rate)}
              sub={
                data.totals.handled > 0 && data.totals.rate != null ? (
                  <SplitMeter
                    parts={[
                      { label: t('rewashPage.metrics.returned'), value: data.totals.returns, color: 'var(--c6)' },
                      {
                        label: t('rewashPage.metrics.clean'),
                        value: data.totals.handled - data.totals.returns,
                        color: 'var(--c2)',
                      },
                    ]}
                  />
                ) : (
                  t('rewashPage.metrics.rateSub', { count: data.totals.handled })
                )
              }
              hint={t('rewashPage.metrics.rateHint')}
            />
            <MetricCard
              className="col-span-2 lg:col-span-1"
              label={t('rewashPage.metrics.total')}
              value={formatMoney(data.totals.total)}
              icon={Wallet}
              tone={data.totals.total > 0 ? 'red' : 'default'}
              sub={
                <SplitMeter
                  formatValue={formatMoney}
                  parts={[
                    { label: t('rewashPage.metrics.penalty'), value: data.totals.penalty, color: 'var(--c6)' },
                    { label: t('rewashPage.metrics.payBack'), value: data.totals.payBack, color: 'var(--c3)' },
                  ]}
                />
              }
            />
          </div>

          <div className="grid gap-4 lg:grid-cols-3">
            <Card className="min-w-0 lg:col-span-2">
              <CardContent className="p-0">
                <div className="px-4 pb-2 pt-4">
                  <h2 className="text-sm font-semibold">{t('rewashPage.workers.title')}</h2>
                  <p className="text-xs text-muted-foreground">{t('rewashPage.workers.hint')}</p>
                </div>
                {/* Telefonda jadval o'rniga ro'yxat — 390px ga 6 ustun sig'maydi. */}
                <ul className="divide-y divide-border/60 md:hidden">
                  {data.workers.map((w) => (
                    <WorkerItem
                      key={w.workerId}
                      worker={w}
                      withLimit={withLimit}
                      active={selected?.workerId === w.workerId}
                      onSelect={() =>
                        setWorker(selected?.workerId === w.workerId ? null : w.workerId)
                      }
                    />
                  ))}
                </ul>
                <Table className="hidden md:table">
                  <TableHeader>
                    <TableRow>
                      <TableHead>{t('rewashPage.workers.worker')}</TableHead>
                      <TableHead className="text-right">{t('rewashPage.workers.returns')}</TableHead>
                      <TableHead className="text-right">{t('rewashPage.workers.total')}</TableHead>
                      {withLimit ? <TableHead>{t('rewashPage.workers.limit')}</TableHead> : null}
                      <TableHead className="w-10" />
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {data.workers.map((w) => (
                      <WorkerRow
                        key={w.workerId}
                        worker={w}
                        withLimit={withLimit}
                        active={selected?.workerId === w.workerId}
                        onSelect={() =>
                          setWorker(selected?.workerId === w.workerId ? null : w.workerId)
                        }
                      />
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>

            <ReasonsCard reasons={data.reasons} />
          </div>

          <EventsCard
            events={events}
            reasons={data.reasons}
            selected={selected}
            onClear={() => setWorker(null)}
          />
        </>
      )}
    </div>
  );
}

function MonthSwitch({
  label,
  canNext,
  onPrev,
  onNext,
  onCurrent,
}: {
  label: string;
  canNext: boolean;
  onPrev: () => void;
  onNext: () => void;
  onCurrent?: () => void;
}) {
  const { t } = useTranslation();
  return (
    <div className="flex items-center gap-2">
      <div className="flex items-center rounded-xl border border-border/70 bg-card p-0.5 shadow-sm">
        <Button
          variant="ghost"
          size="icon"
          className="size-8"
          onClick={onPrev}
          aria-label={t('rewashPage.prevMonth')}
        >
          <ChevronLeft className="size-4" />
        </Button>
        <span className="min-w-32 px-1 text-center text-sm font-semibold">{label}</span>
        <Button
          variant="ghost"
          size="icon"
          className="size-8"
          disabled={!canNext}
          onClick={onNext}
          aria-label={t('rewashPage.nextMonth')}
        >
          <ChevronRight className="size-4" />
        </Button>
      </div>
      {onCurrent ? (
        <Button variant="ghost" size="sm" onClick={onCurrent}>
          {t('rewashPage.currentMonth')}
        </Button>
      ) : null}
    </div>
  );
}

/**
 * Amaldagi qoida — BIR qator: ma'nosi jumla bilan va summasi. To'liq
 * qoida, tarix va tahrir «Qoida» bo'limida. Kutilayotgan o'zgarish bo'lsa
 * u ham shu yerda aytiladi — rahbar natijaga qarab turib bilsin.
 */
function RuleStrip({
  rule,
  pending,
  onOpenRule,
}: {
  rule: RewashRule;
  pending: RewashRule | null;
  onOpenRule: () => void;
}) {
  const { t } = useTranslation();
  const { formatDateAbsolute } = useFormatDate();
  const sentence = rewashRuleSentence(rule);
  return (
    <div className="space-y-2">
      <button
        type="button"
        onClick={onOpenRule}
        className="flex w-full items-center gap-3 rounded-xl border border-border/60 bg-card px-4 py-3 text-left shadow-sm transition-colors hover:bg-muted/40"
      >
        <span
          className={cn(
            'flex size-9 shrink-0 items-center justify-center rounded-lg',
            rule.enabled ? 'bg-primary/10 text-primary' : 'bg-muted text-muted-foreground',
          )}
        >
          <ShieldCheck className="size-4" strokeWidth={1.75} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
            {t('rewashPage.rule.current')}
          </span>
          <span className="block text-sm font-medium leading-snug">
            {t(sentence.key, sentence.params)}
          </span>
        </span>
        {rule.enabled ? (
          <Badge variant="muted" className="hidden shrink-0 font-semibold tabular-nums sm:inline-flex">
            {formatMoney(rule.amount)}
          </Badge>
        ) : null}
        <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
      </button>
      {pending ? (
        <InfoCallout tone="info" icon={CalendarClock} title={t('rewashPage.pending.bannerTitle')}>
          {t('rewashPage.pending.bannerText', {
            date: formatDateAbsolute(pending.effectiveFrom!),
            rule: t(rewashRuleSentence(pending).key, rewashRuleSentence(pending).params),
          })}
        </InfoCallout>
      ) : null}
    </div>
  );
}

function WorkerRow({
  worker: w,
  withLimit,
  active,
  onSelect,
}: {
  worker: RewashWorkerRow;
  withLimit: boolean;
  active: boolean;
  onSelect: () => void;
}) {
  const { t } = useTranslation();
  const labels = useLabels();
  return (
    <TableRow
      className={cn('cursor-pointer', active && 'bg-primary/5 hover:bg-primary/10')}
      onClick={onSelect}
      aria-selected={active}
    >
      <TableCell>
        <div className="flex items-center gap-2">
          {active ? <span className="size-1.5 shrink-0 rounded-full bg-primary" /> : null}
          <div className="min-w-0">
            <p className="truncate font-medium">{w.name}</p>
            <p className="text-xs text-muted-foreground">{labels.roles[w.role] ?? w.role}</p>
          </div>
        </div>
      </TableCell>
      <TableCell className="text-right">
        <ReturnsCount worker={w} />
      </TableCell>
      {/* Jami + bo'linish bitta katakda — alohida ustunlar jadvalni
          sig'dirmay, «Limit» ustunini kesib qo'yardi. */}
      <TableCell className="text-right">
        <p className="font-semibold tabular-nums">{formatMoney(w.total)}</p>
        <SplitLine penalty={w.penalty} payBack={w.payBack} />
      </TableCell>
      {withLimit ? (
        <TableCell>
          <LimitBadge limit={w.limit} />
        </TableCell>
      ) : null}
      <TableCell className="pr-3">
        <Button
          asChild
          variant="ghost"
          size="icon"
          className="size-8 text-muted-foreground"
          title={t('rewashPage.workers.openAccount')}
        >
          <Link
            to={`/users/${w.workerId}?tab=account&filter=penalty`}
            onClick={(e) => e.stopPropagation()}
            aria-label={t('rewashPage.workers.openAccount')}
          >
            <ArrowUpRight className="size-4" />
          </Link>
        </Button>
      </TableCell>
    </TableRow>
  );
}

function LimitBadge({ limit }: { limit: RewashLimit | null }) {
  const { t } = useTranslation();
  const view = rewashLimitView(limit);
  if (!view) return null;
  return (
    <Badge variant={view.tone} className="whitespace-nowrap">
      {t(view.key, view.params)}
    </Badge>
  );
}

/** Qaytish ohangi: 5% gacha — odatiy, 10% gacha — e'tibor, undan ko'pi — qizil. */
function rateTone(rate: number | null): 'default' | 'amber' | 'red' {
  if (rate == null || rate < 5) return 'default';
  return rate < 10 ? 'amber' : 'red';
}

/** «2 / 14 · 14%» — qaytgani nechtasidan ekanini ko'rsatadi (sifat konteksti). */
function ReturnsCount({ worker: w }: { worker: RewashWorkerRow }) {
  const tone = rateTone(w.rate);
  return (
    <div className="tabular-nums">
      <span className="font-medium">{w.returns}</span>
      {w.handled != null ? <span className="text-muted-foreground"> / {w.handled}</span> : null}
      {w.rate != null ? (
        <p
          className={cn(
            'text-[11px]',
            tone === 'red'
              ? 'text-red-600 dark:text-red-400'
              : tone === 'amber'
                ? 'text-amber-600 dark:text-amber-400'
                : 'text-muted-foreground',
          )}
        >
          {w.rate}%
        </p>
      ) : null}
    </div>
  );
}

/** «Nega?» — rahbar nimani tuzatishi kerakligini ko'radi. */
function ReasonsCard({ reasons }: { reasons: { category: string; count: number }[] }) {
  const { t } = useTranslation();
  const labels = useLabels();
  return (
    <ChartCard title={t('rewashPage.reasons.title')} subtitle={t('rewashPage.reasons.hint')}>
      <RankedList
        items={reasons.map((r) => ({
          label: labels.rewashCategories[r.category] ?? r.category,
          value: r.count,
        }))}
        formatValue={(n) => t('rewashPage.reasons.count', { count: n })}
      />
    </ChartCard>
  );
}

/** Jarima va ish haqi bo'linishi — nol qism yozilmaydi («Jarima 0 so'm» shovqin). */
function SplitLine({ penalty, payBack }: { penalty: number; payBack: number }) {
  const { t } = useTranslation();
  const parts = [
    penalty > 0 ? t('rewashPage.split.penalty', { amount: formatMoney(penalty) }) : null,
    payBack > 0 ? t('rewashPage.split.payBack', { amount: formatMoney(payBack) }) : null,
  ].filter(Boolean);
  return parts.length ? (
    <p className="whitespace-nowrap text-[11px] tabular-nums text-muted-foreground">
      {joinLabels(parts)}
    </p>
  ) : null;
}

/** Telefon: xodim qatori (jadval o'rniga). Ism to'liq ko'rinsin — bo'linish uning ostida. */
function WorkerItem({
  worker: w,
  withLimit,
  active,
  onSelect,
}: {
  worker: RewashWorkerRow;
  withLimit: boolean;
  active: boolean;
  onSelect: () => void;
}) {
  const { t } = useTranslation();
  const labels = useLabels();
  return (
    <li
      className={cn('flex items-center gap-3 px-4 py-3', active && 'bg-primary/5')}
      onClick={onSelect}
      aria-selected={active}
    >
      <div className="min-w-0 flex-1 space-y-0.5">
        <p className="text-sm font-medium">{w.name}</p>
        <p className="text-xs text-muted-foreground">
          {labels.roles[w.role] ?? w.role}, {lowerFirst(t('rewashPage.workers.returns'))}: {w.returns}
          {w.handled != null ? ` / ${w.handled}` : ''}
          {w.rate != null ? ` (${w.rate}%)` : ''}
        </p>
        <SplitLine penalty={w.penalty} payBack={w.payBack} />
      </div>
      <div className="shrink-0 text-right">
        <p className="text-sm font-semibold tabular-nums">{formatMoney(w.total)}</p>
        {withLimit ? (
          <div className="mt-1">
            <LimitBadge limit={w.limit} />
          </div>
        ) : null}
      </div>
      <Link
        to={`/users/${w.workerId}?tab=account&filter=penalty`}
        onClick={(e) => e.stopPropagation()}
        aria-label={t('rewashPage.workers.openAccount')}
        className="flex size-8 shrink-0 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted"
      >
        <ArrowUpRight className="size-4" />
      </Link>
    </li>
  );
}

// ─── Qaytarishlar tarixi ───────────────────────────────────────────

interface DayGroup {
  key: string;
  label: string;
  items: RewashEvent[];
  total: number;
}

/**
 * Kun bo'yicha guruh (biznes kuni). Har qatorda «Kecha 23:28» takrorlanishi
 * o'rniga kun bir marta sarlavhada — u yerda o'sha kunning qaytishlari soni
 * va ushlangan summa; qatorda faqat soat.
 */
function useDayGroups(events: RewashEvent[]): DayGroup[] {
  const { formatDate } = useFormatDate();
  const groups: DayGroup[] = [];
  for (const e of events) {
    const key = toDatetimeLocalValue(e.returnedAt).slice(0, 10);
    let g = groups[groups.length - 1];
    if (!g || g.key !== key) {
      g = { key, label: formatDate(e.returnedAt), items: [], total: 0 };
      groups.push(g);
    }
    g.items.push(e);
    g.total += e.charges.reduce((s, c) => s + c.penalty + c.payBack, 0);
  }
  return groups;
}

const timeOf = (iso: string) => toDatetimeLocalValue(iso).slice(11, 16);

/** Sabab rangi — «Asosiy sabablar» grafigidagi bilan BIR XIL (ko'z ikkalasini bog'laydi). */
function reasonColors(reasons: { category: string }[]): Map<string, string> {
  return new Map(reasons.map((r, i) => [r.category, SERIES[i % SERIES.length]!]));
}

function EventsCard({
  events,
  reasons,
  selected,
  onClear,
}: {
  events: RewashEvent[];
  reasons: { category: string; count: number }[];
  selected: RewashWorkerRow | null;
  onClear: () => void;
}) {
  const { t } = useTranslation();
  const groups = useDayGroups(events);
  const colors = reasonColors(reasons);
  const highlight = selected?.workerId ?? null;
  return (
    <Card className={CHART_PALETTE}>
      <CardContent className="p-0">
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 pb-3 pt-4">
          <div>
            <h2 className="text-sm font-semibold">
              {t('rewashPage.events.title')}
              <span className="ml-1.5 font-normal text-muted-foreground">{events.length}</span>
            </h2>
            <p className="text-xs text-muted-foreground">{t('rewashPage.events.hint')}</p>
          </div>
          {selected ? (
            <Button variant="secondary" size="sm" className="h-7 gap-1 rounded-full" onClick={onClear}>
              {selected.name}
              <X className="size-3.5" />
            </Button>
          ) : null}
        </div>

        {/* Telefon — kartochka ro'yxati. */}
        <div className="md:hidden">
          {groups.map((g) => (
            <section key={g.key}>
              <DayHeader group={g} />
              <ul className="divide-y divide-border/60">
                {g.items.map((e) => (
                  <li key={`${e.orderItemId}-${e.returnedAt}`} className="space-y-2.5 px-4 py-3">
                    <div className="flex items-start justify-between gap-2">
                      <ItemCell event={e} />
                      <span className="shrink-0 text-xs tabular-nums text-muted-foreground">
                        {timeOf(e.returnedAt)}
                      </span>
                    </div>
                    <ReasonCell event={e} color={colors.get(e.category || 'other')} />
                    <SourceCell event={e} />
                    <Charges event={e} highlight={highlight} />
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>

        {/* Kompyuter — oddiy jadval: har qatorda sana va soat ustma-ust. Jadval
            ichidagi kun sarlavhalari qatorlarni siljitib, ko'rinishni buzardi. */}
        <Table className="hidden md:table">
          <TableHeader>
            <TableRow>
              <TableHead>{t('rewashPage.events.date')}</TableHead>
              <TableHead>{t('rewashPage.events.item')}</TableHead>
              <TableHead>{t('rewashPage.events.reason')}</TableHead>
              <TableHead className="hidden lg:table-cell">{t('rewashPage.events.source')}</TableHead>
              <TableHead className="min-w-56">{t('rewashPage.events.charged')}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {events.map((e) => (
              <TableRow key={`${e.orderItemId}-${e.returnedAt}`}>
                <TableCell className="whitespace-nowrap">
                  <DateCell iso={e.returnedAt} />
                </TableCell>
                <TableCell>
                  <ItemCell event={e} />
                </TableCell>
                <TableCell className="max-w-64">
                  <ReasonCell event={e} color={colors.get(e.category || 'other')} />
                </TableCell>
                <TableCell className="hidden lg:table-cell">
                  <SourceCell event={e} />
                </TableCell>
                <TableCell>
                  <Charges event={e} highlight={highlight} />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}

/** Sana (Bugun / Kecha / 1-oktabr) va ostida soat. */
function DateCell({ iso }: { iso: string }) {
  const { formatDate } = useFormatDate();
  return (
    <div>
      <p className="text-sm font-medium">{formatDate(iso)}</p>
      <p className="text-xs tabular-nums text-muted-foreground">{timeOf(iso)}</p>
    </div>
  );
}

function DayHeader({ group: g }: { group: DayGroup }) {
  const { t } = useTranslation();
  return (
    <div className="flex items-center justify-between gap-3 border-y border-border/50 bg-muted/40 px-4 py-2 text-xs">
      <span className="font-semibold text-foreground">{g.label}</span>
      <span className="tabular-nums text-muted-foreground">
        {t('rewashPage.events.dayTotal', { count: g.items.length, amount: formatMoney(g.total) })}
      </span>
    </div>
  );
}

/** Gilam: buyurtma va buyum kodi, xizmat, hozirgi holati (nuqta bilan — belgi emas). */
function ItemCell({ event: e }: { event: RewashEvent }) {
  const labels = useLabels();
  return (
    <div className="space-y-1">
      <div className="flex flex-wrap items-center gap-1">
        {e.orderNumber != null ? <OrderNumberChip orderId={e.orderId} orderNumber={e.orderNumber} /> : null}
        {e.shortId ? (
          <ItemShortIdChip orderId={e.orderId} orderItemId={e.orderItemId} shortId={e.shortId} />
        ) : null}
      </div>
      <p className="flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
        {e.serviceName ? <span>{e.serviceName}</span> : null}
        {e.itemStatus ? (
          <span className="inline-flex items-center gap-1">
            <span
              className={cn(
                'size-1.5 rounded-full',
                e.itemStatus === 'completed' || e.itemStatus === 'packaged'
                  ? 'bg-emerald-500'
                  : 'bg-amber-500',
              )}
            />
            {labels.orderStatus[e.itemStatus] ?? e.itemStatus}
          </span>
        ) : null}
      </p>
    </div>
  );
}

/** Sabab: toifa (grafik rangidagi nuqta bilan) va izoh — qo'shtirnoqda, ohista. */
function ReasonCell({ event: e, color }: { event: RewashEvent; color?: string }) {
  const labels = useLabels();
  const category = labels.rewashCategories[e.category || 'other'] ?? e.category;
  return (
    <div className="space-y-0.5">
      <p className="flex items-center gap-1.5 text-sm font-medium">
        <span className="size-2 shrink-0 rounded-full" style={{ backgroundColor: color }} />
        {category}
      </p>
      {e.reason ? (
        <p className="pl-3.5 text-xs leading-snug text-muted-foreground">«{e.reason}»</p>
      ) : null}
    </div>
  );
}

/** Qayerdan: ikonka + yorliq, ostida kim qaytargani. Har qatorda rangli belgi shovqin edi. */
function SourceCell({ event: e }: { event: RewashEvent }) {
  const { t } = useTranslation();
  const labels = useLabels();
  const client = e.source === 'client';
  const Icon = client ? UserRound : Factory;
  const who = withRole(e.returnedByName, e.returnedByRole ? labels.roles[e.returnedByRole] : null);
  return (
    <div className="flex items-start gap-2">
      <span
        className={cn(
          'mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-md',
          client
            ? 'bg-amber-500/10 text-amber-600 dark:text-amber-400'
            : 'bg-sky-500/10 text-sky-600 dark:text-sky-400',
        )}
      >
        <Icon className="size-3.5" strokeWidth={2} />
      </span>
      <div className="min-w-0">
        <p className="text-sm">
          {client ? t('reports.workforce.returnFromClient') : t('reports.workforce.returnFromShop')}
        </p>
        {who ? <p className="text-[11px] leading-snug text-muted-foreground">{who}</p> : null}
      </div>
    </div>
  );
}

/**
 * Kimdan qancha ushlandi va NEGA: avatar, ism, summa; ostida jarima/ish
 * haqi bo'linishi yoki jarima yo'qligining sababi (limit ichida, ulushi
 * 0%, bekor qilingan). Tanlangan xodimdan boshqasi so'nadi.
 */
function Charges({ event: e, highlight }: { event: RewashEvent; highlight: string | null }) {
  const { t } = useTranslation();
  return (
    <div className="space-y-2">
      {e.charges.map((c) => {
        const noteKey = rewashChargeNoteKey(c.status);
        const total = c.penalty + c.payBack;
        return (
          <div key={c.workerId} className={cn(highlight && highlight !== c.workerId && 'opacity-40')}>
            <div className="min-w-0">
              <div className="flex items-baseline justify-between gap-3">
                <span className="truncate text-sm font-medium">{c.name}</span>
                <span className="whitespace-nowrap text-sm font-semibold tabular-nums">
                  {total > 0 ? formatMoney(total) : '—'}
                </span>
              </div>
              <p className="text-[11px] leading-snug text-muted-foreground">
                {joinLabels([
                  c.penalty > 0 ? t('rewashPage.split.penalty', { amount: formatMoney(c.penalty) }) : null,
                  noteKey ? t(noteKey) : null,
                  c.payBack > 0 ? t('rewashPage.split.payBack', { amount: formatMoney(c.payBack) }) : null,
                ])}
              </p>
            </div>
          </div>
        );
      })}
    </div>
  );
}
