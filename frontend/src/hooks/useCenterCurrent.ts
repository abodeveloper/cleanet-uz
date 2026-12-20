import { useEffect, useRef } from 'react';

/**
 * Yonga suriladigan qatorda joriysi (`aria-current`) ko'rinib tursin: ishlari yoki
 * bosqichlari ko'p bo'lsa u telefonda chetda qolib ketardi. `scrollIntoView` emas —
 * u sahifaning o'zini ham surib yuboradi.
 */
export function useCenterCurrent<T extends HTMLElement>(current: string) {
  const ref = useRef<T>(null);
  useEffect(() => {
    const row = ref.current;
    const item = row?.querySelector<HTMLElement>('[aria-current]');
    if (!row || !item) return;
    const from = item.getBoundingClientRect().left - row.getBoundingClientRect().left + row.scrollLeft;
    row.scrollLeft = from - (row.clientWidth - item.offsetWidth) / 2;
  }, [current]);
  return ref;
}
