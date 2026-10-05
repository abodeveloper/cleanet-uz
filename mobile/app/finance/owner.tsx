import { View } from 'react-native';
import {
  moneyPlaceLabel,
  useOwnerMovements,
  useOwnerSummary,
} from '@/modules/money';
import { useFinanceSummary } from '@/modules/reports';
import {
  Badge,
  Card,
  CardHeader,
  Screen,
  ScreenHeader,
  SkeletonList,
  StatRow,
  Text,
} from '~/components/ui';
import { useFormatDate, useTranslation } from '~/i18n';
import { formatMoney } from '~/lib/format';

/**
 * «Rahbar hisobi» — web `OwnerAccountPage` ning mobil aksi: foyda, olingan
 * pul, olish mumkin, korxona qarzlari va tarix. Telefonda faqat O'QISH —
 * pul olish/kiritish web'da (pul yozuvlari bilan yonma-yon).
 */
export default function OwnerAccountScreen() {
  const { t } = useTranslation();
  const { formatDateTime } = useFormatDate();
  const summaryQ = useOwnerSummary();
  const movesQ = useOwnerMovements();
  const financeQ = useFinanceSummary();
  const s = summaryQ.data;
  const n = (v?: string) => Number(v ?? 0);
  const customerDebt = Number(financeQ.data?.totalDebt ?? 0);

  return (
    <>
      <ScreenHeader title={t('nav.ownerAccount')} subtitle={t('cashboxes.owner.calcHint')} />
      <Screen
        onRefresh={() => {
          void summaryQ.refetch();
          void movesQ.refetch();
        }}
        refreshing={summaryQ.isRefetching}
      >
        {!s ? (
          <SkeletonList count={2} />
        ) : (
          <Card>
            <CardHeader title={t('cashboxes.owner.calcTitle')} />
            <StatRow label={t('cashboxes.owner.money')} value={formatMoney(n(s.money))} />
            <StatRow label={`− ${t('cashboxes.owner.owedToStaff')}`} value={formatMoney(n(s.owedToStaff))} />
            {n(s.pendingExpenses) > 0 ? (
              <StatRow label={`− ${t('cashboxes.owner.pendingExpenses')}`} value={formatMoney(n(s.pendingExpenses))} />
            ) : null}
            <StatRow label={`− ${t('cashboxes.owner.reserve')}`} value={formatMoney(n(s.reserve))} />
            <View className="mt-2 border-t border-divider pt-2">
              <StatRow label={t('cashboxes.owner.freeTitle')} value={formatMoney(n(s.available))} tone="primary" />
            </View>
            {n(s.shortfall) > 0 ? (
              <Text variant="caption" tone="destructive" className="mt-2">
                {t('cashboxes.owner.shortfall', { amount: formatMoney(n(s.shortfall)) })}
              </Text>
            ) : null}
            {customerDebt > 0 ? (
              <Text variant="caption" tone="muted" className="mt-2">
                {`${t('cashboxes.debts.fromCustomers')}: ${formatMoney(customerDebt)}`}
              </Text>
            ) : null}
          </Card>
        )}

        <Text variant="caption" tone="muted">{t('cashboxes.owner.historyTitle')}</Text>
        {(movesQ.data ?? []).length ? (
          (movesQ.data ?? []).map((m) => {
            const l = moneyPlaceLabel(m.place);
            const cancelled = !!m.cancelledAt;
            return (
              <Card key={m.id}>
                <View className="flex-row items-start justify-between gap-3">
                  <View className="flex-1 gap-0.5">
                    <Text variant="bodyStrong" tone={cancelled ? 'muted' : 'default'}>
                      {`${m.kind === 'draw' ? '−' : '+'}${formatMoney(Number(m.amount))}`}
                    </Text>
                    <Text variant="caption" tone="muted">
                      {[t(l.key, l.params), formatDateTime(m.occurredAt), m.note].filter(Boolean).join(' · ')}
                    </Text>
                    {cancelled && m.cancelReason ? (
                      <Text variant="caption" tone="muted">{m.cancelReason}</Text>
                    ) : null}
                  </View>
                  <Badge
                    label={cancelled ? t('cashboxes.owner.cancelled') : t(`cashboxes.owner.kind.${m.kind}`)}
                    tone={cancelled ? 'neutral' : m.kind === 'draw' ? 'warning' : 'success'}
                  />
                </View>
              </Card>
            );
          })
        ) : (
          <Text variant="caption" tone="muted" className="py-4 text-center">
            {t('cashboxes.owner.empty')}
          </Text>
        )}
      </Screen>
    </>
  );
}
