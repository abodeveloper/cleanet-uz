import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { appToast } from '@/lib/app-toast';
import {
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
