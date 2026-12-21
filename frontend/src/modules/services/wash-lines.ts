import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, queryKeys } from '@/api';
import { appToast } from '@/lib/app-toast';

/**
 * Bo'limda «bir xodim bir nechta vazifani bajara oladimi».
 * `separate` — yuvish va qadoqlash turli odamlar; `anyone` — bir kishi hammasini.
 */
export type MultiJobPolicy = 'separate' | 'anyone';

/** Yuvish bo'limi: kategoriya unga biriktiriladi, buyum o'sha navbatga tushadi. */
export type WashLine = {
  id: string;
  name: string;
  /** Bo'lim bo'yicha siyosat; `null`/yo'q — korxona defaulti. */
  multiJobPolicy?: MultiJobPolicy | null;
};

export type WashLinesOverview = {
  lines: WashLine[];
  /** Korxona defaulti — bo'limda siyosat belgilanmagan bo'lsa shu qo'llaniladi. */
  defaultWorkPolicy?: MultiJobPolicy;
  categories: { key: string; name: string; kind: string; lineId: string | null; /** Odatda qancha quriydi; `null` — quritilmaydi. */ dryingMinutes?: number | null }[];
  /** Sexdagi qo'shimcha ishlar («Dazmol»). */
  /**
   * `categoryKeys` — ish yozilgan buyum turlari (`categories[].key`);
   * `optionalKeys` — ulardan ish «har doim» emaslari; `usualKeys` — shulardan
   * odatda qilinadiganlari (buyurtmada belgilangan turadi).
   */
  works: { key: string; name: string; leg: 'before_wash' | 'after_wash'; categoryKeys: string[]; optionalKeys: string[]; usualKeys?: string[] }[];
  workers: {
    id: string;
    fullName: string;
    avatarUrl?: string | null;
    role: 'washer' | 'packager';
    /** Qaysi bo'limlarda yuvadi/qadoqlaydi; bo'sh — ruxsat yo'q. Bo'lim ochilmagan korxonada — `ALL_LINES`. */
    wash: string[];
    pack: string[];
    /** Qo'shimcha ishlari — buyum turi bilan (`workGrant`). */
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
  | {
      kind: 'save';
      id: string | null;
      name: string;
      categoryKeys: string[];
      /** Bo'lim siyosati; berilmasa — backend oldingisini saqlaydi. */
      multiJobPolicy?: MultiJobPolicy | null;
    }
  | { kind: 'remove'; id: string }
  | { kind: 'worker'; id: string; wash: string[]; pack: string[]; works: string[] };

function send(change: Change) {
  if (change.kind === 'remove') return api.delete<WashLinesOverview>(`/wash-lines/${change.id}`);
  if (change.kind === 'worker') {
    const { id, wash, pack, works } = change;
    return api.put<WashLinesOverview>(`/wash-lines/workers/${id}`, { wash, pack, works });
  }
  const body: {
    name: string;
    categoryKeys: string[];
    multiJobPolicy?: MultiJobPolicy | null;
  } = { name: change.name.trim(), categoryKeys: change.categoryKeys };
  if (change.multiJobPolicy !== undefined) body.multiJobPolicy = change.multiJobPolicy;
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

/**
 * Korxona siyosati — faqat bo'lim ochilmagan korxonada («Bitta navbat»
 * sahifasi): u yerda yozadigan bo'lim yo'q, server esa shu qiymatni
 * qo'llaydi (`ALL_LINES`).
 */
export function useSetDefaultPolicy() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (policy: MultiJobPolicy) =>
      api.put<WashLinesOverview>('/wash-lines/default-policy', { policy }).then((r) => r.data),
    onSuccess: (data) => {
      queryClient.setQueryData(key, data);
      appToast.success('toast.washLines.saved');
    },
    onError: appToast.fromError,
  });
}

/** «Bo'limsiz buyumlar» sahifasining manzili (`/workshop/lines/none`). */
export const LOOSE_LINE = 'none';

/** Bo'lim ochilmagan korxonada yagona «bo'lim» kaliti (server: `ALL_LINES`). */
export const ALL_LINES = 'all';

/** Ruxsat kaliti: ish buyum turiga bog'langan (server: `workGrant`). */
export const workGrant = (categoryKey: string, workKey: string) => `${categoryKey}|${workKey}`;

type Worker = WashLinesOverview['workers'][number];
type Work = WashLinesOverview['works'][number];

/**
 * Bo'lim kartasidagi bitta qator: ish va uni shu bo'limda kim qiladi.
 * Qo'shimcha ishda `people` bo'sh — hech kimga ruxsat berilmagan, ish
 * yonidagi bosqichdagilarga tushadi.
 */
export type LineTeamRow =
  | { kind: 'job'; job: 'wash' | 'pack'; people: Worker[] }
  | { kind: 'work'; work: Work; people: Worker[] };

/** `lineId: null` — bo'limsiz buyum: shu ishi bor hamma ko'radi. */
const can = (w: Worker, job: 'wash' | 'pack', lineId: string | null) =>
  lineId === null ? w[job].length > 0 : w[job].includes(lineId);

