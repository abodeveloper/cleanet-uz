import { useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';

const STEP_MS = 150;
/** Sekin tarmoqda ham yetadi; topilmasa sahifa oddiygina ochilib qoladi. */
const MAX_STEPS = 60;
const HIGHLIGHT_MS = 2600;

function reveal(el: HTMLElement) {
  el.scrollIntoView({ block: 'center' });
  el.focus({ preventScroll: true });
  // Ko'rinishi — `index.css` dagi `[data-focus-hit]`.
  el.setAttribute('data-focus-hit', '');
  window.setTimeout(() => el.removeAttribute('data-focus-hit'), HIGHLIGHT_MS);
}

/**
 * `?focus=<nom>` — sahifa shu maydonga suriladi va u bir oz belgilanib turadi.
 * Nom — inputning `name` i yoki bo'lakning `data-focus` i. Bitta joyda
 * (`DashboardLayout`): har sahifa o'zicha yozmasin. Forma serverdan keyin
 * chizilgani uchun element paydo bo'lishi kutiladi.
 */
export function useFocusTarget() {
  const [params, setParams] = useSearchParams();
  const target = params.get('focus');

  useEffect(() => {
    if (!target || !/^[\w.-]+$/.test(target)) return;
    let steps = 0;
    const timer = window.setInterval(() => {
      const found = [
        ...document.querySelectorAll<HTMLElement>(
          `main [name="${target}"], main [data-focus="${target}"]`,
        ),
      ].find((el) => el.getClientRects().length > 0);
      steps += 1;
      if (!found && steps < MAX_STEPS) return;
      window.clearInterval(timer);
      if (found) reveal(found);
      // Manzilda qolsa, sahifa yangilanganda yana sakrardi.
      const next = new URLSearchParams(window.location.search);
      next.delete('focus');
      setParams(next, { replace: true });
    }, STEP_MS);
    return () => window.clearInterval(timer);
    // `setParams` har manzil o'zgarishida yangi — kutish qaytadan boshlanmasin.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target]);
}
