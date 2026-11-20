'use client';

import Link from 'next/link';
import { useEffect, useRef } from 'react';
import type { ScreenKey } from '@/lib/screens';
import type { Locale } from '@/lib/site';
import { ProductFrame } from './ProductFrame';

export type StoryStep = {
  title: string;
  text: string;
  /** Kamera: rasmning qaysi nuqtasi markazda (%) va qancha yaqinlashadi. */
  focus: { x: number; y: number; s: number };
  /** Ekrandagi haqiqiy elementga ko'rsatuvchi izoh (rasm koordinatalarida, %). */
  callout?: { x: number; y: number; text: string };
};

export type Story = {
  id: string;
  eyebrow: string;
  title: string;
  lead: string;
  screen: ScreenKey;
  alt: string;
  steps: StoryStep[];
  href?: string;
  more?: string;
};

// `--inv` — izohlar kamera bilan kattalashib ketmasin (teskari masshtab).
const cam = (f: StoryStep['focus']) => ({ scale: f.s, xPercent: 50 - f.x, yPercent: 50 - f.y, '--inv': 1 / f.s });

/**
 * «Kamera» hikoyasi: o'ngda qotib turgan HAQIQIY ekran, chapda qadamlar.
 * Skroll kamerani ekran bo'ylab silliq olib yuradi (scrub) — qadamlar
 * sakrab almashmaydi. Telefonda va «kamroq harakat»da oddiy ro'yxat.
 */
export function FeatureStory({ story, locale, dark }: { story: Story; locale: Locale; dark?: boolean }) {
  const root = useRef<HTMLElement>(null);

  useEffect(() => {
    const el = root.current;
    if (!el) return;
    if (!window.matchMedia('(min-width: 961px)').matches) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let revert = () => {};
    let killed = false;
    (async () => {
      const [{ gsap }, { ScrollTrigger }] = await Promise.all([import('gsap'), import('gsap/ScrollTrigger')]);
      if (killed) return;
      gsap.registerPlugin(ScrollTrigger);
      el.classList.add('fs-live');
      const ctx = gsap.context(() => {
        const camEl = el.querySelector<HTMLElement>('.pf-cam')!;
        const steps = gsap.utils.toArray<HTMLElement>('.fs-step');
        const callouts = gsap.utils.toArray<HTMLElement>('.fs-call');
        gsap.set(camEl, { transformOrigin: '50% 50%', ...cam(story.steps[0].focus) });
        gsap.set(callouts, { opacity: 0, y: 12 });

        steps.forEach((stepEl, i) => {
          const f = story.steps[i].focus;
          // Kamera keyingi qadamga matn ekran o'rtasiga yetguncha silliq suriladi.
          if (i > 0) {
            gsap.to(camEl, {
              ...cam(f),
              ease: 'power2.inOut',
              scrollTrigger: { trigger: stepEl, start: 'top 85%', end: 'top 45%', scrub: 1 },
            });
          }
          ScrollTrigger.create({
            trigger: stepEl,
            start: 'top 60%',
            end: 'bottom 40%',
            onToggle: (self) => {
              stepEl.classList.toggle('on', self.isActive);
              const c = callouts[i];
              if (c) gsap.to(c, { opacity: self.isActive ? 1 : 0, y: self.isActive ? 0 : 12, duration: 0.5, ease: 'power3.out' });
            },
          });
        });
      }, el);
      revert = () => {
        ctx.revert();
        el.classList.remove('fs-live');
      };
    })();
    return () => {
      killed = true;
      revert();
    };
  }, [story]);

  return (
    <section className={`fs${dark ? ' fs-dark' : ''}`} id={story.id} ref={root}>
      <div className="in">
        <div className="fs-head">
          <div className="eyebrow">{story.eyebrow}</div>
          <h2>{story.title}</h2>
          <p className="lead">{story.lead}</p>
        </div>
        <div className="fs-grid">
          <div className="fs-steps">
            {story.steps.map((s, i) => (
              <article className={`fs-step${i === 0 ? ' on' : ''}`} key={s.title}>
                <span className="fs-n">{String(i + 1).padStart(2, '0')}</span>
                <h3>{s.title}</h3>
                <p>{s.text}</p>
              </article>
            ))}
            {story.href && (
              <Link className="fs-more" href={story.href}>
                {story.more} →
              </Link>
            )}
          </div>
          <div className="fs-sticky">
            <ProductFrame screen={story.screen} locale={locale} alt={story.alt}>
              {story.steps.map((s, i) =>
                s.callout ? (
                  <span
                    className="fs-call"
                    key={i}
                    style={{ left: `${s.callout.x}%`, top: `${s.callout.y}%` }}
                    aria-hidden="true"
                  >
                    <i />
                    {s.callout.text}
                  </span>
                ) : null,
              )}
            </ProductFrame>
          </div>
        </div>
      </div>
    </section>
  );
}
