import { useMutation, useQuery } from '@tanstack/react-query';
import { queryKeys } from '@/api';
import { appToast } from '@/lib/app-toast';
import {
  aiAssistantApi,
  type AskAssistantPayload,
} from './api';

export function useAskAssistant() {
  return useMutation({
    mutationFn: (data: AskAssistantPayload) => aiAssistantApi.ask(data),
  });
}

export function useTestAssistant() {
  return useMutation({
    mutationFn: () => aiAssistantApi.test(),
    onSuccess: () => appToast.success('settings.platform.aiTestOk'),
    onError: appToast.fromError,
  });
}

export function useAiAssistantLogStats(enabled: boolean) {
  return useQuery({
    queryKey: queryKeys.aiAssistant.stats,
    queryFn: () => aiAssistantApi.logStats(),
    enabled,
  });
}

export function useAiUsage(month: string) {
  return useQuery({
    queryKey: [...queryKeys.aiAssistant.usage, month],
    queryFn: () => aiAssistantApi.usage(month),
  });
}
