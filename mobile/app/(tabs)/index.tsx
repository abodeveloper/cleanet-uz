import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useState } from 'react';
import { AppTopBar } from '~/components/app/AppTopBar';
import { Screen } from '~/components/ui';
import { AdminDashboard } from '~/features/dashboard/AdminDashboard';
import { CashierDashboard } from '~/features/dashboard/CashierDashboard';
import { DriverDashboard } from '~/features/dashboard/DriverDashboard';
import { OnSiteWasherDashboard } from '~/features/dashboard/OnSiteWasherDashboard';
import { OperatorDashboard } from '~/features/dashboard/OperatorDashboard';
import { PackagerDashboard } from '~/features/dashboard/PackagerDashboard';
import { SuperAdminDashboard } from '~/features/dashboard/SuperAdminDashboard';
import { WasherDashboard } from '~/features/dashboard/WasherDashboard';
import { useTranslation } from '~/i18n';
import { type UserRole, useCurrentUser } from '~/stores/auth-store';

/** Rolga mos panel — web `DashboardPage` dagi switch bilan bir xil ro'yxat. */
function RoleDashboard({ role }: { role: UserRole | undefined }) {
  switch (role) {
    case 'super_admin':
      return <SuperAdminDashboard />;
    case 'company_admin':
      return <AdminDashboard />;
    case 'manager':
    case 'operator':
      return <OperatorDashboard />;
    case 'cashier':
      return <CashierDashboard />;
    case 'driver':
      return <DriverDashboard />;
    case 'on_site_washer':
      return <OnSiteWasherDashboard />;
    case 'washer':
      return <WasherDashboard />;
    case 'packager':
      return <PackagerDashboard />;
    default:
      return null;
  }
}

/** Bosh sahifa — mazmuni rolga qarab. Web'dagi `DashboardPage` bilan bir mantiq. */
export default function DashboardScreen() {
  const { t } = useTranslation();
  const user = useCurrentUser();
  const queryClient = useQueryClient();
  const [refreshing, setRefreshing] = useState(false);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await queryClient.refetchQueries({ type: 'active' });
    setRefreshing(false);
  }, [queryClient]);

  const role = user?.role;

  return (
    <>
      <AppTopBar
        title={t('mobile.home.greeting', {
          name: user?.fullName?.split(' ')[0] ?? '',
        })}
        subtitle={user?.companyName ?? undefined}
      />

      <Screen onRefresh={() => void onRefresh()} refreshing={refreshing}>
        <RoleDashboard role={role} />
      </Screen>
    </>
  );
}
