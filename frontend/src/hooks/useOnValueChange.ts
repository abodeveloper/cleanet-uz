import { useState } from 'react';

/**
 * Kuzatilayotgan qiymat o'zgarganda holatni moslashtiradi — render davomida,
 * effektsiz.
 *
 * Nega effekt emas: `useEffect` ichidagi `setState` avval eski holat bilan
 * bir marta chizadi, so'ng qayta chizadi — dialoglarda bu «eski qiymat
 * ko'rinib ketishi» sifatida seziladi. React'ning tavsiyasi shu: props
 * o'zgarganda holatni render davomida to'g'rilash.
 *
 * @param value kuzatiladigan qiymat (masalan dialogning `open` holati)
 * @param onChange yangi va eski qiymat bilan chaqiriladi — ichida `setState`
 */
export function useOnValueChange<T>(
  value: T,
  onChange: (value: T, previous: T) => void,
) {
  const [previous, setPrevious] = useState(value);

  if (!Object.is(value, previous)) {
    setPrevious(value);
    onChange(value, previous);
  }
}
