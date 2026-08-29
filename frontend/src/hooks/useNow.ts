import { useSyncExternalStore } from 'react';

/**
 * Joriy vaqt — render uchun xavfsiz manba.
 *
 * `Date.now()` ni to'g'ridan-to'g'ri render ichida chaqirish React uchun
 * nopok (impure) hisoblanadi: bir xil props bilan har render boshqa natija
 * beradi. Shu sababli vaqt tashqi manba sifatida o'qiladi va daqiqada bir
 * marta yangilanadi. Timer bitta — nechta rozet bo'lishidan qat'i nazar.
 */
const TICK_MS = 60_000;

const listeners = new Set<() => void>();
let cached = Date.now();
let timer: number | undefined;

function subscribe(onChange: () => void) {
  // Uzoq turgandan keyin ochilgan sahifa eski vaqtni ko'rsatmasin.
  if (Date.now() - cached > 1_000) cached = Date.now();
  listeners.add(onChange);

  if (timer === undefined) {
    timer = window.setInterval(() => {
      cached = Date.now();
      listeners.forEach((listener) => listener());
    }, TICK_MS);
  }

  return () => {
    listeners.delete(onChange);
    if (listeners.size === 0 && timer !== undefined) {
      window.clearInterval(timer);
      timer = undefined;
    }
  };
}

/** Obuna bo'lmagan holat — vaqt yangilanishi kerak bo'lmaganda. */
function noopSubscribe() {
  return () => {};
}

const getSnapshot = () => cached;

/** @param live `false` bo'lsa vaqt yangilanmaydi (masalan yakunlangan bosqich). */
export function useNow(live = true): number {
  return useSyncExternalStore(live ? subscribe : noopSubscribe, getSnapshot);
}
