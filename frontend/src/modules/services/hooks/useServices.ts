import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { queryKeys } from '@/api';
import { appToast } from '@/lib/app-toast';
import { servicesApi, type UpdateServiceInput } from '../api/services.api';
import type { CreateServiceFormData, ServiceCategoryFormData } from '../schemas/service.schema';
import type { CatalogService, ServicePricesInput, TemplateServiceInput } from '../types/service.types';

export function useService(id: string | undefined) {
  return useQuery({
    queryKey: queryKeys.services.detail(id ?? ''),
    queryFn: () => servicesApi.getById(id!),
    enabled: Boolean(id),
  });
}

const catalogKey = [...queryKeys.services.all, 'catalog'];

/** Hamma xizmat — sahifa kategoriyalarga o'zi yig'adi (`groupServiceCategories`). */
export function useServiceCatalog() {
  return useQuery({
    queryKey: catalogKey,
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

/** Kartadagi switch: darhol suriladi, server rad etsa qaytadi. */
export function useSetServiceActive() {
  const queryClient = useQueryClient();
  const patch = (id: string, isActive: boolean) =>
    queryClient.setQueryData<CatalogService[]>(catalogKey, (rows) => rows?.map((s) => (s.id === id ? { ...s, isActive } : s)));
  return useMutation({
    mutationFn: ({ id, isActive }: { id: string; isActive: boolean }) => servicesApi.setActive(id, isActive),
    onMutate: async ({ id, isActive }) => {
      await queryClient.cancelQueries({ queryKey: catalogKey });
      patch(id, isActive);
    },
    onSuccess: (_, { isActive }) => appToast.success(isActive ? 'toast.services.activated' : 'toast.services.deactivated'),
    onError: (error, { id, isActive }) => {
      patch(id, !isActive);
      appToast.fromError(error);
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.services.all });
      queryClient.invalidateQueries({ queryKey: ['payroll'] });
      queryClient.invalidateQueries({ queryKey: ['readiness'] });
    },
  });
}

/** Ro'yxat tarkibi o'zgardi: ish haqi jadvali va tayyorlik ham shundan. */
function invalidateCatalog(queryClient: QueryClient) {
  queryClient.invalidateQueries({ queryKey: queryKeys.services.all });
  queryClient.invalidateQueries({ queryKey: ['payroll'] });
  queryClient.invalidateQueries({ queryKey: ['readiness'] });
}

export function useUpdateServicePrices() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: ServicePricesInput) => servicesApi.updatePrices(input),
    onSuccess: ({ rateChange }) => {
      invalidateCatalog(queryClient);
      // Haq o'zgargan bo'lsa oyna o'zi aytadi (qachondan, nechta xodimga).
      if (!rateChange || rateChange.status === 'none') appToast.success('toast.services.updated');
    },
    onError: appToast.fromError,
  });
}

export function useDeleteService() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: string) => servicesApi.remove(id),
    onSuccess: (res) => {
      invalidateCatalog(queryClient);
      appToast.success(res.archived ? 'toast.services.archived' : 'toast.services.deleted');
    },
    onError: appToast.fromError,
  });
}

export function useDeleteServiceCategory() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (key: string) => servicesApi.removeCategory(key),
    onSuccess: ({ archived }) => {
      invalidateCatalog(queryClient);
      if (archived) appToast.success('toast.services.categoryArchived', { count: archived });
      else appToast.success('toast.services.categoryDeleted');
    },
    onError: appToast.fromError,
  });
}

export function useServiceArchive(enabled: boolean) {
  return useQuery({
    queryKey: [...queryKeys.services.all, 'archive'],
    queryFn: () => servicesApi.archive(),
    enabled,
  });
}

export function useRestoreService() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => servicesApi.restore(id),
    onSuccess: () => {
      invalidateCatalog(queryClient);
      appToast.success('toast.services.restored');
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
