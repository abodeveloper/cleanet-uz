import { joinSentences } from '@/modules/text/join-text';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  CalendarX2,
  CheckCircle2,
  ChevronRight,
  History,
  TrendingDown,
  TrendingUp,
  type LucideIcon,
} from 'lucide-react';
import { CompactEmpty } from '@/components/finance/CompactEmpty';
import { LoadingState } from '@/components/common';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { useFormatDate, useTranslation } from '@/i18n';
import { cn, formatMoney } from '@/lib/utils';
import { moneyPlaceLabel } from '@/modules/money';
import {
  closeDaysSummary,
  closeDayVerdict,
  useCashCloseHistory,
  type CashCloseHistoryRow,
  type CloseDayKind,
} from '@/modules/reports';

const PERIODS = ['month', 'prevMonth', 'days90'] as const;
type Period = (typeof PERIODS)[number];

const iso = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

function rangeOf(period: Period): { from: string; to: string } {
  const now = new Date();
  if (period === 'prevMonth') {
    return {
      from: iso(new Date(now.getFullYear(), now.getMonth() - 1, 1)),
      to: iso(new Date(now.getFullYear(), now.getMonth(), 0)),
    };
  }
  if (period === 'days90') {
    const from = new Date(now);
    from.setDate(from.getDate() - 89);
    return { from: iso(from), to: iso(now) };
  }
  return { from: iso(new Date(now.getFullYear(), now.getMonth(), 1)), to: iso(now) };
}

/** Kun turining belgisi va rangi. Hal qilingan farq — so'nik (ish tugagan). */
const KIND_ICON: Record<CloseDayKind, LucideIcon> = {
  ok: CheckCircle2,
  shortage: TrendingDown,
  surplus: TrendingUp,
  unclosed: CalendarX2,
};
const KIND_TONE: Record<CloseDayKind, string> = {
  ok: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-400/15 dark:text-emerald-400',
  shortage: 'bg-red-100 text-red-700 dark:bg-red-400/15 dark:text-red-400',
  surplus: 'bg-amber-100 text-amber-700 dark:bg-amber-400/15 dark:text-amber-400',
  unclosed: 'bg-amber-100 text-amber-700 dark:bg-amber-400/15 dark:text-amber-400',
};
const KIND_TEXT: Record<CloseDayKind, string> = {
  ok: 'text-foreground',
  shortage: 'text-destructive',
  surplus: 'text-amber-700 dark:text-amber-400',
  unclosed: 'text-amber-700 dark:text-amber-400',
};

/**
 * «Yopilgan kunlar» — har kun kassa qanday yopilgani.
 *
 * Ekran avval XULOSANI so'z bilan aytadi («2 ta kun diqqat talab qiladi»),
 * keyin har kunni BITTA GAP bilan («50 000 so'm kam chiqdi»); raqamlar —
 * uning isboti, ikkinchi qatorda. Ilgari to'rtta raqamli karta va uch pul
 * ustunli jadval turardi: foydalanuvchi «hech narsaga tushunmayapman» degan
 * — muammoli kun ham, yaxshi kun ham bir xil ko'rinar, «menga nima qilish
 * kerak?» degan savolga javobni o'zi hisoblab topishi kerak edi.
 *
 * Odatiy ko'rinish — «Diqqat kerak» (hal qilinmagan farq va yopilmagan
 * kunlar); hammasi joyida bo'lsa «Hammasi» ochiladi. Hukm BITTA sof
 * funksiyada (`closeDayVerdict`) — mobil ham shuni ishlatadi.
 */
