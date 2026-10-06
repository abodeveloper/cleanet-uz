import { Banknote, CreditCard, Smartphone } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { View } from 'react-native';
import {
  useConfirmDriverHandover,
  useConfirmHandover,
  usePendingHandovers,
  type PendingHandoverPayment,
} from '@/modules/payments';
import { AppTopBar } from '~/components/app/AppTopBar';
import {
  ActionRow,
  Badge,
  Button,
  Card,
  CardHeader,
  ConfirmSheet,
  Divider,
  EmptyState,
  FilterBar,
  MetricCard,
  MetricGrid,
  NumberField,
  Screen,
  Sheet,
  SkeletonList,
  StatRow,
  Text,
  TextField,
} from '~/components/ui';
import { useFormatDate, useLabels, useTranslation } from '~/i18n';
import { useCurrentRole } from '~/stores/auth-store';
import { canReceiveCash } from '~/lib/role-access';
import { formatMoney, toNumberValue } from '~/lib/format';
import { useListFilters } from '~/lib/use-list-filters';
import {
  isInstantInDateRangeBounds,
  resolveDateRangeBounds,
} from '~/lib/resolve-date-range';

interface DriverGroup {
  driverId: string;
  driverName: string;
  role: string | null;
  payments: PendingHandoverPayment[];
  total: number;
}

/**
 * To'lov qabul qilish — kassirning kunlik ekrani.
 * To'lovlar yig'uvchi bo'yicha guruhlanadi: kassir odatda bitta xodimdan
 * hammasini birdan qabul qiladi, shuning uchun guruh darajasida ham tugma bor.
 */
