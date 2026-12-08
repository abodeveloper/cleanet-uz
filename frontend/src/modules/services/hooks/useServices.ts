import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { queryKeys } from '@/api';
import { appToast } from '@/lib/app-toast';
import { servicesApi, type UpdateServiceInput } from '../api/services.api';
import type { CreateServiceFormData, ServiceCategoryFormData } from '../schemas/service.schema';
import type { TemplateServiceInput } from '../types/service.types';

export function useService(id: string | undefined) {
  return useQuery({
    queryKey: queryKeys.services.detail(id ?? ''),
    queryFn: () => servicesApi.getById(id!),
    enabled: Boolean(id),
  });
}

/** Hamma xizmat — sahifa kategoriyalarga o'zi yig'adi (`groupServiceCategories`). */
export function useServiceCatalog() {
  return useQuery({
    queryKey: [...queryKeys.services.all, 'catalog'],
    queryFn: () => servicesApi.catalog(),
  });
}

export function useUpdateServiceCategory() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ key, data }: { key: string; data: ServiceCategoryFormData }) => servicesApi.updateCategory(key, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.services.all });
      appToast.success('toast.services.updated');
    },
    onError: appToast.fromError,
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

export function useRenameVariant() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, variantName }: { id: string; variantName: string }) => servicesApi.renameVariant(id, variantName),
    onSuccess: () => {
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

/** Tayyor xizmatlar — korxonada yo'qlari. */
export function useServiceTemplates(enabled: boolean) {
  return useQuery({
    queryKey: [...queryKeys.services.all, 'templates'],
    queryFn: () => servicesApi.templates(),
    enabled,
  });
}

export function useCreateFromTemplates() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (items: TemplateServiceInput[]) => servicesApi.createFromTemplates(items),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.services.all });
      queryClient.invalidateQueries({ queryKey: ['readiness'] });
    },
  });
}
