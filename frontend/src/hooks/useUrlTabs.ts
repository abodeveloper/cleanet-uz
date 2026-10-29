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

export const DRIVER_TASK_PHASES = ['pickup', 'delivery'] as const;
export type DriverTaskPhase = (typeof DRIVER_TASK_PHASES)[number];

export const DRIVER_PICKUP_STAGES = ['pool', 'assigned', 'en_route', 'in_van', 'picked_up'] as const;
export type DriverPickupStage = (typeof DRIVER_PICKUP_STAGES)[number];

export const DRIVER_DELIVERY_STAGES = ['pool', 'assigned', 'in_van', 'en_route', 'delivered'] as const;
export type DriverDeliveryStage = (typeof DRIVER_DELIVERY_STAGES)[number];

function normalizePickupStage(raw: string | null): DriverPickupStage {
  if (
    raw === 'assigned' ||
    raw === 'en_route' ||
    raw === 'in_van' ||
    raw === 'picked_up'
  ) {
    return raw;
  }
  if (raw === 'pending') return 'pool';
  return 'pool';
}

function normalizeDeliveryStage(raw: string | null): DriverDeliveryStage {
  if (
    raw === 'assigned' ||
    raw === 'in_van' ||
    raw === 'en_route' ||
    raw === 'delivered'
  ) {
    return raw;
  }
  if (raw === 'delivering') return 'en_route';
  if (raw === 'scheduled') return 'pool';
  return 'pool';
}

export function useDriverTaskTabs() {
  const [searchParams, setSearchParams] = useSearchParams();

  const phase = useMemo((): DriverTaskPhase => {
    const raw = searchParams.get('phase');
    if (raw === 'pickup-done') return 'pickup';
    if (raw && (DRIVER_TASK_PHASES as readonly string[]).includes(raw)) {
      return raw as DriverTaskPhase;
    }
    return 'pickup';
  }, [searchParams]);

  const stage = useMemo((): DriverPickupStage | DriverDeliveryStage => {
    if (searchParams.get('phase') === 'pickup-done') {
      return 'picked_up';
    }
    const raw = searchParams.get('stage');
    if (phase === 'pickup') {
      return normalizePickupStage(raw);
    }
    return normalizeDeliveryStage(raw);
  }, [searchParams, phase]);

  const setPhase = useCallback(
    (next: DriverTaskPhase) => {
      setSearchParams(
        (prev) => {
          const nextParams = new URLSearchParams(prev);
          if (next === 'pickup') {
            // Aniq yoziladi: parametrsiz /tasks endi «Bugungi reys».
            nextParams.set('phase', 'pickup');
            const currentStage = nextParams.get('stage');
            if (
              !currentStage ||
              !(DRIVER_PICKUP_STAGES as readonly string[]).includes(currentStage)
            ) {
              nextParams.delete('stage');
            }
          } else {
            nextParams.set('phase', 'delivery');
            const currentStage = nextParams.get('stage');
            if (currentStage === 'scheduled') {
              nextParams.set('stage', 'pool');
            } else if (currentStage === 'delivering') {
              nextParams.set('stage', 'en_route');
            } else if (
              !currentStage ||
              !(DRIVER_DELIVERY_STAGES as readonly string[]).includes(currentStage)
            ) {
              nextParams.set('stage', 'pool');
            }
          }
          return nextParams;
        },
        { replace: true },
      );
    },
    [setSearchParams],
  );

  const setStage = useCallback(
    (next: DriverPickupStage | DriverDeliveryStage) => {
      setSearchParams(
        (prev) => {
          const nextParams = new URLSearchParams(prev);
          if (next === 'pool') {
            nextParams.delete('stage');
          } else {
            nextParams.set('stage', next);
          }
          return nextParams;
        },
        { replace: true },
      );
    },
    [setSearchParams],
  );

  /**
   * Yuqori tab: «Bugungi reys» (odatiy — `phase` va `stage` yo'q yoki
   * `phase=route`) yoki tur tablari. Eski havola (`?stage=…` faqat) olib
   * kelish tabini ochadi.
   */
  const routeView = useMemo(() => {
    const raw = searchParams.get('phase');
    return raw === 'route' || (!raw && !searchParams.get('stage'));
  }, [searchParams]);

  const showRoute = useCallback(() => {
    setSearchParams(
      (prev) => {
        const nextParams = new URLSearchParams(prev);
        nextParams.set('phase', 'route');
        nextParams.delete('stage');
        return nextParams;
      },
      { replace: true },
    );
  }, [setSearchParams]);

  return { phase, stage, setPhase, setStage, routeView, showRoute };
}

export const DRIVER_MY_WORK_TABS = ['picked-up', 'delivered'] as const;
export type DriverMyWorkTab = (typeof DRIVER_MY_WORK_TABS)[number];
