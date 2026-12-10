import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, queryKeys } from '@/api';
import { appToast } from '@/lib/app-toast';

/** Yuvish bo'limi: kategoriya unga biriktiriladi, buyum o'sha navbatga tushadi. */
export type WashLine = { id: string; name: string };

export type WashLinesOverview = {
  lines: WashLine[];
  categories: { key: string; name: string; kind: string; lineId: string | null }[];
  /** Sexdagi qo'shimcha ishlar («Dazmol»). */
  /** `categoryKeys` — ish yozilgan buyum turlari (`categories[].key`). */
  works: { key: string; name: string; leg: 'before_wash' | 'after_wash'; categoryKeys: string[] }[];
  workers: {
    id: string;
    fullName: string;
    role: 'washer' | 'packager';
    /** Bo'sh — hamma bo'limda. */
    lineIds: string[];
    /** Yuvadi ham, qadoqlaydi ham. */
    both: boolean;
    works: string[];
  }[];
};

const key = [...queryKeys.services.all, 'wash-lines'];

export function useWashLines(enabled = true) {
  return useQuery({
    queryKey: key,
    queryFn: () => api.get<WashLinesOverview>('/wash-lines').then((r) => r.data),
    enabled,
  });
}

type Change =
  | { kind: 'save'; id: string | null; name: string; categoryKeys: string[] }
  | { kind: 'remove'; id: string }
  | { kind: 'worker'; id: string; lineIds: string[]; both: boolean; works: string[] };

function send(change: Change) {
  if (change.kind === 'remove') return api.delete<WashLinesOverview>(`/wash-lines/${change.id}`);
  if (change.kind === 'worker') {
    const { id, lineIds, both, works } = change;
    return api.put<WashLinesOverview>(`/wash-lines/workers/${id}`, { lineIds, both, works });
  }
  const body = { name: change.name.trim(), categoryKeys: change.categoryKeys };
  return change.id
    ? api.put<WashLinesOverview>(`/wash-lines/${change.id}`, body)
    : api.post<WashLinesOverview>('/wash-lines', body);
}

/** Har o'zgarish to'liq holatni qaytaradi — ekran undan yangilanadi. */
export function useChangeWashLines() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (change: Change) => send(change).then((r) => r.data),
    onSuccess: (data) => {
      queryClient.setQueryData(key, data);
      for (const queryKey of [queryKeys.services.all, queryKeys.orders.all, ['payroll'], ['readiness']]) {
        void queryClient.invalidateQueries({ queryKey, predicate: (q) => q.queryKey !== key });
      }
      appToast.success('toast.washLines.saved');
    },
    onError: appToast.fromError,
  });
}

/** Bo'limda shu ishni qiladigan odam bormi — yo'q bo'lsa ogohlantiriladi. */
export function missingWashLineJobs(data: WashLinesOverview, lineId: string): ('wash' | 'pack')[] {
  const here = data.workers.filter((w) => !w.lineIds.length || w.lineIds.includes(lineId));
  return (['wash', 'pack'] as const).filter(
    (job) => !here.some((w) => w.both || w.role === (job === 'wash' ? 'washer' : 'packager')),
  );
}
