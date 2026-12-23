import { useState, useMemo } from 'react';
import {
  ChartCard,
  TrendChart,
  DonutChart,
  ChartEmpty,
  TableEmpty,
  MultiLineChart,
} from '@/components/charts';
import { SERIES } from '@/components/charts/palette';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { useTranslation, useFormatDate } from '@/i18n';
import { useLabels } from '@/i18n/useLabels';
import { SectionHeading } from '@/pages/dashboard/_components';
import type {
  DateRangeParams,
  DailyMeasureByServiceBlock,
} from '@/modules/reports';
import {
  WorkerWorkLinesDialog,
  type WorkLinesFilter,
} from '@/components/reports/WorkerWorkLinesDialog';
import { REWASH_LINES_SECTION_ID } from '@/components/reports/WorkerRewashLines';
import { cn, formatMoney, formatNumber } from '@/lib/utils';

function scrollToRewashLines() {
  document
    .getElementById(REWASH_LINES_SECTION_ID)
    ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

export type DailyTrendPoint = {
  day: string;
  count: number;
  measureSqm?: number;
  measureKg?: number;
  measurePiece?: number;
  earned?: number;
};

type UnitKey = 'sq_meter' | 'kg' | 'piece';

interface WorkerProductivityChartsProps {
  dailyTrend: DailyTrendPoint[];
  dailyMeasureByService?: {
    sq_meter?: DailyMeasureByServiceBlock | null;
    kg?: DailyMeasureByServiceBlock | null;
    piece?: DailyMeasureByServiceBlock | null;
  } | null;
  /** Orqaga moslik */
  dailySqmByService?: DailyMeasureByServiceBlock | null;
  rewashReasons: { reason: string; count: number }[];
  showMeasures?: boolean;
  workerId?: string | 'me';
  range?: DateRangeParams;
  linkOrders?: boolean;
  /** Pul ko'rsatkichlari — xodimning o'z «Natijalarim → Statistika» sahifasida yo'q (pul «Hisobim» da). */
  withPay?: boolean;
}

function useUnitSeries(
  block: DailyMeasureByServiceBlock | null | undefined,
  otherLabel: string,
) {
  return useMemo(() => {
    if (!block?.series.length) return [];
    // Davrda shu xodim QILGAN xizmatlar: server katalogdagi hammasini beradi,
    // izohda 12 ta nom turardi, yuvuvchida «Divan» ham (2026-12-23).
    const worked = block.series.filter((s) =>
      block.points.some((p) => Number((p as Record<string, unknown>)[s.key]) > 0),
    );
    return worked.map((s) => ({
      key: s.key,
      name:
        s.key === '_other' ||
        s.name === 'other' ||
        s.name?.toLowerCase() === 'other'
          ? otherLabel
          : s.name,
    }));
  }, [block, otherLabel]);
}

export function WorkerProductivityCharts({
  dailyTrend,
  dailyMeasureByService,
  dailySqmByService,
  rewashReasons,
  showMeasures = true,
  workerId,
  range,
  linkOrders = true,
  withPay = true,
}: WorkerProductivityChartsProps) {
  const { t } = useTranslation();
  const { formatDate } = useFormatDate();
  const { rewashCategories } = useLabels();
  const [filter, setFilter] = useState<WorkLinesFilter>(null);
  const canDrill = !!workerId && !!range;

  const byUnit = {
    sq_meter:
      dailyMeasureByService?.sq_meter ?? dailySqmByService ?? null,
    kg: dailyMeasureByService?.kg ?? null,
    piece: dailyMeasureByService?.piece ?? null,
  };

  const otherLabel = t('myReports.sqmOtherServices');
  const sqmSeries = useUnitSeries(byUnit.sq_meter, otherLabel);
  const kgSeries = useUnitSeries(byUnit.kg, otherLabel);
  const pieceSeries = useUnitSeries(byUnit.piece, otherLabel);

  const activeDays = dailyTrend.filter(
    (d) =>
      d.count > 0 ||
      Number(d.measureSqm) > 0 ||
      Number(d.measureKg) > 0 ||
      Number(d.measurePiece) > 0,
  );
  const countTrend = dailyTrend.map((d) => ({ label: d.day, value: d.count }));
  const earnedTrend = dailyTrend.map((d) => ({
    label: d.day,
    value: Number(d.earned ?? 0),
  }));
  const sqmTrend = dailyTrend.map((d) => ({
    label: d.day,
    value: Number(d.measureSqm ?? 0),
  }));
  const kgTrend = dailyTrend.map((d) => ({
    label: d.day,
    value: Number(d.measureKg ?? 0),
  }));
  const pieceTrend = dailyTrend.map((d) => ({
    label: d.day,
    value: Number(d.measurePiece ?? 0),
  }));
  const rewashSlices = rewashReasons.map((r, i) => {
    const raw = (r.reason ?? '').trim();
    const key = raw.toLowerCase();
    const label =
      raw === '—' || raw === ''
        ? '—'
        : (rewashCategories[raw] ??
          rewashCategories[key] ??
          t(`rewashCategories.${key}`));
    return {
      label: label.startsWith('rewashCategories.') ? raw : label,
      value: r.count,
      colorVar: SERIES[i % SERIES.length],
    };
  });
  const rewashTotal = rewashSlices.reduce((s, x) => s + x.value, 0);

  const totalSqm = activeDays.reduce((s, d) => s + Number(d.measureSqm ?? 0), 0);
  const totalKg = activeDays.reduce((s, d) => s + Number(d.measureKg ?? 0), 0);
  const totalPiece = activeDays.reduce(
    (s, d) => s + Number(d.measurePiece ?? 0),
    0,
  );
  const totalEarned = dailyTrend.reduce(
    (s, d) => s + Number(d.earned ?? 0),
    0,
  );
  const avgSqm = activeDays.length > 0 ? totalSqm / activeDays.length : 0;
  const avgKg = activeDays.length > 0 ? totalKg / activeDays.length : 0;
  const avgPiece = activeDays.length > 0 ? totalPiece / activeDays.length : 0;

  // Faqat shu davrda ishlangan birlik: gilam yuvuvchiga bo'sh «kg» grafigi kerak emas.
  const unitCharts: {
    key: UnitKey;
    block: DailyMeasureByServiceBlock | null;
    series: { key: string; name: string }[];
    title: string;
    subtitle: string;
    colorOffset: number;
    fallbackTrend?: { label: string; value: number }[];
  }[] = showMeasures
    ? [
        {
          key: 'sq_meter',
          block: byUnit.sq_meter,
          series: sqmSeries,
          title:
            sqmSeries.length > 0
              ? t('myReports.dailySqmByServiceTitle')
              : t('myReports.dailySqmTitle'),
          subtitle:
            sqmSeries.length > 0
              ? t('myReports.dailySqmByServiceSub', {
                  avg: formatNumber(avgSqm),
                })
              : t('myReports.dailySqmSub', { avg: formatNumber(avgSqm) }),
          colorOffset: 0,
          fallbackTrend: sqmTrend,
        },
        {
          key: 'kg',
          block: byUnit.kg,
          series: kgSeries,
          title:
            kgSeries.length > 0
              ? t('myReports.dailyKgByServiceTitle')
              : t('myReports.dailyKgTitle'),
          subtitle:
            kgSeries.length > 0
              ? t('myReports.dailyKgByServiceSub', {
                  avg: formatNumber(avgKg),
                })
              : t('myReports.dailyKgSub', { avg: formatNumber(avgKg) }),
          colorOffset: 2,
          fallbackTrend: kgTrend,
        },
        {
          key: 'piece',
          block: byUnit.piece,
          series: pieceSeries,
          title:
            pieceSeries.length > 0
              ? t('myReports.dailyPieceByServiceTitle')
              : t('myReports.dailyPieceTitle'),
          subtitle:
            pieceSeries.length > 0
              ? t('myReports.dailyPieceByServiceSub', {
                  avg: formatNumber(avgPiece),
                })
              : t('myReports.dailyPieceSub', {
                  avg: formatNumber(avgPiece),
                }),
          colorOffset: 4,
          fallbackTrend: pieceTrend,
        },
      ].filter((c) => c.fallbackTrend.some((p) => p.value > 0)) as typeof unitCharts
    : [];

  return (
    <div className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-2">
        <ChartCard
          title={t('reports.workforce.productivity')}
        >
          {countTrend.some((p) => p.value > 0) ? (
            <TrendChart
              data={countTrend}
              colorVar="var(--c1)"
              formatValue={(n) => String(n)}
              formatLabel={(s) => s.slice(5)}
            />
          ) : (
            <ChartEmpty label={t('reports.empty')} />
          )}
        </ChartCard>

        {showMeasures && withPay ? (
          <ChartCard
            title={t('myReports.dailyEarnedTitle')}
            subtitle={t('myReports.dailyEarnedSub', {
              total: formatMoney(totalEarned),
            })}
          >
            {earnedTrend.some((p) => p.value > 0) ? (
              <TrendChart
                data={earnedTrend}
                colorVar="var(--c4)"
                formatValue={(n) => formatMoney(n)}
                formatLabel={(s) => s.slice(5)}
              />
            ) : (
              <ChartEmpty label={t('reports.empty')} />
            )}
            <p className="mt-2 text-[11px] leading-snug text-muted-foreground">
              {t('myReports.completedOnlyPayHint')}
            </p>
          </ChartCard>
        ) : (
          <RewashReasonsCard
            slices={rewashSlices}
            total={rewashTotal}
            canDrill={canDrill}
            onOpenLines={scrollToRewashLines}
          />
        )}
      </div>

      {showMeasures ? (
        <div className="grid gap-4 lg:grid-cols-2">
          {unitCharts.map((card) => (
            <UnitMeasureChart key={card.key} card={card} />
          ))}
          {/* Pulsiz sahifada u tepada, «Kunlik ishlar» yonida turadi. */}
          {withPay ? (
            <RewashReasonsCard
              slices={rewashSlices}
              total={rewashTotal}
              canDrill={canDrill}
              onOpenLines={scrollToRewashLines}
            />
          ) : null}
        </div>
      ) : null}

      {showMeasures ? (
        <div className="space-y-3">
          <SectionHeading>{t('myReports.dailyTableTitle')}</SectionHeading>
          <Card>
            <CardContent className="p-0">
              {activeDays.length === 0 ? (
                <TableEmpty label={t('reports.empty')} />
              ) : (
                <div className="max-h-80 overflow-y-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>{t('reports.workforce.dateWorkDay')}</TableHead>
                        <TableHead className="text-right">
                          {t('myReports.colItems')}
                        </TableHead>
                        <TableHead className="text-right">
                          {t('myReports.colSqm')}
                        </TableHead>
                        <TableHead className="text-right">
                          {t('myReports.colKg')}
                        </TableHead>
                        <TableHead className="text-right">
                          {t('myReports.colPiece')}
                        </TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {[...activeDays].reverse().map((d) => (
                        <TableRow
                          key={d.day}
                          className={cn(
                            canDrill &&
                              'cursor-pointer transition-colors hover:bg-muted/40',
                          )}
                          onClick={
                            canDrill
                              ? () => setFilter({ day: d.day })
                              : undefined
                          }
                          title={
                            canDrill
                              ? t('reports.workforce.rowHint')
                              : undefined
                          }
                        >
                          <TableCell className="whitespace-nowrap">
                            {formatDate(d.day)}
                          </TableCell>
                          <TableCell className="text-right tabular-nums">
                            {d.count}
                          </TableCell>
                          <TableCell className="text-right tabular-nums">
                            {Number(d.measureSqm ?? 0) > 0
                              ? formatNumber(d.measureSqm ?? 0)
                              : '—'}
                          </TableCell>
                          <TableCell className="text-right tabular-nums">
                            {Number(d.measureKg ?? 0) > 0
                              ? formatNumber(d.measureKg ?? 0)
                              : '—'}
                          </TableCell>
                          <TableCell className="text-right tabular-nums">
                            {Number(d.measurePiece ?? 0) > 0
                              ? formatNumber(d.measurePiece ?? 0)
                              : '—'}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )}
            </CardContent>
          </Card>
          {activeDays.length > 0 ? (
            <p className="text-xs text-muted-foreground">
                {t('myReports.dailyTotals', {
                  sqm: formatNumber(totalSqm),
                  kg: formatNumber(totalKg),
                  piece: formatNumber(totalPiece),
                  days: activeDays.length,
                })}
            </p>
          ) : null}
        </div>
      ) : null}

      <WorkerWorkLinesDialog
        open={!!filter}
        onOpenChange={(open) => {
          if (!open) setFilter(null);
        }}
        workerId={workerId}
        range={range ?? {}}
        filter={filter}
        linkOrders={linkOrders}
      />
    </div>
  );
}

function RewashReasonsCard({
  slices,
  total,
  canDrill,
  onOpenLines,
}: {
  slices: { label: string; value: number; colorVar: string }[];
  total: number;
  canDrill: boolean;
  onOpenLines: () => void;
}) {
  const { t } = useTranslation();
  return (
    <ChartCard
      title={t('reports.workforce.rewashReasons')}
      action={
        canDrill && slices.length > 0 ? (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-7 shrink-0 px-2 text-xs"
            onClick={onOpenLines}
          >
            {t('common.actions.details')}
          </Button>
        ) : null
      }
    >
      {slices.length ? (
        <DonutChart
          slices={slices}
          centerValue={String(total)}
          centerLabel={t('common.fields.total')}
        />
      ) : (
        <ChartEmpty label={t('reports.workforce.noRewash')} />
      )}
    </ChartCard>
  );
}

function UnitMeasureChart({
  card,
}: {
  card: {
    key: UnitKey;
    block: DailyMeasureByServiceBlock | null;
    series: { key: string; name: string }[];
    title: string;
    subtitle: string;
    colorOffset: number;
    fallbackTrend?: { label: string; value: number }[];
  };
}) {
  const { t } = useTranslation();
  // Katalog seriyasi bor bo‘lsa — 0 chiziqlar ham multi-line (legend uchun).
  const useMulti = card.series.length > 0 && !!card.block;

  return (
    <ChartCard title={card.title} subtitle={card.subtitle}>
      {useMulti && card.block ? (
        <MultiLineChart
          points={card.block.points}
          series={card.series}
          colorOffset={card.colorOffset}
          formatValue={(n) => formatNumber(n)}
          formatLabel={(s) => s.slice(5)}
        />
      ) : card.fallbackTrend?.some((p) => p.value > 0) ? (
        <TrendChart
          data={card.fallbackTrend}
          colorVar="var(--c3)"
          formatValue={(n) => formatNumber(n)}
          formatLabel={(s) => s.slice(5)}
        />
      ) : (
        <ChartEmpty label={t('reports.empty')} />
      )}
    </ChartCard>
  );
}
