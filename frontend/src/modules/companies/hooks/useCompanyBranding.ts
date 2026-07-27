import { useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/api';
import { useAuthStore } from '@/stores/auth-store';

interface CompanyBranding {
  name: string;
  logoUrl: string | null;
  waiverMaxAmount?: string;
  waiverCommentThreshold?: string;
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
