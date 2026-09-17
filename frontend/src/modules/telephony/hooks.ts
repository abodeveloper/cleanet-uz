import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { queryKeys } from '@/api';
import { appToast } from '@/lib/app-toast';
import {
  telephonyApi,
  type ImportCallsPayload,
  type UpdateTelephonySettingsPayload,
} from './api';

export function useTelephonySettings(enabled: boolean) {
  return useQuery({
    queryKey: queryKeys.telephony.settings,
    queryFn: telephonyApi.getSettings,
    enabled,
  });
}

export function useUpdateTelephonySettings() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: UpdateTelephonySettingsPayload) =>
      telephonyApi.updateSettings(data),
    onSuccess: (data) => {
      queryClient.setQueryData(queryKeys.telephony.settings, data);
      // Ichki raqam maydoni branding.telephonyEnabled ga qaraydi.
      void queryClient.invalidateQueries({ queryKey: ['company-branding'] });
      appToast.success('settings.telephony.saved');
    },
    onError: appToast.fromError,
  });
}

/**
 * Provayder tarixidan qo'ng'iroqlarni tortib oladi.
 *
 * Har soatda server o'zi ham moslashtiradi — bu tugma uzoqroq tarix uchun
 * yoki natijani darhol ko'rish kerak bo'lganda.
 */
export function useImportCalls() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: ImportCallsPayload = {}) =>
      telephonyApi.importCalls(data),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.telephony.callsAll });
    },
    onError: appToast.fromError,
  });
}
