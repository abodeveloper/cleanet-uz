import { useRouter } from 'expo-router';
import {
  Archive,
  Factory,
  Inbox,
  PackageCheck,
  Truck,
} from 'lucide-react-native';
import { View } from 'react-native';
import { useOpsQueueCounts } from '@/modules/orders';
import {
  useCompanyPermissions,
  useCompanyAllowedActions,
} from '@/modules/companies/hooks/useCompanyBranding';
import { AppTopBar } from '~/components/app/AppTopBar';
import {
  CountBadge,
  Divider,
  ListGroup,
  ListRow,
  MetricCard,
  MetricGrid,
  Screen,
} from '~/components/ui';
import { useTranslation } from '~/i18n';
import {
  canAccessIntake,
  canAccessOperationsBoards,
  canAccessReadyOrders,
  canAccessWarehouse,
} from '~/lib/role-access';
import { useCurrentRole } from '~/stores/auth-store';

/**
 * «Ish jarayoni» markazi — qabul → sex → tayyor → ombor → logistika.
 * Mobilda web'dagi keng doskalar sig'maydi, shuning uchun bu ekran
 * navbatlar holatini ko'rsatadi va tegishli ro'yxatga olib boradi.
 */
export default function OperationsScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const role = useCurrentRole();
  const perms = useCompanyPermissions();
  const allowedActions = useCompanyAllowedActions();
  const { data: counts, refetch, isRefetching } = useOpsQueueCounts();

  const showIntake = canAccessIntake(role, perms, allowedActions);
  const showReady = canAccessReadyOrders(role);
  const showWarehouse = canAccessWarehouse(role, allowedActions, perms);

  return (
    <>
      <AppTopBar title={t('nav.operations')} />

      <Screen onRefresh={() => void refetch()} refreshing={isRefetching}>
        <MetricGrid>
          {showIntake ? (
            <MetricCard
              label={t('nav.intake')}
              value={String(counts?.intake ?? 0)}
              icon={Inbox}
              tone={counts?.intake ? 'warning' : 'default'}
              onPress={() => router.push('/intake')}
            />
          ) : null}
          {showReady ? (
            <MetricCard
              label={t('nav.readyOrders')}
              value={String(counts?.ready ?? 0)}
              icon={PackageCheck}
              tone={counts?.readyOverdue ? 'destructive' : 'primary'}
              hint={
                counts?.readyOverdue
                  ? t('dashboard.metric.overdue') + ': ' + counts.readyOverdue
                  : undefined
              }
              onPress={() => router.push('/ready-orders')}
            />
          ) : null}
          {showWarehouse ? (
            <MetricCard
              label={t('nav.warehouse')}
              value={String(counts?.warehouse ?? 0)}
              icon={Archive}
              tone={counts?.warehouseOverdue ? 'destructive' : 'default'}
              hint={
                counts?.warehouseOverdue
                  ? t('dashboard.metric.overdue') + ': ' + counts.warehouseOverdue
                  : undefined
              }
              onPress={() => router.push('/warehouse')}
            />
          ) : null}
        </MetricGrid>

        <ListGroup title={t('nav.operations')}>
          {showIntake ? (
            <ListRow
              icon={Inbox}
              iconTone="warning"
              title={t('nav.intake')}
              subtitle={t('tasks.intake.description')}
              right={<CountBadge count={counts?.intake ?? 0} tone="destructive" />}
              onPress={() => router.push('/intake')}
            />
          ) : null}

          {canAccessOperationsBoards(role) ? (
            <>
              {showIntake ? <Divider inset /> : null}
              <ListRow
                icon={Factory}
                iconTone="primary"
                title={t('nav.operationsWorkshop')}
                onPress={() => router.push('/operations/workshop')}
              />
            </>
          ) : null}

          {showReady ? (
            <>
              <Divider inset />
              <ListRow
                icon={PackageCheck}
                iconTone="success"
                title={t('nav.readyOrders')}
                subtitle={t('tasks.operator.description')}
                right={<CountBadge count={counts?.ready ?? 0} />}
                onPress={() => router.push('/ready-orders')}
              />
            </>
          ) : null}

          {showWarehouse ? (
            <>
              <Divider inset />
              <ListRow
                icon={Archive}
                title={t('nav.warehouse')}
                subtitle={t('tasks.warehouse.description')}
                right={<CountBadge count={counts?.warehouse ?? 0} />}
                onPress={() => router.push('/warehouse')}
              />
            </>
          ) : null}

          {canAccessOperationsBoards(role) ? (
            <>
              <Divider inset />
              <ListRow
                icon={Truck}
                title={t('nav.operationsLogistics')}
                onPress={() => router.push('/operations/logistics')}
              />
            </>
          ) : null}
        </ListGroup>

        <View className="h-2" />
      </Screen>
    </>
  );
}
