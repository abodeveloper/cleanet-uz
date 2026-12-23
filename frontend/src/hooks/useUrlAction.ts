import { useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';

/**
 * Manzildagi bir martalik buyruq: `/users?add=cashier` — sahifa ochilishi bilan
 * oyna ochiladi va parametr o'chadi (orqaga qaytilganda oyna yana ochilmasin).
 * `ready` — kerakli ma'lumot kelguncha kutadi.
 */
export function useUrlAction(name: string, ready: boolean, run: (value: string) => void) {
  const [params, setParams] = useSearchParams();
  const value = params.get(name);

  useEffect(() => {
    if (!value || !ready) return;
    run(value);
    const next = new URLSearchParams(window.location.search);
    next.delete(name);
    setParams(next, { replace: true });
    // `run` va `setParams` har chizishda yangi — buyruq bir marta bajariladi.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, ready, name]);
}
