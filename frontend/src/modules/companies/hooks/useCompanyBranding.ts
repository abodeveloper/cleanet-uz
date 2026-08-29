import { useEffect, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/api';
import { useAuthStore } from '@/stores/auth-store';
import type { UserRole } from '@/stores/auth-store';
import {
  canAccessIntake,
  canAccessWarehouse,
  canDoAction,
} from '@/lib/role-access';
import type {
  ActionPermissions,
  AllowedActions,
} from '@/modules/companies/action-permissions';
import type { CompanyFieldRules } from '@/lib/field-rules';

export interface CompanyBranding {
  name: string;
  logoUrl: string | null;
  waiverMaxAmount?: string;
  waiverCommentThreshold?: string;
  /** Hisoblangan amal huquqlari (rahbar doim ichida). */
  actionPermissions?: ActionPermissions;
  /** Joriy foydalanuvchi bajara oladigan amallar (userIds filtri bilan). */
  allowedActions?: AllowedActions;
  /** Hisoblangan maydon rejimlari (o'chirilgan / ixtiyoriy / majburiy). */
  fieldRules?: CompanyFieldRules;
}

export function useCompanyBranding() {
  const user = useAuthStore((s) => s.user);
  const updateUser = useAuthStore((s) => s.updateUser);
  const enabled = Boolean(user && user.role !== 'super_admin' && user.companyId);

  const query = useQuery({
    queryKey: ['company-branding', user?.companyId],
    queryFn: () =>
      api.get<CompanyBranding>('/companies/branding').then((r) => r.data),
    enabled,
    staleTime: 5 * 60 * 1000,
  });

  useEffect(() => {
    if (!query.data) return;

    const currentUser = useAuthStore.getState().user;
    if (!currentUser) return;

    if (
      currentUser.companyName !== query.data.name ||
      currentUser.companyLogoUrl !== query.data.logoUrl
    ) {
      updateUser({
        ...currentUser,
        companyName: query.data.name,
        companyLogoUrl: query.data.logoUrl,
      });
    }
  }, [query.data, updateUser]);

  return query;
}

export interface WaiverSettings {
  /** Kechish yoqilganmi (maksimal summa > 0). */
  enabled: boolean;
  /** Bir marta kechish mumkin bo'lgan maksimal summa. */
  maxAmount: number;
  /** Izohsiz kechish chegarasi (≤ shu summa izohsiz). */
  commentThreshold: number;
}

/**
 * Korxonaning kechib yuborish sozlamalarini qaytaradi. Branding so'rovi bilan
 * bir keshni ulashadi (barcha rollar uchun ochiq).
 */
export function useWaiverSettings(): WaiverSettings {
  const { data } = useCompanyBranding();
  const maxAmount = Number(data?.waiverMaxAmount ?? 0) || 0;
  const commentThreshold = Number(data?.waiverCommentThreshold ?? 0) || 0;
  return { enabled: maxAmount > 0, maxAmount, commentThreshold };
}

/**
 * Korxonaning amal huquqlari — menyu va sahifa ruxsatlari uchun.
 * Branding so'rovi bilan bir keshni ulashadi (barcha rollarga ochiq).
 * Yuklanmaguncha `undefined` qaytadi — bu holda faqat korxona rahbari
 * (kengaytirilmagan default) deb hisoblanadi.
 */
export function useCompanyPermissions(): ActionPermissions | undefined {
  const { data } = useCompanyBranding();
  return data?.actionPermissions;
}

export function useCompanyAllowedActions(): AllowedActions | undefined {
  const { data } = useCompanyBranding();
  return data?.allowedActions;
}

/** Joriy foydalanuvchi uchun amal huquqlari — dashboard, badge, forma. */
export function useActionAccess() {
  const role = useAuthStore((s) => s.user?.role) as UserRole | undefined;
  const allowedActions = useCompanyAllowedActions();
  const perms = useCompanyPermissions();

  return useMemo(
    () => ({
      canIntake: canDoAction(role, 'intake_confirm', perms, allowedActions),
      canWarehousePlace: canDoAction(
        role,
        'warehouse_place',
        perms,
        allowedActions,
      ),
      canAccessWarehouse: canAccessWarehouse(role, allowedActions, perms),
    }),
    [role, allowedActions, perms],
  );
}

/**
 * «Jismoniy joy» maydonlarining rejimi. Yuklanmaguncha katalog defaulti
 * ishlaydi — ya'ni yangi maydon o'z-o'zidan paydo bo'lib qolmaydi.
 */
export function useCompanyFieldRules(): CompanyFieldRules | undefined {
  const { data } = useCompanyBranding();
  return data?.fieldRules;
}
