import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { queryKeys } from '@/api/query-keys';
import { rulesApi } from '../api/rules.api';
import type {
  RuleSectionInput,
  RulesEditorResponse,
} from '../types/rules.types';

export function useRules(enabled = true) {
  return useQuery({
    queryKey: queryKeys.rules.all,
    queryFn: rulesApi.list,
    enabled,
    // Qoidalar matni kamdan-kam o'zgaradi — har sahifa ochilganda
    // qayta so'ramaymiz.
    staleTime: 10 * 60 * 1000,
  });
}

export function useRulesEditor(enabled: boolean) {
  return useQuery({
    queryKey: queryKeys.rules.manage,
    queryFn: rulesApi.manage,
    enabled,
  });
}

/**
 * Tahrir mutatsiyalari BITTA joyda: har biri to'liq yangi ro'yxatni
 * qaytaradi, shuning uchun keshni qayta so'rovsiz yangilaymiz.
 */
function useRulesMutation<TVars>(
  fn: (vars: TVars) => Promise<RulesEditorResponse>,
) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: (data) => {
      queryClient.setQueryData(queryKeys.rules.manage, data);
      // O'qish ro'yxatida `mine` bor — uni server hisoblaydi, shuning
      // uchun bu yerda qayta so'raymiz.
      queryClient.invalidateQueries({ queryKey: queryKeys.rules.all });
    },
  });
}

export function useUpdateRuleSection() {
  return useRulesMutation<{ key: string; data: RuleSectionInput }>((v) =>
    rulesApi.update(v.key, v.data),
  );
}

export function useCreateRuleSection() {
  return useRulesMutation<Parameters<typeof rulesApi.create>[0]>((v) =>
    rulesApi.create(v),
  );
}

export function useRemoveRuleSection() {
  return useRulesMutation<string>((key) => rulesApi.remove(key));
}

export function useResetRuleSection() {
  return useRulesMutation<string>((key) => rulesApi.reset(key));
}

export function useResetAllRules() {
  return useRulesMutation<void>(() => rulesApi.resetAll());
}

export function useReorderRules() {
  return useRulesMutation<{ key: string; sortOrder: number }[]>((items) =>
    rulesApi.reorder(items),
  );
}

export function useAnnounceRules() {
  return useMutation({
    mutationFn: (note?: string) => rulesApi.announce(note),
  });
}