export default function CashHandoverScreen() {
  const { t } = useTranslation();
  const labels = useLabels();
  const { formatDateTime } = useFormatDate();

  const { data: payments, isLoading, refetch, isRefetching } =
    usePendingHandovers();
  const confirmOne = useConfirmHandover();
  const confirmAll = useConfirmDriverHandover();
  const filters = useListFilters({}, { withDateRange: true });

  const [partial, setPartial] = useState<PendingHandoverPayment | null>(null);
  const [partialAmount, setPartialAmount] = useState('');
  const [partialNote, setPartialNote] = useState('');
  // Pulni faqat KASSIR qabul qiladi (kassa-model.md, 0-qoida); rahbar ko'radi.
  const canReceive = canReceiveCash(useCurrentRole());
  const [confirmGroup, setConfirmGroup] = useState<DriverGroup | null>(null);

  const dateBounds = useMemo(
    () => resolveDateRangeBounds(filters.dateRange),
    [
      filters.dateRange.period,
      filters.dateRange.dateFrom,
      filters.dateRange.dateTo,
    ],
  );

  const filteredPayments = useMemo(
    () =>
      (payments ?? []).filter((payment) =>
        isInstantInDateRangeBounds(payment.createdAt, dateBounds),
      ),
    [payments, dateBounds],
  );

  const groups = useMemo<DriverGroup[]>(() => {
    const map = new Map<string, DriverGroup>();
    for (const payment of filteredPayments) {
      const id = payment.collectedBy?.id ?? 'unknown';
      const existing = map.get(id);
      const group =
        existing ??
        ({
          driverId: id,
          driverName: payment.collectedBy?.fullName ?? '—',
          role: payment.collectedBy?.role ?? null,
          payments: [],
          total: 0,
        } satisfies DriverGroup);
      group.payments.push(payment);
      group.total += Number(payment.amount || 0);
      map.set(id, group);
    }
    return [...map.values()];
  }, [filteredPayments]);

  const totals = useMemo(() => {
    return {
      cash: filteredPayments
        .filter((payment) => payment.paymentMethod === 'cash')
        .reduce((sum, payment) => sum + Number(payment.amount), 0),
      nonCash: filteredPayments
        .filter((payment) => payment.paymentMethod !== 'cash')
        .reduce((sum, payment) => sum + Number(payment.amount), 0),
    };
  }, [filteredPayments]);

  const hasAnyPending = (payments?.length ?? 0) > 0;
  const emptyFiltered = hasAnyPending && groups.length === 0;

  return (
    <>
      <AppTopBar title={t('cashHandover.title')} />

      <Screen onRefresh={() => void refetch()} refreshing={isRefetching}>
        {isLoading ? (
          <SkeletonList count={3} />
        ) : !hasAnyPending ? (
          <EmptyState
            icon={Banknote}
            title={t('cashHandover.emptyTitle')}
            description={t('cashHandover.emptyDescription')}
          />
        ) : (
          <>
            <FilterBar
              dateRange={filters.dateRange}
              onDateRangeChange={filters.setDateRange}
              dateLabel={t('common.dateFilter.byPayment')}
              hasActive={filters.hasActiveFilters}
              onClear={filters.clearAll}
            />

            <MetricGrid>
              <MetricCard
                label={t('cashHandover.summary.cash')}
                value={formatMoney(totals.cash)}
                icon={Banknote}
                tone="warning"
                hint={t('cashHandover.summary.cashHint')}
              />
              <MetricCard
                label={t('cashHandover.summary.nonCash')}
                value={formatMoney(totals.nonCash)}
                icon={CreditCard}
                hint={t('cashHandover.summary.nonCashHint')}
              />
            </MetricGrid>

            {emptyFiltered ? (
              <EmptyState
                icon={Banknote}
                title={t('common.emptyFiltered.title')}
                description={t('common.emptyFiltered.description')}
              />
            ) : (
              groups.map((group) => (
              <Card key={group.driverId} padded={false}>
                <View className="p-4 pb-2">
                  <CardHeader
                    title={group.driverName}
                    subtitle={
                      group.role
                        ? (labels.roles[group.role] ?? group.role)
                        : undefined
                    }
                    icon={Banknote}
                    right={
                      <Text variant="subheading">
                        {formatMoney(group.total)}
                      </Text>
                    }
                  />
                </View>

                {group.payments.map((payment, index) => (
                  <View key={payment.id}>
                    {index > 0 ? <Divider /> : null}
                    <View className="gap-2 px-4 py-3">
                      <View className="flex-row items-start justify-between gap-3">
                        <View className="flex-1">
                          <Text variant="bodyStrong">
                            #{payment.order.orderNumber}
                          </Text>
                          <Text variant="caption" tone="muted" numberOfLines={1}>
                            {payment.order.customer?.fullName ?? '—'}
                          </Text>
                          <Text variant="caption" tone="muted">
                            {formatDateTime(payment.createdAt)}
                          </Text>
                        </View>
                        <View className="items-end gap-1">
                          <Text variant="bodyStrong">
                            {formatMoney(payment.amount)}
                          </Text>
                          <Badge
                            label={
                              labels.payment[payment.paymentMethod] ??
                              payment.paymentMethod
                            }
                            tone={
                              payment.paymentMethod === 'cash'
                                ? 'warning'
                                : 'info'
                            }
                            icon={
                              payment.paymentMethod === 'cash'
                                ? Banknote
                                : payment.paymentMethod === 'click'
                                  ? Smartphone
                                  : CreditCard
                            }
                          />
                          {payment.place?.name ? (
                            <Text variant="caption" tone="muted">
                              {t('cashHandover.toCard', { name: payment.place.name })}
                            </Text>
                          ) : null}
                        </View>
                      </View>

                      {canReceive ? (
                      <ActionRow>
                        {payment.paymentMethod === 'cash' ? (
                          <Button
                            label={t('cashHandover.acceptCash')}
                            variant="outline"
                            size="sm"
                            className="flex-1"
                            onPress={() => {
                              setPartial(payment);
                              setPartialAmount(String(payment.amount));
                              setPartialNote('');
                            }}
                          />
                        ) : null}
                        <Button
                          label={t('cashHandover.confirm')}
                          size="sm"
                          className="flex-1"
                          haptic="success"
                          loading={confirmOne.isPending}
                          onPress={() => confirmOne.mutate({ paymentId: payment.id })}
                        />
                      </ActionRow>
                      ) : null}
                    </View>
                  </View>
                ))}

                {canReceive ? (
                  <View className="border-t border-divider p-3">
                    <Button
                      label={t('cashHandover.confirmAll')}
                      variant="secondary"
                      fullWidth
                      onPress={() => setConfirmGroup(group)}
                    />
                  </View>
                ) : null}
              </Card>
            ))
            )}
          </>
        )}
      </Screen>

      <Sheet
        visible={partial !== null}
        onClose={() => setPartial(null)}
        title={t('cashHandover.partial.title')}
        subtitle={
          partial
            ? t('cashHandover.partial.description', {
                order: partial.order.orderNumber,
                amount: formatMoney(partial.amount),
              })
            : undefined
        }
      >
        <NumberField
          label={t('cashHandover.partial.amountLabel')}
          value={partialAmount}
          onChangeValue={setPartialAmount}
          hint={
            partial
              ? t('cashHandover.partial.dueHint', {
                  amount: formatMoney(partial.amount),
                })
              : undefined
          }
        />
        <View className="flex-row gap-2">
          <Button
            label={t('cashHandover.partial.half')}
            variant="outline"
            size="sm"
            onPress={() =>
              setPartialAmount(String(Number(partial?.amount ?? 0) / 2))
            }
          />
          <Button
            label={t('cashHandover.partial.full')}
            variant="outline"
            size="sm"
            onPress={() => setPartialAmount(String(partial?.amount ?? 0))}
          />
        </View>
        {/* Kam qabul qilinsa — nega (qoldiq xodimda qoladi, server ham talab qiladi). */}
        {partial &&
        (toNumberValue(partialAmount) ?? 0) > 0 &&
        (toNumberValue(partialAmount) ?? 0) + 0.01 < Number(partial.amount) ? (
          <TextField
            label={t('cashHandover.partial.noteLabel')}
            value={partialNote}
            onChangeText={setPartialNote}
            placeholder={t('cashHandover.partial.notePlaceholder')}
            multiline
          />
        ) : null}
        {partial ? (
          <StatRow
            label={t('cashHandover.partial.staysWithDriver')}
            value={formatMoney(
              Math.max(
                0,
                Number(partial.amount) - (toNumberValue(partialAmount) ?? 0),
              ),
            )}
            tone="warning"
          />
        ) : null}
        <Button
          label={t('cashHandover.partial.confirmPartial')}
          size="lg"
          fullWidth
          haptic="success"
          loading={confirmOne.isPending}
          disabled={
            (toNumberValue(partialAmount) ?? 0) <= 0 ||
            (!!partial &&
              (toNumberValue(partialAmount) ?? 0) + 0.01 < Number(partial.amount) &&
              partialNote.trim().length < 2)
          }
          onPress={() =>
            partial &&
            confirmOne.mutate(
              {
                paymentId: partial.id,
                amount: toNumberValue(partialAmount) ?? undefined,
                note: partialNote.trim() || undefined,
              },
              { onSuccess: () => setPartial(null) },
            )
          }
        />
      </Sheet>

      <ConfirmSheet
        visible={confirmGroup !== null}
        onClose={() => setConfirmGroup(null)}
        loading={confirmAll.isPending}
        title={t('cashHandover.confirmAllTitle')}
        description={
          confirmGroup
            ? t('cashHandover.confirmAllDriverDesc', {
                driver: confirmGroup.driverName,
                total: formatMoney(confirmGroup.total),
                count: confirmGroup.payments.length,
              })
            : undefined
        }
        confirmLabel={t('cashHandover.confirmAll')}
        onConfirm={() =>
          confirmGroup &&
          confirmAll.mutate(confirmGroup.driverId, {
            onSuccess: () => setConfirmGroup(null),
          })
        }
      />
    </>
  );
}
