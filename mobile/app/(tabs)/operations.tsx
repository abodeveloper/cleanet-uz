import { Redirect, type Href } from 'expo-router';
import {
  useCompanyAllowedActions,
  useCompanyPermissions,
} from '@/modules/companies/hooks/useCompanyBranding';
import { WorkshopLocationsScreen } from '~/features/orders/WorkshopLocationsScreen';
import { getTabConfig } from '~/lib/nav';
import { useCurrentRole } from '~/stores/auth-store';
import OperationsHub from './operations-hub';

/**
 * Ofis tabi: asosiy bo‘lim (Yuvish) yoki eski hub ro‘yxati.
 */
export default function OperationsScreen() {
  const role = useCurrentRole();
  const perms = useCompanyPermissions();
  const allowedActions = useCompanyAllowedActions();
  const tab = getTabConfig('operations', role, perms, allowedActions);

  if (tab?.path === '/workshop/wash') {
    return <WorkshopLocationsScreen department="wash" />;
  }
  if (tab?.path === '/workshop/pack') {
    return <WorkshopLocationsScreen department="pack" />;
  }
  if (tab?.path?.startsWith('/workshop/')) {
    return <Redirect href={tab.path as Href} />;
  }

  return <OperationsHub />;
}
