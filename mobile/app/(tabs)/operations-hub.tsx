import { useRouter, type Href } from 'expo-router';
import {
  Archive,
  Inbox,
  LayoutGrid,
  PackageCheck,
  PackageOpen,
  Truck,
  Wind,
} from 'lucide-react-native';
import { View } from 'react-native';
import { useOpsQueueCounts, useOperatorReadyCounts } from '@/modules/orders';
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
  canAccessDispatch,
  canAccessIntake,
  canAccessOperationsBoards,
  canAccessReadyOrders,
  canAccessWarehouse,
  canAccessWorkshopDepartment,
} from '~/lib/role-access';
import { useCurrentRole } from '~/stores/auth-store';

/**
 * «Ish jarayoni» markazi — qabul → yuvish → qadoqlash → ombor.
 */
export default function OperationsHub() {
  const { t } = useTranslation();
  const router = useRouter();
  const role = useCurrentRole();
  const perms = useCompanyPermissions();
  const allowedActions = useCompanyAllowedActions();
  const { data: counts, refetch, isRefetching } = useOpsQueueCounts();
  const { data: readyCounts } = useOperatorReadyCounts(
    canAccessDispatch(role, perms, allowedActions) ||
      canAccessReadyOrders(role),
  );

  const showIntake = canAccessIntake(role, perms, allowedActions);
  const showReady = canAccessReadyOrders(role);
  const showDispatch = canAccessDispatch(role, perms, allowedActions);
  const showWash = canAccessWorkshopDepartment(role, 'wash');
  const showPack = canAccessWorkshopDepartment(role, 'pack');
  const showWarehouse = canAccessWarehouse(role, allowedActions, perms);
  const showLogistics = canAccessOperationsBoards(role);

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
          {showDispatch ? (
            <MetricCard
              label={t('nav.dispatch')}
              value={String(readyCounts?.dispatch ?? 0)}
              icon={PackageOpen}
              tone={readyCounts?.dispatch ? 'warning' : 'default'}
              onPress={() => router.push('/dispatch')}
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

          {showReady ? (
            <>
              {showIntake ? <Divider inset /> : null}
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

          {showDispatch ? (
            <>
              {showIntake || showReady ? <Divider inset /> : null}
              <ListRow
                icon={PackageOpen}
                iconTone="warning"
                title={t('nav.dispatch')}
                subtitle={t('tasks.dispatchPage.description')}
                right={
                  <CountBadge
                    count={readyCounts?.dispatch ?? 0}
                    tone="destructive"
                  />
                }
                onPress={() => router.push('/dispatch')}
              />
            </>
          ) : null}

          {showWash ? (
            <>
              {showIntake || showReady || showDispatch ? (
                <Divider inset />
              ) : null}
              <ListRow
                icon={Wind}
                iconTone="primary"
                title={t('nav.workshopWash')}
                subtitle={t('tasks.workshopLocations.description.wash')}
                onPress={() => router.push('/workshop/wash' as Href)}
              />
            </>
          ) : null}

          {showPack ? (
            <>
              <Divider inset />
              <ListRow
                icon={LayoutGrid}
                title={t('nav.workshopPack')}
                subtitle={t('tasks.workshopLocations.description.pack')}
                onPress={() => router.push('/workshop/pack' as Href)}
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

          {showLogistics ? (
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
