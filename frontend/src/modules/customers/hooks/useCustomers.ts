import type { FormPinSource } from '../pin-source';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { queryKeys } from '@/api';
import { appToast } from '@/lib/app-toast';
import { customersApi, type CustomerAddressInput } from '../api/customers.api';
import type {
  CreateCustomerFormData,
  UpdateCustomerFormData,
} from '../schemas/customer.schema';

export function useCustomer(id: string | undefined) {
  return useQuery({
    queryKey: queryKeys.customers.detail(id ?? ''),
    queryFn: () => customersApi.getById(id!),
    enabled: Boolean(id),
  });
}

export function useCustomerDuplicates(id: string | undefined) {
  return useQuery({
    queryKey: [...queryKeys.customers.detail(id ?? ''), 'duplicates'] as const,
    queryFn: () => customersApi.getDuplicates(id!),
    enabled: Boolean(id),
  });
}

/** Ikki kartani bitta qilish — ikkala karta va ro'yxatlar yangilanadi. */
export function useMergeCustomer() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, otherId }: { id: string; otherId: string }) =>
      customersApi.merge(id, otherId),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: queryKeys.customers.all });
      void qc.invalidateQueries({ queryKey: ['order-requests'] });
    },
  });
}

/** Bosqich chiplari soni — ro'yxat bilan bir xil filtrlar (bosqichsiz). */
export function useCustomerStageCounts(params: Record<string, unknown>) {
  const rest = Object.fromEntries(
    Object.entries(params).filter(
      ([key]) => !['stage', 'page', 'limit', 'sortBy', 'sortOrder'].includes(key),
    ),
  );
  return useQuery({
    queryKey: [...queryKeys.customers.all, 'stage-counts', rest],
    queryFn: () => customersApi.stageCounts(rest),
  });
}

export function useCustomerLocationHistory(id: string | undefined) {
  return useQuery({
    queryKey: queryKeys.customers.locationHistory(id ?? ''),
    queryFn: () => customersApi.getLocationHistory(id!),
    enabled: Boolean(id),
  });
}

export function useCustomerDebtDueHistory(
  id: string | undefined,
  enabled = true,
) {
  return useQuery({
    queryKey: queryKeys.customers.debtDueHistory(id ?? ''),
    queryFn: () => customersApi.getDebtDueHistory(id!),
    enabled: Boolean(id) && enabled,
  });
}

export function useCreateCustomer() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (data: CreateCustomerFormData) => customersApi.create(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.customers.all });
      appToast.success('toast.customers.created');
    },
    onError: appToast.fromError,
  });
}

export function useUpdateCustomer(id: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (data: UpdateCustomerFormData) => customersApi.update(id, data),
    onSuccess: (customer) => {
      queryClient.setQueryData(queryKeys.customers.detail(id), customer);
      queryClient.invalidateQueries({ queryKey: queryKeys.customers.all });
      queryClient.invalidateQueries({
        queryKey: queryKeys.customers.locationHistory(id),
      });
      appToast.success('toast.customers.updated');
    },
    onError: appToast.fromError,
  });
}

export function useUpdateCustomerLocation(customerId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (data: {
      address?: string;
      locationLat?: number;
      locationLng?: number;
      locationSource?: FormPinSource | 'visit';
    }) =>
      customersApi.updateLocation(customerId, data),
    onSuccess: () => {
      // Prefiks — `myTasks(params)` uchinchi elementli kalit bilan
      // `myTasks()` (undefined) MOS KELMAYDI; kartada pin saqlanib,
      // ro‘yxat eski «koordinatasiz» holatda qolardi.
      queryClient.invalidateQueries({ queryKey: ['orders', 'my-tasks'] });
      queryClient.invalidateQueries({ queryKey: queryKeys.orders.all });
      queryClient.invalidateQueries({ queryKey: ['operations'] });
      queryClient.invalidateQueries({ queryKey: queryKeys.customers.all });
      queryClient.invalidateQueries({ queryKey: queryKeys.customers.detail(customerId) });
      queryClient.invalidateQueries({
        queryKey: queryKeys.customers.locationHistory(customerId),
      });
      appToast.success('toast.customers.locationUpdated');
    },
    onError: appToast.fromError,
  });
}

export function useToggleCustomerActive() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, isActive }: { id: string; isActive: boolean }) =>
      customersApi.setActive(id, isActive),
    onSuccess: (customer, variables) => {
      queryClient.setQueryData(queryKeys.customers.detail(variables.id), customer);
      queryClient.invalidateQueries({ queryKey: queryKeys.customers.all });
      appToast.success(
        variables.isActive ? 'toast.customers.activated' : 'toast.customers.deactivated',
      );
    },
    onError: appToast.fromError,
  });
}

