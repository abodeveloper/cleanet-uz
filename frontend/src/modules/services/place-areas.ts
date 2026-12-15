import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, queryKeys } from '@/api';
import { appToast } from '@/lib/app-toast';
import type { WashLinesOverview } from './wash-lines';

/**
 * Sexdagi joy hududlari — bitta bosqich uchun sexdagi joy (o'z nomi, rejimi,
 * joylari). Har yuvish bo'limi bosqichda hudud tanlaydi yoki «so'ralmaydi».
 * Qoida serverda: `backend/src/common/settings/place-areas.ts`.
 */
export type PlaceStage = 'intake' | 'drying' | 'rack';
export type PlaceMode = 'off' | 'optional' | 'required';
export const DEFAULT_AREA_ID = 'default';
export const AREA_NOT_ASKED = 'none';

export type PlaceAreaLayout = {
  mode: 'grid' | 'linear';
  rows: number;
  columns: number;
  express?: string[];
  /** Korxona bergan joy nomlari, tartib bilan; bo'shi — harfi. */
  names?: string[];
  /** Qabulda: o'rin kodi → shu yerga qo'yiladigan buyumlar («Parda»). Taklif, taqiq emas. */
  kinds?: Record<string, string[]>;
};

export type PlaceAreaRow = {
  id: string;
  name: string;
  mode: PlaceMode;
  layout: PlaceAreaLayout;
  isDefault: boolean;
  /** `false` — o'chirib qo'yilgan: xodimga taklif qilinmaydi. «Umumiy» doim `true`. */
  active: boolean;
  /** Shu joyni belgilagan bo'limlar (joy o'chirilgan bo'lsa ham). */
  lineIds: string[];
};

export type PlaceAreasOverview = {
  stages: Record<PlaceStage, PlaceAreaRow[]>;
  lines: {
    id: string;
    name: string;
    /**
     * Qabul — bitta id; quritish/javon — id'lar ro'yxati (taklif tartibida).
     * `default` — «Umumiy», `none` — so'ralmaydi.
     */
    places: { intake: string; drying: string[]; rack: string[] };
    dryingHours: number | null;
  }[];
};

const key = [...queryKeys.services.all, 'place-areas'];

export function usePlaceAreas(enabled = true) {
  return useQuery({
    queryKey: key,
    queryFn: () => api.get<PlaceAreasOverview>('/place-areas').then((r) => r.data),
    enabled,
  });
}

export type PlaceAreaChange =
  | {
      kind: 'save';
      stage: PlaceStage;
      id: string | null;
      name: string;
      mode: PlaceMode;
      layout: PlaceAreaLayout;
      /** Yo'q — o'zgarmaydi. */
      active?: boolean;
    }
  | { kind: 'remove'; stage: PlaceStage; id: string }
  | {
      kind: 'line';
      lineId: string;
      places: Partial<{ intake: string; drying: string[]; rack: string[] }>;
      /** Soat; `null` — korxona bo'yicha; yo'q — tegilmaydi. */
      dryingHours?: number | null;
    };

function send(change: PlaceAreaChange) {
  if (change.kind === 'remove') {
    return api.delete<PlaceAreasOverview>(`/place-areas/${change.stage}/${change.id}`);
  }
  if (change.kind === 'line') {
    return api.put<PlaceAreasOverview>(`/place-areas/lines/${change.lineId}`, {
      places: change.places,
      dryingHours: change.dryingHours,
    });
  }
  const body = {
    name: change.name.trim(),
    mode: change.mode,
    layout: change.layout,
    active: change.active,
  };
  return change.id
    ? api.put<PlaceAreasOverview>(`/place-areas/${change.stage}/${change.id}`, body)
    : api.post<PlaceAreasOverview>(`/place-areas/${change.stage}`, body);
}

/** Har o'zgarish to'liq holatni qaytaradi; joy xaritalari va navbat ham yangilanadi. */
export function useChangePlaceAreas({ silent = false }: { silent?: boolean } = {}) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (change: PlaceAreaChange) => send(change).then((r) => r.data),
    onSuccess: (data) => {
      queryClient.setQueryData(key, data);
      void queryClient.invalidateQueries({ queryKey: queryKeys.orders.all });
      // «Umumiy» joy korxona ustunlariga yoziladi. Faqat eskirgan deb
      // belgilanadi: ochiq Sozlamalar formasi darhol qayta to'lsa, boshqa
      // yorliqdagi saqlanmagan o'zgarishlar yo'qolar edi.
      void queryClient.invalidateQueries({ queryKey: queryKeys.auth.company, refetchType: 'none' });
      if (!silent) appToast.success('toast.placeAreas.saved');
    },
    onError: appToast.fromError,
  });
}

/** Hudud joylari: chiziqli — A…; to'r — A1…; sozlanmagan — erkin matn. */
export function areaSlotCount(layout: PlaceAreaLayout): number {
  return layout.mode === 'grid' ? layout.rows * layout.columns : layout.rows;
}

/**
 * Shu QABUL joyiga tushadigan buyumlar — joyni tanlagan bo'limlarniki.
 * Butun katalog chiqsa «Nozik qabuli»da Gilam ham taklif qilinardi, lekin u
 * boshqa bo'lim orqali boshqa joyga boradi va belgi hech qachon ishlamasdi
 * (egasi, 2026-12-15). Joyida yuviladigan buyum `categories`da yo'q.
 *
 * «Umumiy»ga bo'limsiz buyumlar va joyi o'chirib qo'yilgan bo'limlar ham
 * tushadi (serverdagi `areasForLine`). Yangi yoki hali hech bir bo'lim
 * tanlamagan joyda nima turishi noma'lum — sexdagi hamma buyum.
 */
export function intakeAreaItemNames(
  places: PlaceAreasOverview | undefined,
  lines: WashLinesOverview | undefined,
  area: Pick<PlaceAreaRow, 'isDefault' | 'lineIds'> | null,
): string[] {
  if (!places || !lines) return [];
  const own = new Set<string | null>(area?.lineIds ?? []);
  if (area?.isDefault) {
    own.add(null);
    for (const other of places.stages.intake) {
      if (!other.active) other.lineIds.forEach((id) => own.add(id));
    }
  }
  const items = own.size ? lines.categories.filter((c) => own.has(c.lineId)) : lines.categories;
  return items.map((c) => c.name);
}
