import { useCallback } from 'react';
import { authApi } from '@/modules/auth/api/auth.api';
import { useAuthStore } from '~/stores/auth-store';

/**
 * Til/mavzu tanlovini foydalanuvchi hisobiga (serverga) yozadi.
 *
 * Mahalliy do'kon baribir darhol yangilanadi — bu funksiya orqa fonda
 * serverga yuboradi. Bu shunchaki qulaylik emas: backend Telegram va
 * push xabarlarini `preferredLocale` bo'yicha yuboradi, ya'ni ilovada
 * rus tiliga o'tgan xodim xabarlarni ham rus tilida olishi kerak.
 *
 * Web'dagi `useSavePreference` bilan bir xil xatti-harakat.
 */
export function useSavePreference() {
  const isAuthed = useAuthStore((s) => Boolean(s.user));
  const updateUser = useAuthStore((s) => s.updateUser);

  return useCallback(
    (patch: { preferredLocale?: string; themeMode?: string }) => {
      if (!isAuthed) return;
      authApi
        .updatePreferences(patch)
        .then((user) => updateUser(user))
        // Server yozolmasa ham mahalliy tanlov qoladi — foydalanuvchi
        // uchun ekran baribir o'zgargan bo'ladi.
        .catch(() => undefined);
    },
    [isAuthed, updateUser],
  );
}
