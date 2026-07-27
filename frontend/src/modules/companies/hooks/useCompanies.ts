import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { queryKeys } from '@/api';
import { appToast } from '@/lib/app-toast';
import { companiesApi } from '../api/companies.api';
import type {
  CreateCompanyFormData,
  UpdateCompanyStatusFormData,
} from '../schemas/company.schema';

export function useCompanyStats(enabled = true) {
  return useQuery({
    queryKey: queryKeys.companies.stats,
    queryFn: companiesApi.getStats,
    enabled,
  });
}

export function useCreateCompany() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (data: CreateCompanyFormData) => companiesApi.create(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.companies.all });
      appToast.success('toast.companies.created');
    },
    onError: appToast.fromError,
  });
}

export function useUpdateCompanyStatus() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      id,
      data,
    }: {
      id: string;
      data: UpdateCompanyStatusFormData;
    }) => companiesApi.updateStatus(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.companies.all });
      appToast.success('toast.companies.statusUpdated');
    },
    onError: appToast.fromError,
  });
}
