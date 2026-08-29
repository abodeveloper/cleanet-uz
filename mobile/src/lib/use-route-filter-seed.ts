import { useEffect, useRef } from 'react';

/**
 * Dashboard deep-linklari (`/debtors?overdueOnly=true`) filtr holatiga
 * tushadi. Tozalashdan keyin qayta qo'yilmasin — faqat route kaliti
 * o'zgaganda qo'llanadi.
 */
export function useRouteFilterSeed(
  routeKey: string,
  apply: () => void,
): void {
  const lastKey = useRef('');

  useEffect(() => {
    if (!routeKey || routeKey === lastKey.current) return;
    lastKey.current = routeKey;
    apply();
  }, [routeKey, apply]);
}
