import { useEffect, type RefObject } from 'react';
import { publishUnsavedBarTop } from './unsaved-bar-store';

/**
 * Pastga yopishgan panel ko'rinib turganda AI yordamchi tugmasi uning USTIGA
 * ko'tariladi (`useUnsavedBarTop`). Panel kontent kengligida to'liq qoladi.
 * Rad etilgan (2026-12-04, sozlamalar): tugma uchun o'ngdan joy qoldirish
 * (`mr-16`) — panel kartalardan qisqa, «yarim kesilgan» ko'rinardi; keng
 * ekranda esa joy olib tashlangach tugma «Yuborish»ni yopib qo'ydi (2026-12-06).
 */
export function useLiftAiButton(ref: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const id = Symbol('bottom-bar');
    let frame = 0;
    const measure = () => {
      frame = 0;
      const el = ref.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const visible = rect.top < window.innerHeight && rect.bottom > 0;
      publishUnsavedBarTop(id, visible ? Math.round(window.innerHeight - rect.top) : null);
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(measure);
    };
    measure();
    // Sahifa ichidagi aylanadigan konteynerlar ham hisobga olinsin (capture).
    window.addEventListener('scroll', schedule, { passive: true, capture: true });
    window.addEventListener('resize', schedule);
    const observer = new ResizeObserver(schedule);
    observer.observe(document.body);
    return () => {
      window.removeEventListener('scroll', schedule, { capture: true });
      window.removeEventListener('resize', schedule);
      observer.disconnect();
      if (frame) cancelAnimationFrame(frame);
      publishUnsavedBarTop(id, null);
    };
  }, [ref]);
}
