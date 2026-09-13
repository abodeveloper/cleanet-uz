import { useState } from 'react';

const UNSET = Symbol('useOnValueChange.unset');

/**
 * Kuzatilayotgan qiymat o'zgarganda holatni moslashtiradi — render davomida,
 * effektsiz.
 *
 * Nega effekt emas: `useEffect` ichidagi `setState` avval eski holat bilan
 * bir marta chizadi, so'ng qayta chizadi — dialoglarda bu «eski qiymat
 * ko'rinib ketishi» sifatida seziladi. React'ning tavsiyasi shu: props
 * o'zgarganda holatni render davomida to'g'rilash.
 *
 * Birinchi renderda ham chaqiriladi (keshdan kelgan `data` bilan forma
 * to'lmasdan qolmasin). `previous` birinchi chaqiruvda `undefined`.
 *
 * @param value kuzatiladigan qiymat (masalan dialogning `open` holati)
 * @param onChange yangi va eski qiymat bilan chaqiriladi — ichida `setState`
 */
export function useOnValueChange<T>(
  value: T,
  onChange: (value: T, previous: T | undefined) => void,
) {
  const [previous, setPrevious] = useState<T | typeof UNSET>(UNSET);

  if (previous === UNSET || !Object.is(value, previous)) {
    const prev = previous === UNSET ? undefined : previous;
    setPrevious(value);
    onChange(value, prev);
  }
}
