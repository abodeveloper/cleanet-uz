import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, queryKeys } from '@/api';
import { appToast } from '@/lib/app-toast';
import type { ItemPathStep, ItemStart, NextJob, PlaceAreaRef, StartGroup } from '@/modules/orders/types/order.types';

type WorkCard = {
  itemId: string;
  shortId: string;
  orderId: string;
  orderNumber: number;
  orderType: string;
  isUrgent: boolean;
  promisedAt?: string | null;
  customerName: string | null;
  orderNotes: string | null;
  serviceName: string;
  itemName?: string;
  itemKind?: string | null;
  washLineId?: string | null;
  unitType: 'sq_meter' | 'piece' | 'kg';
  quantity: number;
  area: string | null;
  location: string | null;
  /** Joy qaysi: quritish yoki (u yozilmagan bo'lsa) sexdagi qabul joyi. */
  locationKind?: 'drying' | 'intake';
  workId: string | null;
  workKey: string;
  workName: string;
  workerId: string | null;
  workerName: string | null;
};
/** Sexdagi qo'shimcha ish: kutyapti (`startedAt` yo'q) yoki bajarilyapti. */
export type ItemWork = WorkCard & {
  workId: string;
  startedAt: string | null;
  /** Odatdagidan uzoq turibdi — server qoidasi. */
  isStuck: boolean;
  usualMinutes?: number | null;
  /** Shu ish haqi, xizmat birligiga — faqat xodimning o'ziga keladi. */
  unitPay?: number;
  leg: 'before_wash' | 'after_wash';
  path?: ItemPathStep[];
  start?: ItemStart;
  /** `null` — yuvishdan oldingi oxirgi ish: yuvish o'z oynasi bilan boshlanadi. */
  nextJob?: NextJob | null;
  /** Kim yuvgan, yetakchi birinchi. */
  washerNames?: string[];
  /** Qachondan beri kutyapti: qurigan yoki oldingi ish tugagan payt. */
  since: string | null;
  /** Hali quriyapti — «Qurimoqda» yorlig'ida; erta boshlasa ham bo'ladi. */
  drying: boolean;
  washedAt: string | null;
  /** `null` — quritish vaqti belgilanmagan. */
  dryReadyAt: string | null;
  /** Quritish joyi alohida — kartadan yozish yoki ko'chirish uchun. */
  dryingLocation?: string | null;
  dryingAreaId?: string;
  dryingAreas?: PlaceAreaRef[];
  /** Buyum turining odatdagi quritish vaqti (daqiqa). */
  dryingMinutes?: number | null;
};
export type DoneItemWork = WorkCard & { completedAt: string };

// `orders` ostida: jonli oqim (SSE) buyurtma ro'yxatlarini yangilaganda bu ham yangilanadi.
const key = [...queryKeys.orders.all, 'item-works'];

export function useItemWorks() {
  return useQuery({
    queryKey: key,
    queryFn: () => api.get<{ items: ItemWork[]; done: DoneItemWork[] }>('/item-works').then((r) => r.data),
  });
}

/** Bo'lim sahifasidagi bosqich: `wash`, `pack` yoki `work:<ish kaliti>`. */
export type WorkshopLineStep = {
  key: string;
  kind: 'wash' | 'pack' | 'work';
  name: string | null;
  /** Qo'shimcha ish qaysi buyum turlarida («Parda»). */
  kinds: string[];
  waiting: number;
  active: number;
  /** Yuvishdan oldingi ishda quritish bo'lmaydi; `null` — yuvish va qadoqlash. */
  leg: 'before_wash' | 'after_wash' | null;
  /** Quriyotganlar navbat soniga kirmaydi; har biri keyingi ishi bosqichida. */
  drying: number;
};
/** Xodim ishlaydigan bo'lim. `none` — bo'limsiz buyumlar, `all` — korxonada bo'lim yo'q. */
export type WorkshopLineView = {
  id: string;
  name: string | null;
  count: number;
  /** Xodimning o'zi ishlayotgan buyumlari («Qo'limda»); ofisda 0. */
  hand: number;
  steps: WorkshopLineStep[];
};

