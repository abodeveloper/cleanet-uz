import type { QueryClient } from '@tanstack/react-query';
import { queryKeys } from '@/api';
import { useAuthStore } from '@/stores/auth-store';
import type { Company } from '../types/company.types';
import type { CompanyBranding } from './useCompanyBranding';

export function syncCompanyLogoState(queryClient: QueryClient, company: Company) {
  queryClient.setQueryData(queryKeys.auth.company, company);

  // Branding keshida logodan tashqari amal huquqlari va maydon rejimlari ham
  // turadi. Butun obyektni qayta yozsak, ular yo'qoladi va menyu/majburiy
  // maydonlar keyingi so'rovgacha noto'g'ri ishlaydi — shuning uchun faqat
  // o'zgargan maydonlar ustiga qo'yiladi.
  queryClient.setQueryData<CompanyBranding>(
    ['company-branding', company.id],
    (prev) =>
      prev ? { ...prev, name: company.name, logoUrl: company.logoUrl } : prev,
  );

  const user = useAuthStore.getState().user;
  if (user) {
    useAuthStore.getState().updateUser({
      ...user,
      companyName: company.name,
      companyLogoUrl: company.logoUrl,
    });
  }
}
