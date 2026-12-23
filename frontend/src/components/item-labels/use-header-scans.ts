import { useMediaQuery } from '@/hooks/useMediaQuery';
import { canViewCustomers } from '@/lib/role-access';
import { useCompanyBranding } from '@/modules/companies';
import { useAuthStore } from '@/stores/auth-store';

/**
 * Sarlavhadagi ikki skaner: mijozning «Bonus» QR'i va buyum yorlig'i. Telefonda
 * ikkalasi yoqilgan bo'lsa BITTA tugma ikkala kodni o'qiydi: ikki tugma bilan
 * «Cleanet» yozuvi «C…» bo'lib qolardi (rahbar, 2026-12-23).
 */
export function useHeaderScans(): { customer: boolean; label: boolean; merged: boolean } {
  const role = useAuthStore((s) => s.user?.role);
  const { data: branding } = useCompanyBranding();
  const phone = useMediaQuery('(max-width: 1023px)');
  const customer = Boolean(branding?.bonusProgramEnabled) && canViewCustomers(role);
  const label = branding?.itemLabelsEnabled === true;
  return { customer, label, merged: phone && customer && label };
}
