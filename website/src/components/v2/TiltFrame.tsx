'use client';

import { useEffect, useRef, type ReactNode } from 'react';

/** Oynani 3D qiyalikdan skroll bilan to'g'rilaydi (birinchi ekran va modul sahifasi). */
export function TiltFrame({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let revert = () => {};
    let killed = false;
    (async () => {
      const [{ gsap }, { ScrollTrigger }] = await Promise.all([import('gsap'), import('gsap/ScrollTrigger')]);
      if (killed) return;
      gsap.registerPlugin(ScrollTrigger);
      const ctx = gsap.context(() => {
        gsap.from(el, { y: 100, opacity: 0, duration: 1.4, ease: 'expo.out', delay: 0.15 });
        gsap.to(el, {
          rotateX: 0,
          scale: 1,
          ease: 'none',
          scrollTrigger: { trigger: el, start: 'top 85%', end: 'top 20%', scrub: 1 },
        });
      });
      revert = () => ctx.revert();
    })();
    return () => {
      killed = true;
      revert();
    };
  }, []);
  return (
    <div className="h2-stage" ref={ref}>
      {children}
    </div>
  );
}