export function CashCloseHistory({
  onOpenDay,
}: {
  onOpenDay: (date: string, placeId: string) => void;
}) {
  const { t } = useTranslation();
  const { formatDate } = useFormatDate();
  const [period, setPeriod] = useState<Period>('month');
  // `null` — odam tanlamagan: diqqat kerak kun bo'lsa o'sha, bo'lmasa hammasi.
  const [view, setView] = useState<'attention' | 'all' | null>(null);
  const { data, isLoading } = useCashCloseHistory(rangeOf(period));

  const placeName = (p: CashCloseHistoryRow['place']) => {
    const l = moneyPlaceLabel(p);
    return t(l.key, l.params);
  };
  const all = data?.rows ?? [];
  const summary = closeDaysSummary(all);
  const activeView = view ?? (summary.attention > 0 ? 'attention' : 'all');
  const rows = all.filter((r) => activeView === 'all' || closeDayVerdict(r).attention);
  const manyPlaces = new Set(all.map((r) => r.place.id)).size > 1;
  const totals = data?.totals;

  return (
    <div className="space-y-5">
      <div className="flex rounded-lg bg-muted p-0.5 text-sm sm:w-fit">
        {PERIODS.map((p) => (
          <button
            key={p}
            type="button"
            onClick={() => setPeriod(p)}
            className={cn(
              'flex-1 rounded-md px-3 py-1.5 font-medium transition-colors sm:flex-none',
              p === period ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground',
            )}
          >
            {t(`finance.cashClose.history.period.${p}`)}
          </button>
        ))}
      </div>

      {isLoading || !totals ? (
        <LoadingState kind="data" />
      ) : !all.length ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-3 px-6 py-12 text-center">
            <span className="flex size-12 items-center justify-center rounded-2xl bg-muted text-muted-foreground">
              <History className="size-6" />
            </span>
            <p className="max-w-md text-sm text-muted-foreground">
              {t('finance.cashClose.history.empty')}
            </p>
            <Button asChild variant="outline">
              <Link to="/finance/cash-close">{t('nav.cashClose')}</Link>
            </Button>
          </CardContent>
        </Card>
      ) : (
        <>
          {/* XULOSA — bitta jumla; ostida faqat hal qilinmagan narsalar. */}
          <Card>
            <CardContent className="flex items-start gap-4 p-5">
              <span
                className={cn(
                  'flex size-12 shrink-0 items-center justify-center rounded-2xl',
                  summary.attention ? KIND_TONE.unclosed : KIND_TONE.ok,
                )}
              >
                {summary.attention ? (
                  <AlertTriangle className="size-6" strokeWidth={1.75} />
                ) : (
                  <CheckCircle2 className="size-6" strokeWidth={1.75} />
                )}
              </span>
              <div className="min-w-0 space-y-2">
                <div>
                  <p className="text-lg font-semibold tracking-tight">
                    {summary.attention
                      ? t('finance.cashClose.history.summary.attention', { count: summary.attention })
                      : t('finance.cashClose.history.summary.allGood')}
                  </p>
                  <p className="text-sm text-muted-foreground">
                    {t('finance.cashClose.history.summary.ok', {
                      ok: summary.okDays,
                      total: summary.total,
                    })}
                  </p>
                </div>
                {summary.attention ? (
                  <ul className="flex flex-wrap gap-2 text-sm">
                    {summary.openShortageDays ? (
                      <Fact tone="shortage">
                        {t('finance.cashClose.history.fact.shortage', {
                          amount: formatMoney(summary.openShortage),
                          count: summary.openShortageDays,
                        })}
                      </Fact>
                    ) : null}
                    {summary.unclosedDays ? (
                      <Fact tone="unclosed">
                        {t('finance.cashClose.history.fact.unclosed', { count: summary.unclosedDays })}
                      </Fact>
                    ) : null}
                    {summary.openSurplusDays ? (
                      <Fact tone="surplus">
                        {t('finance.cashClose.history.fact.surplus', {
                          amount: formatMoney(summary.openSurplus),
                          count: summary.openSurplusDays,
                        })}
                      </Fact>
                    ) : null}
                  </ul>
                ) : null}
                {/* Davr jami — so'nik: bu ma'lumot, ish emas. */}
                {Number(totals.shortage) > 0 ? (
                  <p className="text-xs text-muted-foreground">
                    {t('finance.cashClose.history.summary.totals', {
                      shortage: formatMoney(Number(totals.shortage)),
                      penalized: formatMoney(Number(totals.penalized)),
                    })}
                  </p>
                ) : null}
              </div>
            </CardContent>
          </Card>

          <div className="space-y-3">
            <div className="flex w-fit rounded-lg bg-muted p-0.5 text-sm">
              {(['attention', 'all'] as const).map((v) => (
                <button
                  key={v}
                  type="button"
                  onClick={() => setView(v)}
                  className={cn(
                    'rounded-md px-3 py-1.5 font-medium transition-colors',
                    v === activeView ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground',
                  )}
                >
                  {t(`finance.cashClose.history.view.${v}`, {
                    count: v === 'attention' ? summary.attention : summary.total,
                  })}
                </button>
              ))}
            </div>

            <Card className="overflow-hidden">
              {!rows.length ? (
                <CompactEmpty icon={CheckCircle2} text={t('finance.cashClose.history.emptyIssues')} />
              ) : (
                <ul className="divide-y divide-border/60">
                  {rows.map((r) => (
                    <DayRow
                      key={`${r.place.id}:${r.date}`}
                      row={r}
                      date={formatDate(r.date)}
                      place={manyPlaces ? placeName(r.place) : null}
                      onOpen={() => onOpenDay(r.date, r.place.id)}
                    />
                  ))}
                </ul>
              )}
            </Card>
          </div>
        </>
      )}
    </div>
  );
}