export function useToggleCustomerBlacklist() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, isBlacklisted }: { id: string; isBlacklisted: boolean }) =>
      customersApi.setBlacklisted(id, isBlacklisted),
    onSuccess: (customer, variables) => {
      queryClient.setQueryData(queryKeys.customers.detail(variables.id), customer);
      queryClient.invalidateQueries({ queryKey: queryKeys.customers.all });
      appToast.success(
        variables.isBlacklisted
          ? 'toast.customers.blacklisted'
          : 'toast.customers.unblacklisted',
      );
    },
    onError: appToast.fromError,
  });
}

export function useToggleCustomerSmsOptOut() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, smsOptOut }: { id: string; smsOptOut: boolean }) =>
      customersApi.setSmsOptOut(id, smsOptOut),
    onSuccess: (customer, variables) => {
      queryClient.setQueryData(queryKeys.customers.detail(variables.id), customer);
      appToast.success(
        variables.smsOptOut
          ? 'toast.customers.smsOptedOut'
          : 'toast.customers.smsOptedIn',
      );
    },
    onError: appToast.fromError,
  });
}

/** Aksiya SMS'iga rozilik — xodim mijoz AYTGANINI yozadi (bitta karta). */
export function useToggleCustomerPromoSms() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, consent }: { id: string; consent: boolean }) =>
      customersApi.setPromoSmsConsent(id, consent),
    onSuccess: (customer, variables) => {
      queryClient.setQueryData(queryKeys.customers.detail(variables.id), customer);
      appToast.success(
        variables.consent
          ? 'toast.customers.promoSmsConsented'
          : 'toast.customers.promoSmsRevoked',
      );
    },
    onError: appToast.fromError,
  });
}

export function useDeleteCustomer() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: string) => customersApi.remove(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.customers.all });
      appToast.success('toast.customers.deleted');
    },
    onError: appToast.fromError,
  });
}

export function useCustomerMapPoints(params: Record<string, string>, enabled = true) {
  return useQuery({
    queryKey: ['customers', 'map', params],
    queryFn: () => customersApi.getMapPoints(params),
    enabled,
  });
}

export function useDebtorsSummary(enabled = true) {
  return useQuery({
    queryKey: ['customers', 'debtors', 'summary'],
    queryFn: customersApi.getDebtorsSummary,
    enabled,
  });
}

export function useUpdateDebtDue(id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (debtDueAt: string | null) => customersApi.updateDebtDue(id, debtDueAt),
    onSuccess: (customer) => {
      queryClient.setQueryData(queryKeys.customers.detail(id), customer);
      queryClient.invalidateQueries({ queryKey: ['customers', 'debtors'] });
      queryClient.invalidateQueries({ queryKey: queryKeys.customers.all });
      queryClient.invalidateQueries({
        queryKey: queryKeys.customers.debtDueHistory(id),
      });
      appToast.success('toast.customers.dueDateUpdated');
    },
    onError: appToast.fromError,
  });
}

export const customerAddressesKey = (id: string | null | undefined) =>
  ['customers', id, 'saved-addresses'] as const;

/** Mijoz manzillari — sahifa, buyurtma formasi va mijoz ilovasi bitta ro'yxat. */
export function useCustomerAddresses(id: string | null | undefined) {
  return useQuery({
    queryKey: customerAddressesKey(id),
    queryFn: () => customersApi.savedAddresses(id!),
    enabled: Boolean(id),
    staleTime: 60_000,
  });
}

export function useCustomerLinks(id: string, enabled = true) {
  return useQuery({
    queryKey: ['customers', id, 'links'] as const,
    queryFn: () => customersApi.links(id),
    enabled,
    staleTime: 60_000,
  });
}

/** Manzil amallari. Asosiysi kartada ham turadi — mijoz ham yangilanadi. */
export function useCustomerAddressActions(id: string) {
  const queryClient = useQueryClient();
  const done = {
    onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.customers.all }),
    onError: appToast.fromError,
  };
  return {
    save: useMutation({
      mutationFn: (v: { input: CustomerAddressInput; addressId?: string }) =>
        customersApi.saveAddress(id, v.input, v.addressId),
      ...done,
    }),
    makeMain: useMutation({
      mutationFn: (addressId: string) => customersApi.makeMainAddress(id, addressId),
      ...done,
    }),
    remove: useMutation({
      mutationFn: (addressId: string) => customersApi.removeAddress(id, addressId),
      ...done,
    }),
  };
}
