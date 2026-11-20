'use client';

import { useEffect } from 'react';

/**
 * Silliq skroll (Lenis) va GSAP ScrollTrigger bitta soatda ishlaydi —
 * skrollga bog'langan harakat sakramaydi. «Kamroq harakat» sozlamasida
 * va sensorli ekranda oddiy brauzer skrolli qoladi.
 */
export function SmoothScroll() {
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    if (window.matchMedia('(pointer: coarse)').matches) return;
    let destroy = () => {};
    let killed = false;
    (async () => {
      const [{ default: Lenis }, { gsap }, { ScrollTrigger }] = await Promise.all([
        import('lenis'),
        import('gsap'),
        import('gsap/ScrollTrigger'),
      ]);
      if (killed) return;
      gsap.registerPlugin(ScrollTrigger);
      const lenis = new Lenis({ duration: 1.15, easing: (t) => 1 - Math.pow(1 - t, 3) });
      lenis.on('scroll', ScrollTrigger.update);
      const tick = (time: number) => lenis.raf(time * 1000);
      gsap.ticker.add(tick);
      gsap.ticker.lagSmoothing(0);
      // Ichki havolalar (#yol, #demo) ham silliq.
      const onClick = (e: MouseEvent) => {
        const a = (e.target as HTMLElement).closest('a[href^="#"]') as HTMLAnchorElement | null;
        if (!a) return;
        const el = document.querySelector(a.getAttribute('href')!);
        if (!el) return;
        e.preventDefault();
        lenis.scrollTo(el as HTMLElement, { offset: -72 });
      };
      document.addEventListener('click', onClick);
      destroy = () => {
        document.removeEventListener('click', onClick);
        gsap.ticker.remove(tick);
        lenis.destroy();
      };
    })();
    return () => {
      killed = true;
      destroy();
    };
  }, []);
  return null;
}
