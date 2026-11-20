'use client';

import { useEffect, useRef } from 'react';
import type { Dict } from '@/content';
import type { Locale } from '@/lib/site';
import { ProductFrame } from './ProductFrame';

/**
 * Birinchi ekran: sarlavha va HAQIQIY logistika taxtasi. Oyna 3D qiyalikda
 * ko'tariladi, skroll bilan to'g'rilanadi; ustidan ekrandagi haqiqiy
 * qatorlar (muammo, mashina, ko'rsatkich) qatlam bo'lib suzib chiqadi.
 */
export function HeroV2({ dict, locale }: { dict: Dict; locale: Locale }) {
  const h = dict.hero;
  const root = useRef<HTMLElement>(null);

  useEffect(() => {
    const el = root.current;
    if (!el || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let revert = () => {};
    let killed = false;
    (async () => {
      const [{ gsap }, { ScrollTrigger }] = await Promise.all([import('gsap'), import('gsap/ScrollTrigger')]);
      if (killed) return;
      gsap.registerPlugin(ScrollTrigger);
      const ctx = gsap.context(() => {
        const intro = gsap.timeline({ defaults: { ease: 'expo.out' } });
        intro
          .from('.h2-line > span', { yPercent: 105, duration: 1.2, stagger: 0.09 })
          .from('.h2-fade', { y: 24, opacity: 0, duration: 1, stagger: 0.08 }, 0.35)
          .from('.h2-stage', { y: 120, rotateX: 28, opacity: 0, duration: 1.6 }, 0.25)
          .from('.h2-chip', { y: 40, opacity: 0, scale: 0.9, duration: 1, stagger: 0.12 }, 0.9);
        // Fon tabda yoki sekin qurilmada sarlavha yarim yo'lda qolmasin.
        setTimeout(() => intro.progress(1), 3200);

        gsap.to('.h2-stage', {
          rotateX: 0,
          scale: 1,
          y: -40,
          ease: 'none',
          scrollTrigger: { trigger: el, start: 'top top', end: 'bottom top', scrub: 1 },
        });
        gsap.utils.toArray<HTMLElement>('.h2-chip').forEach((chip, i) => {
          gsap.to(chip, {
            y: -60 - i * 35,
            ease: 'none',
            scrollTrigger: { trigger: el, start: 'top top', end: 'bottom top', scrub: 1.2 },
          });
        });
        gsap.to('.h2-glow', {
          yPercent: 30,
          ease: 'none',
          scrollTrigger: { trigger: el, start: 'top top', end: 'bottom top', scrub: true },
        });
      }, el);
      revert = () => ctx.revert();
    })();
    return () => {
      killed = true;
      revert();
    };
  }, []);

  return (
    <section className="h2" ref={root}>
      <div className="h2-glow" aria-hidden="true">
        <span className="g1" /><span className="g2" /><span className="g3" />
      </div>
      <div className="in h2-copy">
        <span className="pill h2-fade">
          <b>{h.badgeTag}</b> {h.badge}
        </span>
        <h1>
          <span className="h2-line"><span>{h.titleBefore} <em>{h.titleAccent}</em></span></span>
          <span className="h2-line"><span>{h.titleAfter}</span></span>
        </h1>
        <p className="sub h2-fade">{h.sub}</p>
        <div className="ctas h2-fade">
          <a className="btn btn-primary" href="#demo">{h.ctaPrimary} →</a>
          <a className="btn btn-ghost" href="#logistika">{h.ctaSecondary}</a>
        </div>
      </div>

      <div className="h2-scene">
        <div className="h2-stage">
          <ProductFrame screen="logistics" locale={locale} alt={h.screenAlt} priority />
        </div>
        {h.chips.map((c, i) => (
          <div className={`h2-chip h2-chip-${i}`} key={c.title} aria-hidden="true">
            <span className={`dotc ${c.tone}`} />
            <div>
              <b>{c.title}</b>
              <small>{c.text}</small>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
