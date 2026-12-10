import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, queryKeys } from '@/api';
import { appToast } from '@/lib/app-toast';

/** Yuvish bo'limi: kategoriya unga biriktiriladi, buyum o'sha navbatga tushadi. */
export type WashLine = { id: string; name: string };

export type WashLinesOverview = {
  lines: WashLine[];
  categories: { key: string; name: string; kind: string; lineId: string | null }[];
  /** Sexdagi qo'shimcha ishlar («Dazmol»). */
  /**
   * `categoryKeys` — ish yozilgan buyum turlari (`categories[].key`);
   * `optionalKeys` — ulardan ish faqat mijoz tanlasa qilinadiganlari.
   */
  works: { key: string; name: string; leg: 'before_wash' | 'after_wash'; categoryKeys: string[]; optionalKeys: string[] }[];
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

/** «Bo'limsiz buyumlar» sahifasining manzili (`/workshop/lines/none`). */
export const LOOSE_LINE = 'none';

type Worker = WashLinesOverview['workers'][number];
type Work = WashLinesOverview['works'][number];

/**
 * Bo'lim kartasidagi bitta qator: ish va uni shu bo'limda kim qiladi.
 * `people` bo'sh: `assigned` bo'lmasa — ish hech kimga biriktirilmagan
 * (yuvuvchi/qadoqlovchiga tushadi), bo'lsa — biriktirilganlar boshqa
 * bo'limda, server bunday bo'limni ularning hammasiga ko'rsatadi.
 */
export type LineTeamRow =
  | { kind: 'job'; job: 'wash' | 'pack'; people: Worker[] }
  | { kind: 'work'; work: Work; people: Worker[]; assigned: Worker[] };

const sees = (w: Worker, lineId: string | null) => lineId === null || !w.lineIds.length || w.lineIds.includes(lineId);

/**
 * Bo'limda kim qaysi ishni qiladi — ish tartibida: yuvishdan oldingi ishlar,
 * yuvish, keyingi ishlar, qadoqlash. Qo'shimcha ish faqat shu bo'limga
 * boradigan buyum turida yozilgan bo'lsa chiqadi («Dazmol» — pardali bo'limda).
 * `lineId: null` — bo'limsiz buyumlar, ularni hamma ko'radi.
 * Qoida serverdagi `visibleWashLines` / `workAccess` bilan bir xil.
 */
export function lineTeam(data: WashLinesOverview, lineId: string | null): LineTeamRow[] {
  const kinds = new Set(data.categories.filter((c) => c.lineId === lineId).map((c) => c.key));
  const job = (j: 'wash' | 'pack'): LineTeamRow => ({
    kind: 'job',
    job: j,
    people: data.workers.filter((w) => (w.both || w.role === (j === 'wash' ? 'washer' : 'packager')) && sees(w, lineId)),
  });
  const works = (leg: Work['leg']): LineTeamRow[] =>
    data.works
      .filter((x) => x.leg === leg && x.categoryKeys.some((k) => kinds.has(k)))
      .map((work) => {
        const assigned = data.workers.filter((w) => w.works.includes(work.key));
        return { kind: 'work', work, assigned, people: assigned.filter((w) => sees(w, lineId)) };
      });
  return [...works('before_wash'), job('wash'), ...works('after_wash'), job('pack')];
}

/**
 * Bitta buyum turining sexdagi yo'li: yuvish, qadoqlash va FAQAT shu turda
 * yozilgan qo'shimcha ishlar («Dazmol» pardada bor, yostiqda yo'q). Ish buyum
 * darajasida — bo'lim darajasida ko'rsatilsa bo'limdagi hamma buyumga
 * tegishlidek o'qilardi (egasi, 2026-12-10).
 */
export function kindPath(data: WashLinesOverview, lineId: string | null, categoryKey: string): LineTeamRow[] {
  return lineTeam(data, lineId).filter((r) => r.kind === 'job' || r.work.categoryKeys.includes(categoryKey));
}

/** Bo'limda kim ishlaydi: shu bo'limni ko'radigan har bir xodim bir marta. */
export function lineWorkers(data: WashLinesOverview, lineId: string | null): Worker[] {
  const ids = new Set(lineTeam(data, lineId).flatMap((r) => r.people.map((w) => w.id)));
  return data.workers.filter((w) => ids.has(w.id));
}

/** Bo'limda shu ishni qiladigan odam bormi — yo'q bo'lsa ogohlantiriladi. */
export function missingWashLineJobs(data: WashLinesOverview, lineId: string): ('wash' | 'pack')[] {
  const here = data.workers.filter((w) => !w.lineIds.length || w.lineIds.includes(lineId));
  return (['wash', 'pack'] as const).filter(
    (job) => !here.some((w) => w.both || w.role === (job === 'wash' ? 'washer' : 'packager')),
  );
}
