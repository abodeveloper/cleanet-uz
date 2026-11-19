import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { appToast } from '@/lib/app-toast';
import { instagramApi } from './api';

export const INSTAGRAM_STATUS_KEY = ['instagram', 'accounts'] as const;

export function useInstagramStatus(enabled = true) {
  return useQuery({
    queryKey: INSTAGRAM_STATUS_KEY,
    queryFn: instagramApi.status,
    enabled,
  });
}

/** Meta oynasiga o'tadi — sahifa tark etiladi, natija callback sahifasida. */
export function useStartInstagramConnect() {
  return useMutation({
    mutationFn: instagramApi.connectUrl,
    onSuccess: ({ url }) => {
      window.location.assign(url);
    },
    onError: appToast.fromError,
  });
}

/**
 * Meta qaytargan kodni serverga beradi. Xato toast bilan emas, sahifaning
 * o'zida ko'rsatiladi — callback sahifasida boshqa hech narsa yo'q.
 */
export function useCompleteInstagramConnect() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: instagramApi.connect,
    onSuccess: (data) => {
      queryClient.setQueryData(INSTAGRAM_STATUS_KEY, {
        available: data.available,
        aiEnabled: data.aiEnabled,
        accounts: data.accounts,
      });
    },
  });
}

export function useDisconnectInstagram() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: instagramApi.disconnect,
    onSuccess: (data) => {
      queryClient.setQueryData(INSTAGRAM_STATUS_KEY, data);
      appToast.success('settings.instagram.disconnected');
    },
    onError: appToast.fromError,
  });
}

export function useSetInstagramAi() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: instagramApi.setAi,
    onSuccess: (data) => {
      queryClient.setQueryData(INSTAGRAM_STATUS_KEY, data);
      appToast.success(
        data.aiEnabled ? 'settings.instagram.aiOn' : 'settings.instagram.aiOff',
      );
    },
    onError: appToast.fromError,
  });
}
