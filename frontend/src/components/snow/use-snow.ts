import { useQuery } from '@tanstack/react-query';
import axios from 'axios';
import { useMediaQuery } from '@/hooks/useMediaQuery';
import { useSnowStore } from '@/stores/snow-store';

/** `api` emas, oddiy so'rov: xodim tokeni va 401 da chiqarib yuborish bu yerga kerak emas. */
const API_BASE = import.meta.env.VITE_API_URL ?? '/api';

export const SNOWING_KEY = ['platform', 'snowing'];

/**
 * Bugun qor yog'adimi — super admin sozlamasidan, serverda hisoblanadi.
 * Tokensiz so'rov: kirish sahifasi va mijoz kabineti ham shuni o'qiydi.
 * Javob kelmasa qor yo'q — bezak uchun xato ko'rsatilmaydi.
 */
export function useSnowing(): boolean {
  const { data } = useQuery({
    queryKey: SNOWING_KEY,
    queryFn: () =>
      axios.get<{ snowing: boolean }>(`${API_BASE}/platform/snow`).then((r) => r.data.snowing === true),
    staleTime: 10 * 60 * 1000,
    retry: false,
  });
  return data === true;
}

/**
 * Xodim ekranida qor. `season` — hozir qor davri (profil menyusidagi tugma shunda
 * ko'rinadi), `on` — shu qurilmada yog'yaptimi.
 */
export function useSnow(): { season: boolean; on: boolean } {
  const snowing = useSnowing();
  const off = useSnowStore((s) => s.off);
  // «Kamroq harakat» yoqilgan qurilmada tugma ham yo'q: bosilsa hech narsa o'zgarmasdi.
  const calm = useMediaQuery('(prefers-reduced-motion: reduce)');
  const season = snowing && !calm;
  return { season, on: season && !off };
}
