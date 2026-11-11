import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCompanyBranding } from '@/modules/companies';
import { orderContractsApi } from './api';

const key = (orderId: string) => ['orders', 'contract', orderId];

export function useOrderContract(orderId: string, enabled = true) {
  return useQuery({
    queryKey: key(orderId),
    queryFn: () => orderContractsApi.get(orderId),
    enabled,
  });
}

function useContractMutation<T>(orderId: string, fn: (input: T) => Promise<unknown>) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: (data) => client.setQueryData(key(orderId), data),
  });
}

export function useAddContractPhoto(orderId: string) {
  return useContractMutation(orderId, (photo: Blob) => orderContractsApi.add(orderId, photo));
}

export function useRemoveContractPhoto(orderId: string) {
  return useContractMutation(orderId, (photoId: string) =>
    orderContractsApi.remove(orderId, photoId),
  );
}

export function useSkipContract(orderId: string) {
  return useContractMutation(orderId, (reason: string) =>
    orderContractsApi.skip(orderId, reason),
  );
}

/** Rasm KESHLANMAYDI: oyna yopilgach mijoz imzosi xotirada qolmasin. */
export function useContractPhoto(orderId: string, photoId: string | null) {
  return useQuery({
    queryKey: ['orders', 'contract', orderId, 'photo', photoId],
    queryFn: () => orderContractsApi.photo(orderId, photoId!),
    enabled: Boolean(photoId),
    gcTime: 0,
    staleTime: 0,
    retry: false,
  });
}

/** «Mashinaga oldim» shu holatga qaraydi; yakuniy qaror serverda. */
export function useContractBlocked(orderId: string) {
  const { data: branding } = useCompanyBranding();
  const { data } = useOrderContract(orderId, branding?.pickupContractRequired === true);
  return !!data?.required && data.photos.length === 0 && !data.skipped;
}