/**
 * Bo'limda kim qaysi ishni qiladi — ish tartibida: yuvishdan oldingi ishlar,
 * yuvish, keyingi ishlar, qadoqlash. Qo'shimcha ish faqat shu bo'limga
 * boradigan buyum turida yozilgan bo'lsa chiqadi («Dazmol» — pardali bo'limda).
 * Qoida serverdagi `visibleWashLines` / `workDoers` bilan bir xil.
 */
export function lineTeam(data: WashLinesOverview, lineId: string | null): LineTeamRow[] {
  const kinds = data.categories.filter((c) => c.lineId === lineId).map((c) => c.key);
  return teamFor(data, lineId, kinds);
}

function teamFor(data: WashLinesOverview, lineId: string | null, kinds: string[]): LineTeamRow[] {
  const job = (j: 'wash' | 'pack'): LineTeamRow => ({ kind: 'job', job: j, people: data.workers.filter((w) => can(w, j, lineId)) });
  const works = (leg: Work['leg']): LineTeamRow[] =>
    data.works
      .filter((x) => x.leg === leg && x.categoryKeys.some((k) => kinds.includes(k)))
      .map((work) => ({
        kind: 'work',
        work,
        people: data.workers.filter((w) =>
          work.categoryKeys.some((k) => kinds.includes(k) && w.works.includes(workGrant(k, work.key))),
        ),
      }));
  return [...works('before_wash'), job('wash'), ...works('after_wash'), job('pack')];
}

/**
 * Bitta buyum turining sexdagi yo'li: yuvish, qadoqlash va FAQAT shu turda
 * yozilgan qo'shimcha ishlar («Dazmol» pardada bor, yostiqda yo'q). Ish buyum
 * darajasida — bo'lim darajasida ko'rsatilsa bo'limdagi hamma buyumga
 * tegishlidek o'qilardi (egasi, 2026-12-10).
 */
export function kindPath(data: WashLinesOverview, lineId: string | null, categoryKey: string): LineTeamRow[] {
  return teamFor(data, lineId, [categoryKey]);
}

/** Bo'limda kim ishlaydi: shu bo'limni ko'radigan har bir xodim bir marta. */
export function lineWorkers(data: WashLinesOverview, lineId: string | null): Worker[] {
  const ids = new Set(lineTeam(data, lineId).flatMap((r) => r.people.map((w) => w.id)));
  return data.workers.filter((w) => ids.has(w.id));
}

/** Bo'limda shu ishni qiladigan odam bormi — yo'q bo'lsa ogohlantiriladi. */
export function missingWashLineJobs(data: WashLinesOverview, lineId: string): ('wash' | 'pack')[] {
  return (['wash', 'pack'] as const).filter((job) => !data.workers.some((w) => can(w, job, lineId)));
}

/** Bo'limda yuvish va qadoqlash bitta odamga berilmaydi (o'z siyosati yoki korxonaniki). */
export function isSeparateLine(data: WashLinesOverview, lineId: string): boolean {
  const own = data.lines.find((l) => l.id === lineId)?.multiJobPolicy;
  return (own ?? data.defaultWorkPolicy ?? 'anyone') === 'separate';
}

/**
 * «Ajratilgan» bo'limda ham yuvadigan, ham qadoqlaydigan xodimlar. Server
 * ruxsatni SAQLASHDA rad etadi, lekin siyosat keyin yoqilgan bo'lsa eski ruxsat
 * jim qolardi (egasi, 2026-12-20). O'zi olib tashlamaydi: ish ortiqcha haq ham.
 */
export function policyConflicts(data: WashLinesOverview, lineId: string): Worker[] {
  if (!isSeparateLine(data, lineId)) return [];
  return data.workers.filter((w) => can(w, 'wash', lineId) && can(w, 'pack', lineId));
}

/** Ruxsat jadvalidagi ustun: bo'lim, undagi buyum turlari va qo'shimcha ishlar. */
export type JobColumn = {
  /** `wash`/`pack` ro'yxatiga yoziladigan kalit; `null` — bo'limsiz buyumlarning qo'shimcha ishlari. */
  lineId: string | null;
  name: string | null;
  kinds: string[];
  works: { grant: string; name: string; kind: string }[];
};

export function jobColumns(data: WashLinesOverview): JobColumn[] {
  const column = (lineId: string | null, name: string | null, categories: WashLinesOverview['categories']): JobColumn => ({
    lineId,
    name,
    kinds: categories.map((c) => c.name),
    works: data.works.flatMap((w) =>
      categories
        .filter((c) => w.categoryKeys.includes(c.key))
        .map((c) => ({ grant: workGrant(c.key, w.key), name: w.name, kind: c.name })),
    ),
  });
  if (!data.lines.length) return [column(ALL_LINES, null, data.categories)];
  const loose = column(null, null, data.categories.filter((c) => !c.lineId));
  return [
    ...data.lines.map((l) => column(l.id, l.name, data.categories.filter((c) => c.lineId === l.id))),
    // Bo'limsiz buyumni yuvish/qadoqlash hammaga ochiq — bu yerda faqat qo'shimcha ishi so'raladi.
    ...(loose.works.length ? [loose] : []),
  ];
}
