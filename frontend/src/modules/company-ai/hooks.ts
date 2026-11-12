import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { appToast } from '@/lib/app-toast';
import {
  companyAiApi,
  type UpdateCompanyAiSettingsPayload,
} from './api';

const SETTINGS_KEY = ['company-ai', 'settings'] as const;

export function useCompanyAiSettings() {
  return useQuery({
    queryKey: SETTINGS_KEY,
    queryFn: companyAiApi.getSettings,
  });
}

export function useUpdateCompanyAiSettings() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: UpdateCompanyAiSettingsPayload) =>
      companyAiApi.updateSettings(data),
    onSuccess: (data) => {
      queryClient.setQueryData(SETTINGS_KEY, data);
      appToast.success('settings.companyAi.saved');
    },
  });
}

const LIMITS_KEY = ['company-ai', 'limits'] as const;
const USAGE_KEY = ['company-ai', 'usage'] as const;

export function useCompanyAiRoleLimits() {
  return useQuery({ queryKey: LIMITS_KEY, queryFn: companyAiApi.getRoleLimits });
}

export function useUpdateCompanyAiRoleLimits() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (limits: Record<string, number>) =>
      companyAiApi.updateRoleLimits(limits),
    onSuccess: (data) => {
      queryClient.setQueryData(LIMITS_KEY, data);
      void queryClient.invalidateQueries({ queryKey: USAGE_KEY });
      appToast.success('settings.companyAi.saved');
    },
  });
}

export function useCompanyAiUsage() {
  return useQuery({ queryKey: USAGE_KEY, queryFn: companyAiApi.getUsage });
}
