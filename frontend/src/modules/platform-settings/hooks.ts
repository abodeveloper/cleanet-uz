import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { queryKeys } from '@/api';
import { appToast } from '@/lib/app-toast';
import { translate } from '@/i18n/translate';
import {
  platformSettingsApi,
  type UpdatePlatformSettingsPayload,
} from './api';

export function usePlatformSettings(enabled: boolean) {
  return useQuery({
    queryKey: queryKeys.platform.settings,
    queryFn: platformSettingsApi.get,
    enabled,
  });
}

/** Ochiq turganda har 5 soniyada — Meta panelidagi «Test» darrov ko'rinsin. */
export function useMetaWebhookJournal() {
  return useQuery({
    queryKey: ['platform', 'meta-webhook-journal'],
    queryFn: platformSettingsApi.metaWebhookJournal,
    refetchInterval: 5000,
  });
}

export function usePlatformAbout() {
  return useQuery({
    queryKey: queryKeys.platform.about,
    queryFn: platformSettingsApi.getAbout,
    staleTime: 60_000,
  });
}

export function usePlatformTelegramStatus(enabled: boolean) {
  return useQuery({
    queryKey: queryKeys.platform.telegramStatus,
    queryFn: platformSettingsApi.telegramStatus,
    enabled,
    refetchInterval: enabled ? 30_000 : false,
  });
}

export function useUpdatePlatformSettings() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: UpdatePlatformSettingsPayload) =>
      platformSettingsApi.update(data),
    onSuccess: (data) => {
      queryClient.setQueryData(queryKeys.platform.settings, data);
      void queryClient.invalidateQueries({
        queryKey: queryKeys.platform.telegramStatus,
      });
      void queryClient.invalidateQueries({
        queryKey: queryKeys.platform.about,
      });
      appToast.success('settings.platform.saved');
    },
    onError: appToast.fromError,
  });
}

export function useSyncTelegramCommands() {
  return useMutation({
    mutationFn: () => platformSettingsApi.syncCommands(),
    onSuccess: () => appToast.success('settings.platform.commandsSynced'),
    onError: appToast.fromError,
  });
}

export function useSyncTelegramWebhook() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => platformSettingsApi.syncWebhook(),
    onSuccess: () => {
      appToast.success('settings.platform.webhookSynced');
      void queryClient.invalidateQueries({
        queryKey: queryKeys.platform.telegramStatus,
      });
    },
    onError: appToast.fromError,
  });
}

export function useSendTelegramTest() {
  return useMutation({
    mutationFn: () => platformSettingsApi.sendTest(),
    onSuccess: () => appToast.success('settings.platform.testSent'),
    onError: appToast.fromError,
  });
}

export function useSmsTemplates() {
  return useQuery({
    queryKey: ['platform-settings', 'sms-templates'],
    queryFn: () => platformSettingsApi.smsTemplates(),
    staleTime: Infinity,
  });
}

/** Namunalarning Eskiz moderatsiya holati — faqat Eskiz ulangan bo'lsa. */
export function useEskizTemplateStatus(enabled: boolean) {
  return useQuery({
    queryKey: ['platform-settings', 'sms-templates', 'eskiz'],
    queryFn: () => platformSettingsApi.eskizTemplateStatus(),
    enabled,
    staleTime: 30_000,
  });
}

export function useTestSmsTemplate() {
  return useMutation({
    mutationFn: (v: { phone: string; text: string; vars?: string[]; company?: string }) =>
      platformSettingsApi.testSmsTemplate(v.phone, v.text, v.vars, v.company),
  });
}

/** Korxonalarning kod SMS matnlari va Eskiz holati — faqat Eskiz ulangan bo'lsa. */
export function useCompanyCodeTemplates(enabled: boolean) {
  return useQuery({
    queryKey: ['platform-settings', 'sms-templates', 'companies'],
    queryFn: () => platformSettingsApi.companyCodeTemplates(),
    enabled,
    staleTime: 30_000,
  });
}

/** Yuborilgach Eskiz holati qayta so'raladi — «Moderatsiyada» darhol ko'rinsin. */
function useRefetchSmsTemplates() {
  const qc = useQueryClient();
  return () => qc.invalidateQueries({ queryKey: ['platform-settings', 'sms-templates'] });
}

export function useSubmitCodeTemplate() {
  const refetch = useRefetchSmsTemplates();
  return useMutation({
    mutationFn: (text: string) => platformSettingsApi.submitCodeTemplate(text),
    onSuccess: () => {
      appToast.success('settings.platform.smsPage.eskiz.submitted');
      void refetch();
    },
    onError: appToast.fromError,
  });
}

export function useSubmitMissingCodeTemplates() {
  const refetch = useRefetchSmsTemplates();
  return useMutation({
    mutationFn: () => platformSettingsApi.submitMissingCodeTemplates(),
    onSuccess: (res) => {
      if (res.failed.length === 0) {
        appToast.success('settings.platform.smsPage.companyCodes.submittedAll', {
          count: res.submitted,
        });
      } else {
        appToast.error(
          translate('settings.platform.smsPage.companyCodes.submitFailed', {
            submitted: res.submitted,
            failed: res.failed.length,
            error: res.failed[0].error,
          }),
        );
      }
      void refetch();
    },
    onError: appToast.fromError,
  });
}

export function useSendSmsTest() {
  return useMutation({
    mutationFn: (phone: string) => platformSettingsApi.sendSmsTest(phone),
    onSuccess: () => appToast.success('settings.platform.smsTestSent'),
    onError: appToast.fromError,
  });
}
