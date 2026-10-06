import { useState } from 'react';
import {
  CalendarCheck,
  CalendarX2,
  ChevronRight,
  HandCoins,
  History,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import { MetricCard } from '@/pages/dashboard/_components';
import { CompactEmpty } from '@/components/finance/CompactEmpty';
import { LoadingState } from '@/components/common';
import { Button } from '@/components/ui/button';
import { Link } from 'react-router-dom';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { useFormatDate, useTranslation } from '@/i18n';
import { cn, formatMoney } from '@/lib/utils';
import { moneyPlaceLabel } from '@/modules/money';
import { useCashCloseHistory, type CashCloseHistoryRow } from '@/modules/reports';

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

/**
 * Yopishlar TARIXI — «qaysi kunda kamomad chiqdi?» degan savolga javob.
 *
 * Ilgari bunday ko'rinish yo'q edi: farq yozilardi-yu, uni topish uchun har
 * kunni bittalab ochish kerak edi. Bu yerda har kun × kassa bir qator:
 * bo'lishi kerak, sanalgan, FARQ, kim yopdi, sababi va shu kamomaddan
 * xodimdan undirilgani. Tepada davr bo'yicha jami. Kassada harakat bo'lgan,
 * lekin yopilmagan kunlar ham shu ro'yxatda — aks holda ular ko'rinmasdi.
 * Qator bosilsa o'sha kun ochiladi.
 */
export function CashCloseHistory({
  onOpenDay,
}: {
  onOpenDay: (date: string, placeId: string) => void;
}) {
  const { t } = useTranslation();
  const { formatDate } = useFormatDate();
  const [period, setPeriod] = useState<Period>('month');
  const [onlyIssues, setOnlyIssues] = useState(false);
  const { data, isLoading } = useCashCloseHistory(rangeOf(period));

  const placeName = (p: CashCloseHistoryRow['place']) => {
    const l = moneyPlaceLabel(p);
    return t(l.key, l.params);
  };
  const isIssue = (r: CashCloseHistoryRow) =>
    r.status === 'unclosed' || Math.abs(Number(r.difference ?? 0)) >= 0.01;
  const rows = (data?.rows ?? []).filter((r) => !onlyIssues || isIssue(r));
  const manyPlaces = new Set((data?.rows ?? []).map((r) => r.place.id)).size > 1;
  const totals = data?.totals;
  const shortageDays = (data?.rows ?? []).filter((r) => Number(r.difference ?? 0) < -0.005).length;
  const surplusDays = (data?.rows ?? []).filter((r) => Number(r.difference ?? 0) > 0.005).length;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex rounded-lg bg-muted p-0.5 text-sm">
          {PERIODS.map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => setPeriod(p)}
              className={cn(
                'rounded-md px-3 py-1.5 font-medium transition-colors',
                p === period ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground',
              )}
            >
              {t(`finance.cashClose.history.period.${p}`)}
            </button>
          ))}
        </div>
        <label className="flex cursor-pointer items-center gap-2 text-sm text-muted-foreground">
          <input
            type="checkbox"
            checked={onlyIssues}
            onChange={(e) => setOnlyIssues(e.target.checked)}
            className="size-4 accent-primary"
          />
          {t('finance.cashClose.history.onlyIssues')}
        </label>
      </div>

      {isLoading || !totals ? (
        <LoadingState />
      ) : !data?.rows.length ? (
        // Bo'sh davrda to'rtta «0 so'm» kartasi hech narsa aytmasdi —
        // bitta aniq jumla.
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
          {/* Davr bir qatorda: kamomad → ortiqcha → undirilgan → yopilmagan. */}
          {/* Davr ko'rsatkichlari — umumiy `MetricCard`: ikonka, yorliq, qiymat
              va necha kunda bo'lgani. Ilgari jadval kataklariga o'xshagan
              rangsiz qator edi. */}
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <MetricCard
              icon={TrendingDown}
              tone={shortageDays ? 'red' : 'default'}
              label={t('finance.cashClose.history.shortage')}
              value={
                <span className={cn('text-xl font-semibold tabular-nums', shortageDays && 'text-destructive')}>
                  {formatMoney(Number(totals.shortage))}
                </span>
              }
              sub={shortageDays ? t('finance.cashClose.history.daysCount', { count: shortageDays }) : t('finance.cashClose.history.none')}
            />
            <MetricCard
              icon={TrendingUp}
              tone={surplusDays ? 'amber' : 'default'}
              label={t('finance.cashClose.history.surplus')}
              value={
                <span className={cn('text-xl font-semibold tabular-nums', surplusDays && 'text-amber-700 dark:text-amber-400')}>
                  {formatMoney(Number(totals.surplus))}
                </span>
              }
              sub={surplusDays ? t('finance.cashClose.history.daysCount', { count: surplusDays }) : t('finance.cashClose.history.none')}
            />
            <MetricCard
              icon={HandCoins}
              tone={Number(totals.penalized) > 0 ? 'violet' : 'default'}
              label={t('finance.cashClose.history.penalized')}
              value={<span className="text-xl font-semibold tabular-nums">{formatMoney(Number(totals.penalized))}</span>}
              sub={
                Number(totals.shortage) > 0
                  ? t('finance.cashClose.history.penalizedOf', {
                      rest: formatMoney(Math.max(0, Number(totals.shortage) - Number(totals.penalized))),
                    })
                  : undefined
              }
            />
            <MetricCard
              icon={totals.unclosedDays ? CalendarX2 : CalendarCheck}
              tone={totals.unclosedDays ? 'amber' : 'green'}
              label={t('finance.cashClose.history.unclosedDays')}
              value={<span className="text-xl font-semibold tabular-nums">{String(totals.unclosedDays)}</span>}
              sub={t('finance.cashClose.history.closedDays', { count: totals.closedDays })}
            />
          </div>

          <Card className="overflow-hidden">
            {!rows.length ? (
              <CompactEmpty
                icon={History}
                text={t(
                  onlyIssues
                    ? 'finance.cashClose.history.emptyIssues'
                    : 'finance.cashClose.history.empty',
                )}
              />
            ) : (
              <CardContent className="p-0">
                <Table>
                  <TableHeader>
                    <TableRow className="hover:bg-transparent">
                      <TableHead>{t('finance.cashClose.history.col.date')}</TableHead>
                      {manyPlaces ? (
                        <TableHead>{t('finance.cashClose.history.col.place')}</TableHead>
                      ) : null}
                      <TableHead>{t('finance.cashClose.history.col.closedBy')}</TableHead>
                      <TableHead className="text-right">
                        {t('finance.cashClose.history.col.expected')}
                      </TableHead>
                      <TableHead className="text-right">
                        {t('finance.cashClose.history.col.counted')}
                      </TableHead>
                      <TableHead className="text-right">
                        {t('finance.cashClose.history.col.difference')}
                      </TableHead>
                      <TableHead>{t('finance.cashClose.history.col.note')}</TableHead>
                      <TableHead className="w-8" />
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {rows.map((r) => {
                      const diff = Number(r.difference ?? 0);
                      const penalty = Number(r.penaltyTotal);
                      return (
                        <TableRow
                          key={`${r.place.id}:${r.date}`}
                          className="cursor-pointer"
                          onClick={() => onOpenDay(r.date, r.place.id)}
                        >
                          <TableCell className="whitespace-nowrap text-sm font-medium">
                            {formatDate(r.date)}
                          </TableCell>
                          {manyPlaces ? (
                            <TableCell className="text-sm">{placeName(r.place)}</TableCell>
                          ) : null}
                          {r.status === 'unclosed' ? (
                            <TableCell colSpan={5}>
                              <span className="inline-flex items-center gap-2 text-sm text-amber-700 dark:text-amber-400">
                                <CalendarX2 className="size-4 shrink-0" />
                                {t('finance.cashClose.history.unclosedRow')}
                              </span>
                            </TableCell>
                          ) : (
                            <>
                              <TableCell className="text-sm">{r.closedByName ?? '—'}</TableCell>
                              <TableCell className="whitespace-nowrap text-right text-sm tabular-nums text-muted-foreground">
                                {r.expected != null ? formatMoney(Number(r.expected)) : '—'}
                              </TableCell>
                              <TableCell className="whitespace-nowrap text-right text-sm tabular-nums">
                                {formatMoney(Number(r.counted ?? 0))}
                              </TableCell>
                              <TableCell className="whitespace-nowrap text-right">
                                {Math.abs(diff) < 0.01 ? (
                                  <span className="text-sm text-muted-foreground">
                                    {t('finance.cashClose.history.noDiff')}
                                  </span>
                                ) : (
                                  <div className="flex flex-col items-end gap-1">
                                    <span
                                      className={cn(
                                        'text-sm font-semibold tabular-nums',
                                        diff < 0
                                          ? 'text-destructive'
                                          : 'text-amber-700 dark:text-amber-400',
                                      )}
                                    >
                                      {`${diff < 0 ? '−' : '+'}${formatMoney(Math.abs(diff))}`}
                                    </span>
                                    {/* Keyin «Yopilgan kunni tuzatish» bilan izohlangan bo'lsa —
                                        qolgan (izohlanmagan) qismi; to'liq izohlansa shuni aytadi. */}
                                    {r.remaining != null && Math.abs(Number(r.remaining) - diff) >= 0.01 ? (
                                      <span className="text-xs text-muted-foreground">
                                        {Math.abs(Number(r.remaining)) < 0.01
                                          ? t('finance.cashClose.history.explainedAll')
                                          : t('finance.cashClose.history.explainedPart', {
                                              amount: `${Number(r.remaining) < 0 ? '−' : '+'}${formatMoney(Math.abs(Number(r.remaining)))}`,
                                            })}
                                      </span>
                                    ) : null}
                                    {penalty > 0 ? (
                                      <Badge variant="outline">
                                        {t('finance.cashClose.history.penalizedRow', {
                                          amount: formatMoney(penalty),
                                        })}
                                      </Badge>
                                    ) : null}
                                  </div>
                                )}
                              </TableCell>
                              <TableCell className="max-w-[16rem] text-sm text-muted-foreground">
                                <span className="line-clamp-2">{r.note ?? ''}</span>
                              </TableCell>
                            </>
                          )}
                          <TableCell className="text-muted-foreground">
                            <ChevronRight className="size-4" />
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </CardContent>
            )}
          </Card>
        </>
      )}
    </div>
  );
}

