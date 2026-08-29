import { QueryClient, focusManager } from '@tanstack/react-query';
import { AppState } from 'react-native';

/**
 * Yagona so'rov keshi. Komponent bo'lmagan joylar (axios interceptor, auth
 * store) ham import qiladi, shuning uchun provider faylidan ajratilgan.
 *
 * Mobilda `staleTime` webdagidan uzunroq: uyali internetda har fokusda
 * qayta so'rov trafik va batareyani yeydi. Yangilash — pull-to-refresh va
 * mutatsiyadan keyingi invalidatsiya orqali.
 */
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 60_000,
      gcTime: 30 * 60_000,
      retry: 1,
      refetchOnReconnect: true,
    },
    mutations: {
      retry: 0,
    },
  },
});

/** Shu muddatdan uzoq fonda turgan bo'lsa ro'yxatlar boshiga qaytariladi. */
const TRIM_AFTER_MS = 2 * 60_000;

/**
 * Cheksiz ro'yxatlarni birinchi sahifagacha qisqartiradi.
 *
 * Sababi: TanStack cheksiz so'rovni yangilaganda yuklangan HAMMA sahifani
 * ketma-ket qayta so'raydi. 50 sahifa aylantirilgan ro'yxatda bitta fokus
 * 50 ta so'rovga aylanardi — uyali internetda sezilarli.
 */
function trimInfiniteQueries(): void {
  for (const query of queryClient.getQueryCache().findAll()) {
    const data = query.state.data as
      | { pages?: unknown[]; pageParams?: unknown[] }
      | undefined;
    if (!data?.pages || data.pages.length <= 1) continue;
    queryClient.setQueryData(query.queryKey, {
      ...data,
      pages: data.pages.slice(0, 1),
      pageParams: data.pageParams?.slice(0, 1) ?? [],
    });
  }
}

/**
 * React Query «fokus» tushunchasi brauzer oynasiga qurilgan. Mobilda uning
 * o'rniga ilova holati: fonga o'tib qaytganda so'rovlar eskirgan deb
 * belgilanadi va yangilanadi.
 *
 * Qisqa chiqib-kirishda (raqamni ko'rish uchun) ro'yxat joyida qoladi —
 * qisqartirish faqat uzoq turib qaytganda, aks holda xodim aylantirgan
 * joyini yo'qotardi.
 *
 * Root layout'da bir marta chaqiriladi.
 */
export function setupAppStateFocus(): () => void {
  let backgroundedAt: number | null = null;

  const subscription = AppState.addEventListener('change', (state) => {
    if (state === 'active') {
      const awayMs = backgroundedAt ? Date.now() - backgroundedAt : 0;
      if (awayMs > TRIM_AFTER_MS) trimInfiniteQueries();
      backgroundedAt = null;
      focusManager.setFocused(true);
      return;
    }

    backgroundedAt ??= Date.now();
    focusManager.setFocused(false);
  });

  return () => subscription.remove();
}
