import { useQuery } from '@tanstack/react-query';
import { api, queryKeys } from '@/api';

export type ServiceDescriptionsSummary = {
  total: number;
  described: number;
  /** Tavsifsiz faol xizmatlar nomi. */
  missing: string[];
};

/**
 * Faol xizmatlarning qanchasida mijozga tavsif bor — mijoz botidagi AI
 * xizmat haqida faqat shu matndan gapiradi («AI sotuvchi → bilim»).
 */
export function useServiceDescriptions(enabled = true) {
  return useQuery({
    queryKey: queryKeys.services.list(0, { purpose: 'descriptions' }),
    enabled,
    queryFn: async (): Promise<ServiceDescriptionsSummary> => {
      const res = await api.get<{
        data: Array<{ name: string; description?: string | null }>;
      }>('/services', { params: { isActive: 'true', limit: 100 } });
      const rows = res.data.data;
      const missing = rows
        .filter((s) => !s.description?.trim())
        .map((s) => s.name);
      return {
        total: rows.length,
        described: rows.length - missing.length,
        missing,
      };
    },
  });
}
