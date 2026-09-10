import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { PackageSearch } from 'lucide-react-native';
import {
  useCompanyAllowedActions,
  useCompanyPermissions,
} from '@/modules/companies/hooks/useCompanyBranding';
import {
  lastHandledAction,
  lastHandledActionKey,
  useLossCase,
  useMarkLossItemFound,
  usefulLossReason,
  foundConfirmDescription,
} from '@/modules/losses';
import { canAccessLosses } from '~/lib/role-access';
import { useCurrentRole } from '~/stores/auth-store';
import {
  appToast,
  Badge,
  Button,
  Card,
  ConfirmSheet,
  Screen,
  ScreenHeader,
  SkeletonList,
  StatRow,
  Text,
} from '~/components/ui';
import { useFormatDate, useLabels, useTranslation } from '~/i18n';
import { formatMoney } from '~/lib/format';

/**
 * Yo'qotish ishi tafsiloti — mobilda O'QISH + «Topildi».
 *
 * Tovon/jarima web'da yoziladi (pul yozuvlari bilan yonma-yon).
 * Tafsilot MODAL emas, alohida ekran: chalkash oynaga tiqilmasin.
 */
export default function LossCaseDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useTranslation();
  const router = useRouter();
  const { formatDate } = useFormatDate();
  const { orderStatus, roles } = useLabels();
  const role = useCurrentRole();
  const perms = useCompanyPermissions();
  const allowedActions = useCompanyAllowedActions();
  const canView = canAccessLosses(role, perms, allowedActions);
  const detail = useLossCase(canView ? (id ?? null) : null);
  const markFound = useMarkLossItemFound();
  const [confirmFound, setConfirmFound] = useState(false);

  useEffect(() => {
    if (allowedActions === undefined && role && role !== 'company_admin') return;
    if (!canView) router.replace('/');
  }, [allowedActions, canView, role, router]);

  const row = detail.data;
  const statusLabels = orderStatus as Record<string, string>;
  const handledAction = row ? lastHandledAction(row.lastSeenStatus) : 'unknown';
  const handledText = row
    ? handledAction === 'fallback'
      ? t(lastHandledActionKey(row.lastSeenStatus), {
          stage:
            (row.lastSeenStatus &&
              (statusLabels[row.lastSeenStatus] ?? row.lastSeenStatus)) ||
            '',
        })
      : t(lastHandledActionKey(row.lastSeenStatus))
    : t('losses.trace.action.unknown');
  const closed = row?.status === 'resolved';

  return (
    <>
      <ScreenHeader
        title={t('losses.detail.title')}
        subtitle={row?.shortId}
        onBack={() => router.back()}
      />
      <Screen
        onRefresh={() => void detail.refetch()}
        refreshing={detail.isRefetching}
      >
        {detail.isLoading || !row ? (
          <SkeletonList count={4} />
        ) : (
          <Card className="gap-3">
            <View className="flex-row flex-wrap items-center gap-2">
              <Text variant="heading">{row.shortId}</Text>
              {closed && row.outcome ? (
                <Badge
                  tone="neutral"
                  label={t(`losses.outcome.${row.outcome}`)}
                />
              ) : (
                <Badge tone="warning" label={t('losses.status.open')} />
              )}
            </View>

            <Text variant="bodyStrong">{t(`losses.kind.${row.kind}`)}</Text>
            {row.kind === 'missing_at_dispatch' ? (
              <Text tone="muted">{t('losses.trace.dispatchContext')}</Text>
            ) : null}

            {usefulLossReason(row.reason) ? (
              <Text tone="muted">
                {t('losses.detail.reason')}: {usefulLossReason(row.reason)}
              </Text>
            ) : null}

            <View className="gap-1">
              <StatRow
                label={t('losses.columns.order')}
                value={`#${row.orderNumber}`}
              />
              {row.customerName ? (
                <StatRow
                  label={t('losses.columns.customer')}
                  value={row.customerName}
                />
              ) : null}
              {row.item?.amount != null ? (
                <StatRow
                  label={t('losses.columns.itemAmount')}
                  value={formatMoney(Number(row.item.amount))}
                />
              ) : null}
              {row.item?.rackNumber ? (
                <StatRow
                  label={t('orderDetail.physicalLocationLabels.packaging_rack')}
                  value={row.item.rackNumber}
                />
              ) : null}
              {row.item?.warehouseLocation ? (
                <StatRow
                  label={t(
                    'orderDetail.physicalLocationLabels.warehouse_location',
                  )}
                  value={row.item.warehouseLocation}
                />
              ) : null}
              {row.item?.dryingLocation ? (
                <StatRow
                  label={t(
                    'orderDetail.physicalLocationLabels.drying_location',
                  )}
                  value={row.item.dryingLocation}
                />
              ) : null}
              <StatRow
                label={t('losses.trace.lastSeen')}
                value={
                  row.lastSeenAt
                    ? [
                        handledText,
                        row.lastSeenByRole
                          ? ((roles as Record<string, string>)[
                              row.lastSeenByRole
                            ] ?? row.lastSeenByRole)
                          : null,
                        row.lastSeenByName,
                        formatDate(row.lastSeenAt),
                      ]
                        .filter(Boolean)
                        .join(' · ')
                    : handledText
                }
              />
              <StatRow
                label={t(`losses.trace.markedByKind.${row.kind}`)}
                value={[
                  row.openedByRole
                    ? ((roles as Record<string, string>)[row.openedByRole] ??
                      row.openedByRole)
                    : null,
                  row.openedByName,
                  formatDate(row.openedAt),
                ]
                  .filter(Boolean)
                  .join(' · ')}
              />
              {row.kind === 'missing_at_dispatch' ? (
                <Text tone="muted">{t('losses.trace.dispatchContext')}</Text>
              ) : null}
              {(() => {
                const compensated = Number(row.compensatedAmount);
                const penalty = Number(row.penaltyAmount);
                const net = Number(row.netLoss);
                const noLoss =
                  closed &&
                  (row.outcome === 'found' ||
                    row.outcome === 'entry_error' ||
                    (Math.abs(net) < 0.01 &&
                      compensated < 0.01 &&
                      penalty < 0.01));
                const hasMoney = compensated > 0.01 || penalty > 0.01;

                if (noLoss) {
                  return (
                    <StatRow
                      label={t('losses.columns.netLoss')}
                      value={t('losses.netLossNone')}
                      tone="success"
                    />
                  );
                }
                return (
                  <>
                    <StatRow
                      label={t('losses.columns.netLoss')}
                      value={formatMoney(net)}
                      tone={
                        !hasMoney || Math.abs(net) < 0.01
                          ? 'muted'
                          : 'destructive'
                      }
                    />
                    {compensated > 0.01 ? (
                      <StatRow
                        label={t('losses.meta.compensation')}
                        value={formatMoney(compensated)}
                      />
                    ) : null}
                    {penalty > 0.01 ? (
                      <StatRow
                        label={t('losses.meta.penalty')}
                        value={formatMoney(penalty)}
                      />
                    ) : null}
                  </>
                );
              })()}
            </View>

            {row.conclusion ? (
              <Text>
                {t('losses.detail.conclusion')}: {row.conclusion}
              </Text>
            ) : null}

            {(row.history?.length ?? 0) > 0 ? (
              <View className="gap-2">
                <Text variant="bodyStrong">
                  {t('losses.detail.historyTitle')}
                </Text>
                {row.history.map((entry) => {
                  const outcomeLabel =
                    entry.outcome &&
                    (entry.outcome === 'found' ||
                      entry.outcome === 'compensated' ||
                      entry.outcome === 'written_off' ||
                      entry.outcome === 'entry_error')
                      ? t(`losses.outcome.${entry.outcome}`)
                      : entry.outcome;
                  return (
                    <View key={entry.id} className="gap-0.5">
                      <Text>
                        {entry.type === 'reopened'
                          ? t('losses.detail.historyReopened')
                          : t('losses.detail.historyResolved')}
                        {outcomeLabel ? ` · ${outcomeLabel}` : ''}
                      </Text>
                      <Text tone="muted">
                        {[
                          entry.actorRole
                            ? ((roles as Record<string, string>)[
                                entry.actorRole
                              ] ?? entry.actorRole)
                            : null,
                          entry.actorName,
                          formatDate(entry.at),
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </Text>
                      {entry.type === 'reopened' && entry.reason ? (
                        <Text tone="muted">
                          {t('losses.detail.reason')}: {entry.reason}
                        </Text>
                      ) : null}
                      {entry.conclusion ? (
                        <Text tone="muted">
                          {entry.type === 'reopened'
                            ? t('losses.detail.previousConclusion')
                            : t('losses.detail.conclusion')}
                          : {entry.conclusion}
                        </Text>
                      ) : null}
                    </View>
                  );
                })}
              </View>
            ) : null}

            <Text tone="muted">{t('losses.detail.moneyHint')}</Text>

            {!closed && row.itemStatus === 'lost' ? (
              <Button
                variant="outline"
                icon={PackageSearch}
                label={t('losses.actions.found')}
                loading={markFound.isPending}
                onPress={() => setConfirmFound(true)}
              />
            ) : null}
          </Card>
        )}
      </Screen>

      {row ? (
        <ConfirmSheet
          visible={confirmFound}
          onClose={() => setConfirmFound(false)}
          title={t('losses.foundConfirm.title')}
          description={foundConfirmDescription(t, {
            shortId: row.shortId,
            orderNumber: row.orderNumber,
            compensatedAmount: row.compensatedAmount,
            penaltyAmount: row.penaltyAmount,
            orderStatus: row.orderStatus,
          })}
          confirmLabel={t('losses.actions.found')}
          loading={markFound.isPending}
          onConfirm={() =>
            markFound.mutate(row.itemId, {
              onSuccess: () => {
                setConfirmFound(false);
                appToast.success('toast.orders.itemFound');
                router.replace('/losses');
              },
              onError: appToast.fromError,
            })
          }
        />
      ) : null}
    </>
  );
}
