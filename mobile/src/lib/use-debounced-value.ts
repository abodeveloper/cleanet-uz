import { useEffect, useState } from 'react';

/**
 * Qidiruv maydoni har harfda so'rov yubormasin. Mobil internetda bu ayniqsa
 * muhim: har bosishda so'rov trafik va batareyani yeydi.
 */
export function useDebouncedValue<T>(value: T, delayMs = 400): T {
  const [debounced, setDebounced] = useState(value);

  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delayMs);
    return () => clearTimeout(timer);
  }, [value, delayMs]);

  return debounced;
}
