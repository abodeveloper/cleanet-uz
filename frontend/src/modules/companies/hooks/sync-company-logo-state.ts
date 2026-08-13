import type { QueryClient } from '@tanstack/react-query';
import { queryKeys } from '@/api';
import { useAuthStore } from '@/stores/auth-store';
import type { Company } from '../types/company.types';

export function syncCompanyLogoState(queryClient: QueryClient, company: Company) {
  queryClient.setQueryData(queryKeys.auth.company, company);
  queryClient.setQueryData(['company-branding', company.id], {
    name: company.name,
    logoUrl: company.logoUrl,
    waiverMaxAmount: company.waiverMaxAmount,
    waiverCommentThreshold: company.waiverCommentThreshold,
  });

  const user = useAuthStore.getState().user;
  if (user) {
    useAuthStore.getState().updateUser({
      ...user,
      companyName: company.name,
      companyLogoUrl: company.logoUrl,
    });
  }
}
