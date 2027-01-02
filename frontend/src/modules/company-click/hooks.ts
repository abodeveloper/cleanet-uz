import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { appToast } from '@/lib/app-toast';
import {
  clickBotShareApi,
  companyClickApi,
  orderClickApi,
  type UpdateCompanyClickSettingsPayload,
} from './api';

const SETTINGS_KEY = ['company-click', 'settings'] as const;

export function useCompanyClickSettings() {
  return useQuery({
    queryKey: SETTINGS_KEY,
    queryFn: companyClickApi.getSettings,
  });
}

export function useUpdateCompanyClickSettings() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: UpdateCompanyClickSettingsPayload) =>
      companyClickApi.updateSettings(data),
    onSuccess: (data) => {
      queryClient.setQueryData(SETTINGS_KEY, data);
      appToast.success('settings.companyClick.saved');
    },
    onError: appToast.fromError,
  });
}

export function useOrderClickCheckout() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      orderId,
      amount,
      asAdvance,
    }: {
      orderId: string;
      amount?: number;
      asAdvance?: boolean;
    }) => orderClickApi.checkout(orderId, amount, asAdvance),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['orders', 'my-tasks'] });
      queryClient.invalidateQueries({ queryKey: ['orders', 'intake'] });
      queryClient.invalidateQueries({ queryKey: ['orders', 'intake-count'] });
      queryClient.invalidateQueries({ queryKey: ['orders'] });
    },
  });
}

/**
 * «Mijozga botda yuborish» tugmasi faqat yuborib BO'LADIGAN holatda
 * ko'rsatiladi (korxona boti bor, mijoz unga ulangan, havola amalda).
 */
export function useClickBotShare(paymentId: string | null | undefined) {
  return useQuery({
    queryKey: ['payments', paymentId, 'click-bot-share'],
    queryFn: () => clickBotShareApi.status(paymentId!),
    enabled: Boolean(paymentId),
    staleTime: 30_000,
  });
}

export function useSendClickToBot() {
  return useMutation({
    mutationFn: (paymentId: string) => clickBotShareApi.send(paymentId),
    onSuccess: () => appToast.success('payment.clickOnline.botSent'),
    // Server sababini aytadi (mijoz botni to'xtatgan, havola eskirgan…).
    onError: (err) => appToast.fromError(err),
  });
}
