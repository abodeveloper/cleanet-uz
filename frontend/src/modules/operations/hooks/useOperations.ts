import { useQuery } from '@tanstack/react-query';
import { operationsApi } from '../api/operations.api';

const KEY = 'operations';
/**
 * Zaxira interval. Doskalar real vaqtda SSE signali bilan yangilanadi
 * (`useRealtimeStream` → topic: workshop/logistics), bu esa oqim uzilib
 * qolgan holat uchun xavfsizlik to'ri.
 */
const REFETCH_MS = 120_000;

export function useLogisticsOps(enabled = true) {
  return useQuery({
    queryKey: [KEY, 'logistics'],
    queryFn: () => operationsApi.logistics(),
    enabled,
    refetchInterval: REFETCH_MS,
  });
}

/** `washLine` — bo‘lim id'si yoki `none`; filtr serverda (plitkalar ham). */
export function useWorkshopOps(enabled = true, washLine: string | null = null) {
  return useQuery({
    queryKey: [KEY, 'workshop', washLine ?? 'all'],
    queryFn: () => operationsApi.workshop(washLine),
    placeholderData: (prev) => prev,
    enabled,
    refetchInterval: REFETCH_MS,
  });
}

/** «Sex → Umumiy». Menyu belgisi ham shundan: sahifadagi son bilan bir xil bo‘lsin. */
export function useWorkshopOverview(enabled = true) {
  return useQuery({
    queryKey: [KEY, 'workshop', 'overview'],
    queryFn: () => operationsApi.workshopOverview(),
    placeholderData: (prev) => prev,
    enabled,
    refetchInterval: REFETCH_MS,
  });
}

/** «Umumiy → Tahlil». Tugagan hafta o'zgarmaydi — takror so'ralmaydi. */
export function useWorkshopWeek(week: string | null) {
  return useQuery({
    queryKey: [KEY, 'workshop-week', week],
    queryFn: () => operationsApi.workshopWeek(week),
    placeholderData: (prev) => prev,
    staleTime: 5 * 60_000,
  });
}

/** Xodimning bosh sahifasi; kaliti doskaniki ostida — jonli signal bilan yangilanadi. */
export function useMyWorkshop() {
  return useQuery({
    queryKey: [KEY, 'workshop', 'mine'],
    queryFn: () => operationsApi.myWorkshop(),
    refetchInterval: REFETCH_MS,
  });
}

/** Xodimning «Bo'lim haqida» sahifasi: sozlama kam o'zgaradi. */
export function useWorkshopAbout(lineId: string) {
  return useQuery({
    queryKey: [KEY, 'workshop-about', lineId],
    queryFn: () => operationsApi.workshopAbout(lineId),
    staleTime: 5 * 60_000,
  });
}

/** «Buyumlar» va «Joylar» bitta ro'yxatdan sanaydi: ikki sahifadagi son farq qilmasin. */
export function useWorkshopItems() {
  return useQuery({
    queryKey: [KEY, 'workshop', 'items'],
    queryFn: () => operationsApi.workshopItems(),
    placeholderData: (prev) => prev,
    refetchInterval: REFETCH_MS,
  });
}

export function useWorkshopItem(id: string) {
  return useQuery({
    queryKey: [KEY, 'workshop', 'items', id],
    queryFn: () => operationsApi.workshopItem(id),
    enabled: !!id,
    refetchInterval: REFETCH_MS,
  });
}

export function useWorkshopPlaces() {
  return useQuery({
    queryKey: [KEY, 'workshop', 'places'],
    queryFn: () => operationsApi.workshopPlaces(),
  });
}