function Fact({ tone, children }: { tone: CloseDayKind; children: React.ReactNode }) {
  return (
    <li className={cn('rounded-lg px-2.5 py-1 font-medium', KIND_TONE[tone])}>{children}</li>
  );
}

/** Bir kun — bitta gap: nima bo'ldi, isboti, sababi va hozirgi holati. */
function DayRow({
  row: r,
  date,
  place,
  onOpen,
}: {
  row: CashCloseHistoryRow;
  date: string;
  place: string | null;
  onOpen: () => void;
}) {
  const { t } = useTranslation();
  const v = closeDayVerdict(r);
  const Icon = KIND_ICON[v.kind];
  // Hal qilingan farq — ish tugagan: rangsiz, e'tiborni tortmaydi.
  const settled = (v.kind === 'shortage' || v.kind === 'surplus') && !v.attention;
  const headline =
    v.kind === 'ok'
      ? t('finance.cashClose.history.row.ok')
      : v.kind === 'unclosed'
        ? t('finance.cashClose.history.row.unclosed')
        : t(`finance.cashClose.history.row.${v.kind}`, { amount: formatMoney(v.amount) });
  const detail =
    v.kind === 'unclosed'
      ? t('finance.cashClose.history.row.unclosedDetail')
      : v.kind === 'ok'
        ? t('finance.cashClose.history.row.okDetail', { amount: formatMoney(Number(r.counted ?? 0)) })
        : r.expected != null
          ? t('finance.cashClose.history.row.compare', {
              expected: formatMoney(Number(r.expected)),
              counted: formatMoney(Number(r.counted ?? 0)),
            })
          : null;

  // Holat belgisi: keng ekranda o'ngda, telefonda matn ostida (o'ngda
  // tursa matn ustuni torayib, har so'z alohida qatorga tushardi).
  const stateBadge = (
    <>
      {v.kind === 'unclosed' ? (
        <Badge variant="warning" className="whitespace-nowrap">
          {t('finance.cashClose.history.state.close')}
        </Badge>
      ) : v.state === 'open' ? (
        <Badge variant={v.kind === 'shortage' ? 'danger' : 'warning'} className="whitespace-nowrap">
          {/* Qisman hal qilingan bo'lsa — aynan qancha qolgani. */}
          {v.unresolved + 0.01 < v.amount
            ? t('finance.cashClose.history.state.left', { amount: formatMoney(v.unresolved) })
            : t('finance.cashClose.history.state.open')}
        </Badge>
      ) : v.state !== 'none' ? (
        <Badge variant="muted" className="whitespace-nowrap">
          {t(`finance.cashClose.history.state.${v.state}`)}
        </Badge>
      ) : null}
    </>
  );

  return (
    <li>
      <button
        type="button"
        onClick={onOpen}
        className="flex w-full items-start gap-4 px-4 py-3.5 text-left transition-colors hover:bg-muted/40 focus-visible:bg-muted/40 focus-visible:outline-none sm:px-5"
      >
        <span
          className={cn(
            'mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-xl',
            settled ? 'bg-muted text-muted-foreground' : KIND_TONE[v.kind],
          )}
        >
          <Icon className="size-[18px]" strokeWidth={1.75} />
        </span>
        <span className="min-w-0 flex-1 space-y-0.5">
          <span className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
            <span
              className={cn(
                'text-sm font-semibold',
                settled ? 'text-foreground' : KIND_TEXT[v.kind],
              )}
            >
              {headline}
            </span>
            <span className="text-sm text-muted-foreground">
              {[date, place].filter(Boolean).join(', ')}
            </span>
          </span>
          <span className="block text-sm text-muted-foreground">
            {joinSentences([detail, r.closedByName && t('finance.cashClose.history.row.closedBy', { name: r.closedByName })])}
          </span>
          {r.note && v.kind !== 'ok' ? (
            <span className="block text-sm text-muted-foreground">
              {t('finance.cashClose.history.row.reason', { note: r.note })}
            </span>
          ) : null}
          <span className="block pt-1 sm:hidden">{stateBadge}</span>
        </span>
        <span className="flex shrink-0 items-center gap-2 self-center">
          <span className="hidden sm:inline-flex">{stateBadge}</span>
          <ChevronRight className="size-4 text-muted-foreground" />
        </span>
      </button>
    </li>
  );
}
