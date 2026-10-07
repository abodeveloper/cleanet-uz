import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { moneyPlaceLabel } from '@/modules/money';
import {
  closeDaysSummary,
  closeDayVerdict,
  useCashCloseHistory,
  type CashCloseHistoryRow,
} from '@/modules/reports';
import { Badge, Callout, Card, SegmentedControl, SkeletonMetrics, Text } from '~/components/ui';
import { ReportShell, useReportPeriod } from '~/features/reports/ReportShell';
import { useFormatDate, useTranslation } from '~/i18n';
import { formatMoney } from '~/lib/format';

/**
 * «Yopilgan kunlar» — web `CashCloseHistory` ning mobil aksi (o'qish).
 *
 * Web bilan BIR XIL tuzilish va bir xil hukm (`closeDayVerdict`): avval
 * xulosa bitta jumlada, keyin har kun bitta gap bilan («50 000 so'm kam
 * chiqdi»), raqamlar — ikkinchi qatorda. Ilgari har kun uch pul qatori edi
 * va muammoli kun yaxshi kundan ajralib turmasdi. Jarima yozish va
 * tuzatish — kun sahifasida.
 */
export default function ClosedDaysScreen() {
  const { t } = useTranslation();
  const { formatDate } = useFormatDate();
  const router = useRouter();
  const { range, setRange, params } = useReportPeriod();
  const { data, isLoading, refetch, isRefetching } = useCashCloseHistory({
    from: params.dateFrom,
    to: params.dateTo,
  });
  // `null` — odam tanlamagan: diqqat kerak kun bo'lsa o'sha, bo'lmasa hammasi.
  const [view, setView] = useState<'attention' | 'all' | null>(null);
  const all = data?.rows ?? [];
  const summary = closeDaysSummary(all);
  const activeView = view ?? (summary.attention > 0 ? 'attention' : 'all');
  const rows = all.filter((r) => activeView === 'all' || closeDayVerdict(r).attention);
  const manyPlaces = new Set(all.map((r) => r.place.id)).size > 1;

  const facts = [
    summary.openShortageDays
      ? t('finance.cashClose.history.fact.shortage', {
          amount: formatMoney(summary.openShortage),
          count: summary.openShortageDays,
        })
      : null,
    summary.unclosedDays
      ? t('finance.cashClose.history.fact.unclosed', { count: summary.unclosedDays })
      : null,
    summary.openSurplusDays
      ? t('finance.cashClose.history.fact.surplus', {
          amount: formatMoney(summary.openSurplus),
          count: summary.openSurplusDays,
        })
      : null,
  ].filter(Boolean);

  return (
    <ReportShell
      title={t('nav.closedDays')}
      range={range}
      onRangeChange={setRange}
      onRefresh={() => void refetch()}
      refreshing={isRefetching}
    >
      {isLoading || !data ? (
        <SkeletonMetrics count={2} />
      ) : !all.length ? (
        <Card>
          <Text variant="body" tone="muted">{t('finance.cashClose.history.empty')}</Text>
        </Card>
      ) : (
        <>
          <Callout
            tone={summary.attention ? 'warning' : 'success'}
            title={
              summary.attention
                ? t('finance.cashClose.history.summary.attention', { count: summary.attention })
                : t('finance.cashClose.history.summary.allGood')
            }
            description={[
              t('finance.cashClose.history.summary.ok', { ok: summary.okDays, total: summary.total }),
              ...facts,
            ].join('\n')}
          />
          <SegmentedControl
            value={activeView}
            onChange={(v) => setView(v as 'attention' | 'all')}
            options={[
              {
                value: 'attention',
                label: t('finance.cashClose.history.view.attention', { count: summary.attention }),
              },
              { value: 'all', label: t('finance.cashClose.history.view.all', { count: summary.total }) },
            ]}
          />
          {!rows.length ? (
            <Card>
              <Text variant="body" tone="muted">{t('finance.cashClose.history.emptyIssues')}</Text>
            </Card>
          ) : (
            rows.map((r) => (
              <DayCard
                key={`${r.place.id}:${r.date}`}
                row={r}
                date={formatDate(`${r.date}T12:00:00Z`)}
                showPlace={manyPlaces}
                onOpen={() =>
                  router.push(`/finance/cash-close?date=${r.date}&placeId=${r.place.id}` as never)
                }
              />
            ))
          )}
        </>
      )}
    </ReportShell>
  );
}

function DayCard({
  row: r,
  date,
  showPlace,
  onOpen,
}: {
  row: CashCloseHistoryRow;
  date: string;
  showPlace: boolean;
  onOpen: () => void;
}) {
  const { t } = useTranslation();
  const v = closeDayVerdict(r);
  const l = moneyPlaceLabel(r.place);
  // Hal qilingan farq — ish tugagan: rangsiz.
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
        ? t('finance.cashClose.history.row.okDetail', { amount: formatMoney(r.counted ?? 0) })
        : r.expected != null
          ? t('finance.cashClose.history.row.compare', {
              expected: formatMoney(r.expected),
              counted: formatMoney(r.counted ?? 0),
            })
          : null;
  return (
    <Pressable onPress={onOpen} accessibilityRole="button">
      <Card>
        <View className="flex-row items-start justify-between gap-3">
          <View className="flex-1 gap-1">
            <Text
              variant="bodyStrong"
              tone={
                settled || v.kind === 'ok'
                  ? undefined
                  : v.kind === 'shortage'
                    ? 'destructive'
                    : 'warning'
              }
            >
              {headline}
            </Text>
            <Text variant="caption" tone="muted">
              {[date, showPlace ? t(l.key, l.params) : null].filter(Boolean).join(' · ')}
            </Text>
          </View>
          {v.kind === 'unclosed' ? (
            <Badge label={t('finance.cashClose.history.state.close')} tone="warning" />
          ) : v.state === 'open' ? (
            <Badge
              label={
                v.unresolved + 0.01 < v.amount
                  ? t('finance.cashClose.history.state.left', { amount: formatMoney(v.unresolved) })
                  : t('finance.cashClose.history.state.open')
              }
              tone={v.kind === 'shortage' ? 'destructive' : 'warning'}
            />
          ) : v.state !== 'none' ? (
            <Badge label={t(`finance.cashClose.history.state.${v.state}`)} tone="neutral" />
          ) : null}
        </View>
        <Text variant="caption" tone="muted" className="mt-2">
          {[detail, r.closedByName && t('finance.cashClose.history.row.closedBy', { name: r.closedByName })]
            .filter(Boolean)
            .join(' · ')}
        </Text>
        {r.note && v.kind !== 'ok' ? (
          <Text variant="caption" tone="muted">
            {t('finance.cashClose.history.row.reason', { note: r.note })}
          </Text>
        ) : null}
      </Card>
    </Pressable>
  );
}
