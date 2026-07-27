import { useCallback } from 'react';
import { useAuthStore } from '@/stores/auth-store';
import { authApi } from '../api/auth.api';

/**
 * Til/mavzu sozlamasini foydalanuvchi akkauntiga saqlaydi (serverda).
 * localStorage baribir darhol yangilanadi; bu funksiya orqa fonda serverga yozadi.
 * Tizimga kirmagan bo'lsa (login sahifasi) hech narsa qilmaydi.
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
        .catch(() => {
          // Server saqlashi muvaffaqiyatsiz bo'lsa ham localStorage qiymati qoladi.
        });
    },
    [isAuthed, updateUser],
  );
}
