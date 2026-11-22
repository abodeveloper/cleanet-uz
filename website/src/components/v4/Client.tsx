'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';

/**
 * Harakat: blok ko'rinishga kirganda `is-in` qo'shiladi va ichidagi
 * animatsiyalar (CSS, faqat transform/opacity) o'z navbati bilan boshlanadi.
 * Raqamlar sanab chiqadi. «Kamroq harakat» sozlamasida hammasi darhol ko'rinadi.
 */
export function Animator() {
  useEffect(() => {
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const els = [...document.querySelectorAll<HTMLElement>('[data-anim]')];
    if (reduce) {
      els.forEach((e) => e.classList.add('is-in'));
      return;
    }
    const count = (root: HTMLElement) =>
      root.querySelectorAll<HTMLElement>('.s-count').forEach((el) => {
        const raw = el.dataset.to ?? '';
        const m = /^([^\d]*)([\d\s]+(?:,\d+)?)(.*)$/.exec(raw);
        if (!m) return;
        const target = Number(m[2].replace(/\s/g, '').replace(',', '.'));
        const dec = m[2].includes(',') ? m[2].split(',')[1].length : 0;
        const t0 = performance.now();
        const step = (t: number) => {
          const k = Math.min(1, (t - t0) / 1100);
          const v = target * (1 - Math.pow(1 - k, 3));
          el.textContent = `${m[1]}${v.toFixed(dec).replace('.', ',')}${m[3]}`;
          if (k < 1) requestAnimationFrame(step);
        };
        requestAnimationFrame(step);
      });
    const io = new IntersectionObserver(
      (entries) =>
        entries.forEach((e) => {
          if (!e.isIntersecting) return;
          const el = e.target as HTMLElement;
          el.classList.add('is-in');
          count(el);
          io.unobserve(el);
        }),
      { threshold: 0.25 },
    );
    els.forEach((el) => {
      el.classList.add('anim-ready');
      io.observe(el);
    });
    return () => io.disconnect();
  }, []);
  return null;
}

/**
 * Platforma: 8 yo'nalish. Hamma nom va matn sahifada ko'rinadi (va HTML'da),
 * ekran faol yo'nalishga qarab almashadi; o'zi 7 soniyada keyingisiga o'tadi,
 * foydalanuvchi bosgach to'xtaydi. Telefonda — hamma ekran yonma-yon karusel.
 */
export function PlatformTabs({
  items,
  panels,
}: {
  items: { id: string; tag: string; title: string; text: string; points: string[]; ai?: string; aiLabel: string; more: ReactNode }[];
  panels: ReactNode[];
}) {
  const [active, setActive] = useState(0);
  const [auto, setAuto] = useState(true);
  const root = useRef<HTMLDivElement>(null);
  const [seen, setSeen] = useState(false);

  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setSeen(e.isIntersecting), { threshold: 0.3 });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    if (!auto || !seen || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const t = setTimeout(() => setActive((a) => (a + 1) % items.length), 7000);
    return () => clearTimeout(t);
  }, [active, auto, seen, items.length]);

  return (
    <div className="s-plat" ref={root}>
      <div className="s-plat-list" role="tablist">
        {items.map((it, i) => (
          <button
            key={it.id}
            type="button"
            role="tab"
            aria-selected={i === active}
            className={`s-plat-item${i === active ? ' on' : ''}${i === active && auto && seen ? ' run' : ''}`}
            onClick={() => {
              setActive(i);
              setAuto(false);
            }}
          >
            <span className="s-plat-tag">{it.tag}</span>
            <b>{it.title}</b>
            <span className="s-plat-body">
              <span className="s-plat-text">{it.text}</span>
              {it.ai && <span className="s-plat-ai"><em>{it.aiLabel}</em> {it.ai}</span>}
            </span>
            <i className="s-plat-bar" />
          </button>
        ))}
      </div>
      <div className="s-plat-stage">
        {panels.map((p, i) => (
          <div key={items[i].id} className={`s-plat-panel${i === active ? ' on' : ''}`}>
            <div className="s-plat-cap"><span className="s-plat-tag">{items[i].tag}</span><b>{items[i].title}</b>{items[i].more}</div>
            <div className="s-plat-screen is-in">{p}</div>
          </div>
        ))}
      </div>
    </div>
  );
}
