'use client';

import { useEffect } from 'react';

/**
 * Sahifa harakatlari: sarlavha kirishi, kartalarning skrollda paydo bo'lishi
 * va birinchi ekrandagi № 152 kartasining ustundan ustunga o'tishi.
 * Sahifa JS'siz ham to'liq ko'rinadi — harakat faqat ustiga qo'shiladi.
 */
export function Motion() {
  useEffect(() => {
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduce) return;

    const reveals = [...document.querySelectorAll<HTMLElement>('.reveal')];
    const io = new IntersectionObserver(
      (entries) =>
        entries.forEach((e) => {
          if (e.isIntersecting) {
            e.target.classList.remove('pre');
            io.unobserve(e.target);
          }
        }),
      { rootMargin: '0px 0px -8% 0px' },
    );
    reveals.forEach((el) => {
      if (el.getBoundingClientRect().top > window.innerHeight) el.classList.add('pre');
      io.observe(el);
    });

    let timer: ReturnType<typeof setInterval> | undefined;
    let killed = false;
    (async () => {
      const { gsap } = await import('gsap');
      if (killed) return;

      // Sekin yuklanganda kirish animatsiyasi yo'q — allaqachon ko'rinib turgan sarlavha qayta yashirinmasin.
      if (document.visibilityState === 'visible' && window.scrollY < 200 && performance.now() < 1200) {
        const tl = gsap.timeline({ delay: 0.05 });
        tl.from('#h1 .w>span', { yPercent: 110, duration: 0.9, ease: 'power4.out', stagger: 0.06 })
          .from('.hero .sub,.hero .ctas,.hero .facts,.pill', { y: 18, opacity: 0, duration: 0.8, ease: 'power3.out', stagger: 0.08 }, 0.35)
          .from('.board .ticket', { y: 16, opacity: 0, duration: 0.6, ease: 'back.out(1.6)', stagger: 0.05 }, 0.5);
        // Fon tabda yoki rasmga olishda sarlavha yarim chizilib qolmasin.
        setTimeout(() => tl.progress(1), 2600);
      }

      const lanes = [...document.querySelectorAll<HTMLElement>('#lanes .lane')];
      const mover = document.getElementById('mover');
      if (!mover || lanes.length < 2) return;
      let li = 2;
      timer = setInterval(() => {
        if (document.hidden || window.scrollY > window.innerHeight) return;
        const visible = lanes.filter((l) => l.offsetParent !== null);
        const next = visible[(visible.indexOf(lanes[li]) + 1) % visible.length] ?? lanes[0];
        const first = mover.getBoundingClientRect();
        next.insertBefore(mover, next.children[1] ?? null);
        li = lanes.indexOf(next);
        const last = mover.getBoundingClientRect();
        gsap.fromTo(mover, { x: first.left - last.left, y: first.top - last.top }, { x: 0, y: 0, duration: 0.9, ease: 'power3.inOut' });
        const sub = mover.querySelector('small');
        if (sub) sub.textContent = next.dataset.m ?? '';
      }, 3200);
    })();

    return () => {
      killed = true;
      io.disconnect();
      if (timer) clearInterval(timer);
    };
  }, []);
  return null;
}
