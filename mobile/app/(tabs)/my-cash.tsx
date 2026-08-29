import { useRouter } from 'expo-router';
import { Banknote, CreditCard, Smartphone } from 'lucide-react-native';
import { useMemo } from 'react';
import { View } from 'react-native';
import { useMyPendingHandovers } from '@/modules/payments';
import { AppTopBar } from '~/components/app/AppTopBar';
import {
  Badge,
  Card,
  CardHeader,
  EmptyState,
  MetricCard,
  MetricGrid,
  Screen,
  SkeletonList,
  StatRow,
  Text,
} from '~/components/ui';
import { useFormatDate, useLabels, useTranslation } from '~/i18n';
import { formatMoney } from '~/lib/format';

/**
 * «Mening naqdim» — haydovchi/joyida yuvuvchi yig'gan, kassaga hali
 * topshirilmagan pul. Tasdiqni kassir beradi, shuning uchun bu ekran
 * faqat ko'rsatadi: nima topshirilishi kerak va nima tasdiq kutmoqda.
 */
export default function MyCashScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const labels = useLabels();
  const { formatDateTime } = useFormatDate();
  const { data: payments, isLoading, refetch, isRefetching } = useMyPendingHandovers();

  const summary = useMemo(() => {
    const list = payments ?? [];
    const cash = list
      .filter((payment) => payment.paymentMethod === 'cash')
      .reduce((sum, payment) => sum + Number(payment.amount), 0);
    const nonCash = list
      .filter((payment) => payment.paymentMethod !== 'cash')
      .reduce((sum, payment) => sum + Number(payment.amount), 0);
    const orders = new Set(list.map((payment) => payment.order.id)).size;
    return { cash, nonCash, orders, lines: list.length };
  }, [payments]);

  return (
    <>
      <AppTopBar title={t('driverCash.title')} />

      <Screen onRefresh={() => void refetch()} refreshing={isRefetching}>
        {isLoading ? (
          <SkeletonList count={3} />
        ) : (payments ?? []).length === 0 ? (
          <EmptyState
            icon={Banknote}
            title={t('driverCash.emptyTitle')}
            description={t('driverCash.emptyDescription')}
          />
        ) : (
          <>
            <MetricGrid>
              <MetricCard
                label={t('driverCash.summary.cash')}
                value={formatMoney(summary.cash)}
                icon={Banknote}
                tone={summary.cash > 0 ? 'warning' : 'default'}
                hint={t('driverCash.summary.cashHint')}
              />
              <MetricCard
                label={t('driverCash.summary.nonCash')}
                value={formatMoney(summary.nonCash)}
                icon={CreditCard}
                hint={t('driverCash.summary.nonCashHint')}
              />
            </MetricGrid>

            {summary.cash > 0 ? (
              <Card tone="warning">
                <CardHeader
                  title={t('driverCash.cashBannerTitle')}
                  subtitle={t('driverCash.cashBannerDesc', {
                    amount: formatMoney(summary.cash),
                  })}
                  icon={Banknote}
                  iconTone="warning"
                />
              </Card>
            ) : null}

            <Text variant="label" tone="muted" className="px-1 uppercase">
              {t('driverCash.summary.lines')} ·{' '}
              {t('driverCash.summary.ordersCount', { count: summary.orders })}
            </Text>

            {(payments ?? []).map((payment) => (
              <Card
                key={payment.id}
                onPress={() => router.push(`/orders/${payment.order.id}`)}
              >
                <View className="flex-row items-start justify-between gap-3">
                  <View className="flex-1 gap-1">
                    <Text variant="subheading">#{payment.order.orderNumber}</Text>
                    <Text variant="body" numberOfLines={1}>
                      {payment.order.customer?.fullName ?? '—'}
                    </Text>
                    <Text variant="caption" tone="muted">
                      {formatDateTime(payment.createdAt)}
                    </Text>
                  </View>
                  <View className="items-end gap-1">
                    <Text variant="subheading">
                      {formatMoney(payment.amount)}
                    </Text>
                    <Badge
                      label={labels.payment[payment.paymentMethod] ?? payment.paymentMethod}
                      tone={payment.paymentMethod === 'cash' ? 'warning' : 'info'}
                      icon={
                        payment.paymentMethod === 'cash'
                          ? Banknote
                          : payment.paymentMethod === 'click'
                            ? Smartphone
                            : CreditCard
                      }
                    />
                  </View>
                </View>

                <View className="mt-2">
                  <StatRow
                    label={t('driverCash.orderDue')}
                    value={formatMoney(payment.order.totalAmount)}
                  />
                  <StatRow
                    label={t('common.fields.status')}
                    value={
                      payment.paymentMethod === 'cash'
                        ? t('driverCash.status.cashPending')
                        : t('driverCash.status.confirmPending')
                    }
                    tone={payment.paymentMethod === 'cash' ? 'warning' : 'muted'}
                  />
                </View>
              </Card>
            ))}
          </>
        )}
      </Screen>
    </>
  );
}
