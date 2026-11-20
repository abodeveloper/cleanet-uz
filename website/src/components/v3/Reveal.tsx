'use client';

import { useEffect } from 'react';

/**
 * Bosh sahifadagi yagona harakat: bloklar skrollda yumshoq paydo bo'ladi.
 * Kutubxonasiz (sayt sekin deb rad etilgan edi). JS'siz ham hamma narsa ko'rinadi.
 */
export function Reveal() {
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const items = [...document.querySelectorAll<HTMLElement>('.v3 .reveal')];
    const io = new IntersectionObserver(
      (entries) =>
        entries.forEach((e) => {
          if (!e.isIntersecting) return;
          e.target.classList.remove('pre');
          io.unobserve(e.target);
        }),
      { rootMargin: '0px 0px -8% 0px' },
    );
    items.forEach((el) => {
      if (el.getBoundingClientRect().top > window.innerHeight) el.classList.add('pre');
      io.observe(el);
    });
    return () => io.disconnect();
  }, []);
  return null;
}
