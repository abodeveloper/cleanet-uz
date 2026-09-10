import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import { useRouter } from 'expo-router';
import { PackageSearch } from 'lucide-react-native';
import {
  useCompanyAllowedActions,
  useCompanyPermissions,
} from '@/modules/companies/hooks/useCompanyBranding';
import {
  useLossCases,
  useLossCounts,
  useMarkLossItemFound,
  lastHandledAction,
  lastHandledActionKey,
  foundConfirmDescription,
  type LossCase,
  type LossListSection,
} from '@/modules/losses';
import { canAccessLosses } from '~/lib/role-access';
import { useCurrentRole } from '~/stores/auth-store';
import {
  appToast,
  Badge,
  Button,
  Card,
  ConfirmSheet,
  EmptyState,
  Screen,
  ScreenHeader,
  SegmentedControl,
  SkeletonList,
  StatRow,
  Text,
} from '~/components/ui';
import { useFormatDate, useLabels, useTranslation } from '~/i18n';
import { formatMoney } from '~/lib/format';

/**
 * «Yo'qotishlar» — navbat. Tafsilot `/losses/[id]` da.
 *
 * Pulli qaror (tovon, jarima, xulosa) ATAYLAB web'da: u pul yozuvlari
 * bilan yonma-yon qabul qilinadi. «Topildi» esa telefon bilan ish
 * joyida qayd etiladi.
 */
export default function LossesScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const { formatDate } = useFormatDate();
  const { orderStatus } = useLabels();
  const role = useCurrentRole();
  const perms = useCompanyPermissions();
  const allowedActions = useCompanyAllowedActions();
  const canView = canAccessLosses(role, perms, allowedActions);
  const [section, setSection] = useState<LossListSection>('open');

  useEffect(() => {
    if (allowedActions === undefined && role && role !== 'company_admin') return;
    if (!canView) router.replace('/');
  }, [allowedActions, canView, role, router]);

  const counts = useLossCounts(canView);
  const { data, isLoading, refetch, isRefetching } = useLossCases(
    { section },
    canView,
  );
  const rows = data?.items ?? [];

  return (
    <>
      <ScreenHeader title={t('losses.title')} subtitle={t('losses.subtitle')} />

      <Screen onRefresh={() => void refetch()} refreshing={isRefetching}>
        <SegmentedControl<LossListSection>
          value={section}
          onChange={setSection}
          options={[
            {
              value: 'open',
              label: t('losses.sections.open'),
              count: counts.data?.open,
            },
            {
              value: 'closed',
              label: t('losses.sections.closed'),
              count: counts.data?.closed,
            },
            { value: 'all', label: t('losses.sections.all') },
          ]}
        />

        {isLoading ? (
          <SkeletonList count={4} />
        ) : rows.length === 0 ? (
          <EmptyState
            icon={PackageSearch}
            title={t(`losses.empty.${section}.title`)}
            description={t(`losses.empty.${section}.description`)}
          />
        ) : (
          rows.map((row) => (
            <LossCaseCard
              key={row.id}
              row={row}
              statusLabels={orderStatus as Record<string, string>}
              formatDate={formatDate}
              onOpen={() => router.push(`/losses/${row.id}`)}
            />
          ))
        )}
      </Screen>
    </>
  );
}

function LossCaseCard({
  row,
  statusLabels,
  formatDate,
  onOpen,
}: {
  row: LossCase;
  statusLabels: Record<string, string>;
  formatDate: (value: string) => string;
  onOpen: () => void;
}) {
  const { t } = useTranslation();
  const handledAction = lastHandledAction(row.lastSeenStatus);
  const handledText =
    handledAction === 'fallback'
      ? t(lastHandledActionKey(row.lastSeenStatus), {
          stage:
            (row.lastSeenStatus &&
              (statusLabels[row.lastSeenStatus] ?? row.lastSeenStatus)) ||
            '',
        })
      : t(lastHandledActionKey(row.lastSeenStatus));
  const closed = row.status === 'resolved';
  const markFound = useMarkLossItemFound();
  const [confirmFound, setConfirmFound] = useState(false);

  return (
    <Pressable onPress={onOpen}>
      <Card className="gap-3">
        <View className="flex-row flex-wrap items-center gap-2">
          <Text variant="heading">{row.shortId}</Text>
          {row.overdue && !closed ? (
            <Badge tone="destructive" label={t('losses.overdue')} />
          ) : null}
        </View>

        {closed ? (
          <View className="gap-2">
            <Badge
              tone={
                row.outcome === 'found'
                  ? 'success'
                  : row.outcome === 'compensated'
                    ? 'info'
                    : 'neutral'
              }
              label={
                row.outcome
                  ? t(`losses.outcome.${row.outcome}`)
                  : t('losses.status.resolved')
              }
            />
            <StatRow
              label={t('losses.meta.kind')}
              value={t(`losses.kind.${row.kind}`)}
            />
            {row.closedAt ? (
              <StatRow
                label={t('losses.meta.closed')}
                value={[formatDate(row.closedAt), row.closedByName]
                  .filter(Boolean)
                  .join(' · ')}
              />
            ) : null}
            {row.conclusion ? (
              <Text tone="muted" numberOfLines={2}>
                {t('losses.detail.conclusion')}: {row.conclusion}
              </Text>
            ) : null}
          </View>
        ) : (
          <>
            <Text variant="bodyStrong">{t(`losses.kind.${row.kind}`)}</Text>
            {row.serviceName ? (
              <Text tone="muted">{row.serviceName}</Text>
            ) : null}
            {row.reason ? (
              <Text tone="muted">
                {t('losses.detail.reason')}: {row.reason}
              </Text>
            ) : null}
          </>
        )}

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
          {!closed ? (
            <>
              <StatRow
                label={t('losses.trace.lastSeen')}
                value={
                  row.lastSeenAt
                    ? `${handledText} · ${formatDate(row.lastSeenAt)}${row.lastSeenByName ? ` · ${row.lastSeenByName}` : ''}`
                    : handledText
                }
              />
              <StatRow
                label={t(`losses.trace.markedByKind.${row.kind}`)}
                value={formatDate(row.openedAt)}
              />
            </>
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

            if (noLoss || (closed && !hasMoney)) {
              return (
                <StatRow
                  label={t('losses.columns.netLoss')}
                  value={t('losses.netLossNone')}
                  tone="success"
                />
              );
            }
            if (!hasMoney) {
              return (
                <StatRow
                  label={t('losses.columns.netLoss')}
                  value={t('losses.netLossPending')}
                  tone="muted"
                />
              );
            }
            return (
              <>
                <StatRow
                  label={t('losses.columns.netLoss')}
                  value={formatMoney(net)}
                  tone={Math.abs(net) < 0.01 ? 'muted' : 'destructive'}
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

        {!closed && row.itemStatus === 'lost' ? (
          <Button
            variant="outline"
            icon={PackageSearch}
            label={t('losses.actions.found')}
            loading={markFound.isPending}
            onPress={() => setConfirmFound(true)}
          />
        ) : null}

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
              },
              onError: appToast.fromError,
            })
          }
        />
      </Card>
    </Pressable>
  );
}