/** «Qo'limda» sahifasi bosqich emas — manzildagi kaliti. */
export const HAND_STEP = 'hand';
/** «Bo'lim haqida» — xodimga: nima yuviladi, qanday tartibda, qayerda, kim. */
export const ABOUT_STEP = 'about';

/** Bo'limlar (xodimga o'ziniki, ofisga hammasi): yon menyu va bo'lim sahifasi bitta javobdan. */
export function useMyWorkshopLines(enabled = true) {
  return useQuery({
    // Navbat sonlari ostida: ish o'zgarganda menyudagi son ham yangilanadi.
    queryKey: [...queryKeys.orders.tasksSummary, 'lines'],
    queryFn: () => api.get<WorkshopLineView[]>('/item-works/lines').then((r) => r.data),
    enabled,
    // Jonli oqim uzilsa ham sonlar eskirib qolmasin.
    refetchInterval: 120_000,
  });
}

type TodayItem = {
  itemId: string;
  shortId: string;
  kindName: string;
  itemKind: string | null;
  job: 'wash' | 'pack' | 'work';
  workName: string | null;
  lineId: string;
  stepKey: string;
};
/** «Hozir nima qilaman?» — xodimning bosh sahifasi (server `WorkshopTodayService`). */
export type WorkshopToday = {
  due: number;
  first: (TodayItem & { customerName: string | null; area: number | null; start: ItemStart }) | null;
  groups: {
    group: StartGroup;
    count: number;
    /** Guruh qaysi navbatlarda turibdi, eng zaruri birinchi. */
    places: (Pick<TodayItem, 'job' | 'workName' | 'lineId' | 'stepKey'> & { count: number })[];
  }[];
  hand: { count: number; first: (TodayItem & { since: string | null }) | null };
};

export function useWorkshopToday() {
  return useQuery({
    queryKey: [...queryKeys.orders.tasksSummary, 'today'],
    queryFn: () => api.get<WorkshopToday>('/item-works/today').then((r) => r.data),
    refetchInterval: 120_000,
  });
}

/** Bo'limning asosiy sahifasi yoki bosqichi (`wash`, `pack`, `work:<kalit>` — kalitda bo'sh joy bo'lishi mumkin). */
export const workshopLinePath = (lineId: string, step?: string) =>
  `/workshop/line/${lineId}${step ? `/${encodeURIComponent(step)}` : ''}`;

export type ItemWorkStep = 'start' | 'complete' | 'undo';

export function useChangeItemWork() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ itemId, workId, step }: { itemId: string; workId: string; step: ItemWorkStep }) =>
      api.post(`/item-works/${itemId}/${workId}/${step}`),
    onSuccess: (_, { step }) => appToast.success(`toast.itemWorks.${step}`),
    onError: appToast.fromError,
    // Rad etilsa ham: odatda buyumni boshqa odam olgan — ro'yxat eskirgan.
    onSettled: () => queryClient.invalidateQueries({ queryKey: queryKeys.orders.all }),
  });
}

export type WorkPerson = { id: string; fullName: string; allowed: boolean; active: number };

/** Tayinlash oynasi: ruxsati borlar va kimning qo'lida nechta buyum bor. */
export function useWorkPeople(itemId: string, workId: string) {
  return useQuery({
    queryKey: [...key, 'people', itemId, workId],
    queryFn: () => api.get<WorkPerson[]>(`/item-works/${itemId}/${workId}/people`).then((r) => r.data),
  });
}

export function useAssignItemWork() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ itemId, workId, workerId }: { itemId: string; workId: string; workerId: string }) =>
      api.post(`/item-works/${itemId}/${workId}/assign`, { workerId }),
    onSuccess: () => appToast.success('toast.itemWorks.assign'),
    onError: appToast.fromError,
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.orders.all });
      // «Tsex umumiy» ham shu oynani ochadi.
      void queryClient.invalidateQueries({ queryKey: ['operations'] });
    },
  });
}
