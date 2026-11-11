import { useCallback, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';

/**
 * URL query orqali tab holati.
 *
 * `aliases` — eski (bookmark qilingan) qiymatlarni yangi tabga yo'naltirish
 * uchun: tab bo'lingach eski havola foydalanuvchini boshlang'ich tabga
 * tashlab yubormasin.
 */
export function useUrlTabs<T extends string>(
  param: string,
  allowedValues: readonly T[],
  defaultValue: T,
  aliases?: Readonly<Record<string, T>>,
): [T, (value: T) => void] {
  const [searchParams, setSearchParams] = useSearchParams();

  const value = useMemo(() => {
    const raw = searchParams.get(param);
    if (raw && (allowedValues as readonly string[]).includes(raw)) {
      return raw as T;
    }
    const alias = raw ? aliases?.[raw] : undefined;
    // Alias faqat shu rolga ochiq tab bo'lsa ishlaydi — aks holda bo'sh
    // sahifa ko'rinardi.
    if (alias && (allowedValues as readonly string[]).includes(alias)) {
      return alias;
    }
    return defaultValue;
  }, [searchParams, param, allowedValues, defaultValue, aliases]);

  const setValue = useCallback(
    (next: T) => {
      setSearchParams(
        (prev) => {
          const nextParams = new URLSearchParams(prev);
          if (next === defaultValue) {
            nextParams.delete(param);
          } else {
            nextParams.set(param, next);
          }
          return nextParams;
        },
        { replace: true },
      );
    },
    [setSearchParams, param, defaultValue],
  );

  return [value, setValue];
}

export const DRIVER_MY_WORK_TABS = ['picked-up', 'delivered'] as const;
export type DriverMyWorkTab = (typeof DRIVER_MY_WORK_TABS)[number];
