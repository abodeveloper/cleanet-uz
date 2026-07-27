import { useMutation, useQueryClient } from '@tanstack/react-query';
import { queryKeys } from '@/api';
import { api } from '@/api';
import { appToast } from '@/lib/app-toast';
import type { Company } from '@/modules/companies';
import { syncCompanyLogoState } from './sync-company-logo-state';

export function useUploadCompanyLogo() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (file: File) => {
      const formData = new FormData();
      formData.append('file', file);
      const { data } = await api.post<{ url: string; company: Company }>(
        '/uploads/logo',
        formData,
        { headers: { 'Content-Type': 'multipart/form-data' } },
      );
      return data.company;
    },
    onSuccess: (company) => {
      syncCompanyLogoState(queryClient, company);
      queryClient.invalidateQueries({ queryKey: queryKeys.companies.all });
      appToast.success('toast.company.logoUpdated');
    },
    onError: appToast.fromError,
  });
}

export function useRemoveCompanyLogo() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async () => {
      const { data } = await api.delete<Company>('/companies/me/logo');
      return data;
    },
    onSuccess: (company) => {
      syncCompanyLogoState(queryClient, company);
      queryClient.invalidateQueries({ queryKey: queryKeys.companies.all });
      appToast.success('toast.company.logoRemoved');
    },
    onError: appToast.fromError,
  });
}
