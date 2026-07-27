import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { queryKeys } from '@/api';
import { appToast } from '@/lib/app-toast';
import { servicesApi } from '../api/services.api';
import type {
  CreateServiceFormData,
  UpdateServiceFormData,
} from '../schemas/service.schema';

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
    mutationFn: (data: UpdateServiceFormData) => servicesApi.update(id, data),
    onSuccess: (service) => {
      queryClient.setQueryData(queryKeys.services.detail(id), service);
      queryClient.invalidateQueries({ queryKey: queryKeys.services.all });
      appToast.success('toast.services.updated');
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
