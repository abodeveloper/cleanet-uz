import { useCallback, useState } from 'react';

/**
 * Serverdan kelgan qiymat ustidagi tahrir (form draft).
 *
 * Effekt bilan sinxronlashtirmaydi: draft bo'lmaganda server qiymati
 * ko'rsatiladi, shuning uchun so'rov fonda yangilansa ham yozilayotgan matn
 * yo'qolmaydi. Saqlangandan keyin `reset()` chaqiriladi — maydonlar yana
 * serverdagi (yangi) qiymatga qaytadi.
 */
export function useServerDraft<T extends object>(serverValue: T) {
  const [draft, setDraft] = useState<T | null>(null);
  const value = draft ?? serverValue;

  const patch = useCallback(
    (next: Partial<T>) => setDraft({ ...value, ...next }),
    [value],
  );

  const reset = useCallback(() => setDraft(null), []);

  return { value, patch, reset };
}
