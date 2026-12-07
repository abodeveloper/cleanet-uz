import { useQuery } from '@tanstack/react-query';
import { customerAppApi } from '@/modules/customer-app';

export const aiChatKey = ['customer-app', 'ai-chat'] as const;

/** Brauzerdagi Kabinetda AI suhbati yoqilganmi — «Savol berish» qayerga olib boradi. */
export function useAiChat(enabled: boolean) {
  return useQuery({
    queryKey: aiChatKey,
    queryFn: () => customerAppApi.aiChat(),
    enabled,
    staleTime: 60_000,
  });
}
