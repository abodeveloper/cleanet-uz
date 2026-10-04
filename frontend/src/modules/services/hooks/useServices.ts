import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { queryKeys } from '@/api';
import { appToast } from '@/lib/app-toast';
import { servicesApi, type UpdateServiceInput } from '../api/services.api';
import type { CreateServiceFormData } from '../schemas/service.schema';

export function useService(id: string | undefined) {
  return useQuery({
    queryKey: queryKeys.services.detail(id ?? ''),
    queryFn: () => servicesApi.getById(id!),
    enabled: Boolean(id),
  });
}

export function useCreateService() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (data: CreateServiceFormData) => servicesApi.create(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.services.all });
      appToast.success('toast.services.created');
    },
    onError: appToast.fromError,
  });
}

export function useUpdateService(id: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (data: UpdateServiceInput) => servicesApi.update(id, data),
    onSuccess: (service) => {
      queryClient.setQueryData(queryKeys.services.detail(id), service);
      queryClient.invalidateQueries({ queryKey: queryKeys.services.all });
      // Xizmat tarifi ish haqi sahifasidagi jadval va rejalar ro'yxatida ham.
      queryClient.invalidateQueries({ queryKey: ['payroll'] });
      // Xodim tarifi o'zgargan bo'lsa ekran o'zi aytadi (qachondan, nechta
      // xodimga) — ikki xabar ustma-ust chiqmasin.
      if (!service.rateChange || service.rateChange.status === 'none') {
        appToast.success('toast.services.updated');
      }
    },
    onError: appToast.fromError,
  });
}

export function useDeleteService() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: string) => servicesApi.remove(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.services.all });
      appToast.success('toast.services.deleted');
    },
    onError: appToast.fromError,
  });
}
