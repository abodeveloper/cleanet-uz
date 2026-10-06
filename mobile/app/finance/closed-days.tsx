import { CalendarX2 } from 'lucide-react-native';
import { View } from 'react-native';
import { moneyPlaceLabel } from '@/modules/money';
import { useCashCloseHistory } from '@/modules/reports';
import { Card, CardHeader, SkeletonMetrics, StatRow, Text } from '~/components/ui';
import { ReportShell, useReportPeriod } from '~/features/reports/ReportShell';
import { useFormatDate, useTranslation } from '~/i18n';
import { formatMoney } from '~/lib/format';

/**
 * «Yopilgan kunlar» — web `ClosedDaysPage` ning mobil aksi (faqat
 * o'qish): har kun bo'yicha farq, kim yopgan, sabab va undirilgani.
 * Jarima yozish kun sahifasida, web'da.
 */
export default function ClosedDaysScreen() {
  const { t } = useTranslation();
  const { formatDate } = useFormatDate();
  const { range, setRange, params } = useReportPeriod();
  const { data, isLoading, refetch, isRefetching } = useCashCloseHistory({
    from: params.dateFrom,
    to: params.dateTo,
  });
  const totals = data?.totals;

  return (
    <ReportShell
      title={t('nav.closedDays')}
      range={range}
      onRangeChange={setRange}
      onRefresh={() => void refetch()}
      refreshing={isRefetching}
    >
      {isLoading || !data || !totals ? (
        <SkeletonMetrics count={2} />
      ) : !data.rows.length ? (
        <Card>
          <Text variant="body" tone="muted">{t('finance.cashClose.history.empty')}</Text>
        </Card>
      ) : (
        <>
          <Card>
            <StatRow
              label={t('finance.cashClose.history.shortage')}
              value={formatMoney(totals.shortage)}
              tone={Number(totals.shortage) > 0 ? 'destructive' : undefined}
            />
            <StatRow label={t('finance.cashClose.history.surplus')} value={formatMoney(totals.surplus)} />
            <StatRow label={t('finance.cashClose.history.penalized')} value={formatMoney(totals.penalized)} />
            <StatRow
              label={t('finance.cashClose.history.unclosedDays')}
              value={String(totals.unclosedDays)}
            />
          </Card>
          {data.rows.map((r) => {
            const l = moneyPlaceLabel(r.place);
            const diff = Number(r.difference ?? 0);
            return (
              <Card key={`${r.place.id}:${r.date}`}>
                <CardHeader
                  title={formatDate(`${r.date}T12:00:00Z`)}
                  subtitle={[t(l.key, l.params), r.closedByName].filter(Boolean).join(' · ')}
                  icon={r.status === 'unclosed' ? CalendarX2 : undefined}
                />
                {r.status === 'unclosed' ? (
                  <Text variant="body" tone="warning">{t('finance.cashClose.history.unclosedRow')}</Text>
                ) : (
                  <View>
                    <StatRow label={t('finance.cashClose.history.col.expected')} value={formatMoney(r.expected ?? 0)} />
                    <StatRow label={t('finance.cashClose.history.col.counted')} value={formatMoney(r.counted ?? 0)} />
                    <StatRow
                      label={t('finance.cashClose.history.col.difference')}
                      value={
                        Math.abs(diff) < 0.01
                          ? t('finance.cashClose.history.noDiff')
                          : `${diff < 0 ? '−' : '+'}${formatMoney(Math.abs(diff))}`
                      }
                      tone={diff < -0.005 ? 'destructive' : undefined}
                    />
                    {Number(r.penaltyTotal) > 0 ? (
                      <StatRow
                        label={t('finance.cashClose.history.penalized')}
                        value={formatMoney(r.penaltyTotal)}
                      />
                    ) : null}
                    {r.note ? (
                      <Text variant="caption" tone="muted">
                        {`${t('finance.cashClose.history.col.note')}: ${r.note}`}
                      </Text>
                    ) : null}
                  </View>
                )}
              </Card>
            );
          })}
        </>
      )}
    </ReportShell>
  );
}
