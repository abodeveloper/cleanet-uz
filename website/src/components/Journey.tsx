'use client';

import { useEffect, useRef } from 'react';
import type { Dict } from '@/content';
import { QrGrid } from './QrGrid';

const NO = '№ ';
const RACK: { code: string; n: number; me?: boolean }[][] = [
  [{ code: 'A1', n: 3 }, { code: 'A2', n: 0, me: true }, { code: 'A3', n: 0 }, { code: 'A4', n: 1 }],
  [{ code: 'B1', n: 2 }, { code: 'B2', n: 0 }, { code: 'B3', n: 4 }, { code: 'B4', n: 0 }],
  [{ code: 'C1', n: 0 }, { code: 'C2', n: 1 }, { code: 'C3', n: 0 }, { code: 'C4', n: 2 }],
];

/**
 * «Gilam yo'li» — skroll bilan boshqariladigan hikoya. Kompyuterda bo'lim
 * ekranda qotib turadi va skroll bosqichni almashtiradi (`.pinned`). Telefonda,
 * «kamroq harakat»da va JS ishlamasa — oddiy ketma-ket kartalar.
 */
export function Journey({ dict }: { dict: Dict }) {
  const j = dict.journey;
  const root = useRef<HTMLElement>(null);

  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const desktop = window.matchMedia('(min-width: 961px)');
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
    if (!desktop.matches || reduce.matches) return;

    let killed = false;
    let cleanup = () => {};
    (async () => {
      const { gsap } = await import('gsap');
      const { ScrollTrigger } = await import('gsap/ScrollTrigger');
      if (killed) return;
      gsap.registerPlugin(ScrollTrigger);

      const texts = [...el.querySelectorAll<HTMLElement>('.j-text')];
      const panels = [...el.querySelectorAll<HTMLElement>('.panel')];
      const stops = [...el.querySelectorAll<HTMLElement>('.rs')];
      const fill = el.querySelector<HTMLElement>('.rail-fill')!;
      const token = el.querySelector<HTMLElement>('.rail-token')!;
      const route = el.querySelector<SVGPathElement>('#route')!;
      const van = el.querySelector<SVGGElement>('#van')!;
      const rugClean = el.querySelector<HTMLElement>('.rug.clean')!;
      const wipe = el.querySelector<HTMLElement>('.wipe-line')!;
      const n = texts.length;
      const len = route.getTotalLength();
      let cur = 0;

      const setStage = (i: number) => {
        if (i === cur) return;
        cur = i;
        texts.forEach((t, k) => t.classList.toggle('on', k === i));
        panels.forEach((p, k) => p.classList.toggle('on', k === i));
        stops.forEach((s, k) => {
          s.classList.toggle('on', k === i);
          s.classList.toggle('done', k <= i);
        });
      };
      const placeVan = (t: number) => {
        const pt = route.getPointAtLength(len * t);
        van.setAttribute('transform', `translate(${pt.x} ${pt.y})`);
      };
      placeVan(0);

      const st = ScrollTrigger.create({
        trigger: el.querySelector('.j-scroll'),
        start: 'top top',
        end: 'bottom bottom',
        scrub: true,
        onUpdate: (self) => {
          const p = self.progress;
          const f = p * n;
          const i = Math.min(n - 1, Math.floor(f));
          const local = f - i;
          setStage(i);
          fill.style.width = `${92 * p}%`;
          token.style.left = `${4 + 92 * p}%`;
          if (i === 1) placeVan(Math.min(1, local * 1.15));
          if (i === 3) {
            const w = 100 - Math.min(100, local * 125);
            rugClean.style.clipPath = `inset(0 0 0 ${w}%)`;
            wipe.style.left = `${w}%`;
          }
        },
      });
      // Ketma-ket kartalardan qotirilgan ko'rinishga o'tishda o'tish animatsiyasi bo'lmasin.
      el.classList.add('pinned', 'no-anim');
      requestAnimationFrame(() => requestAnimationFrame(() => el.classList.remove('no-anim')));
      ScrollTrigger.refresh();
      cleanup = () => {
        st.kill();
        el.classList.remove('pinned');
      };
    })();
    return () => {
      killed = true;
      cleanup();
    };
  }, []);

  return (
    <section className="journey" id="yol" ref={root}>
      <div className="in j-head">
        <div className="eyebrow">{j.eyebrow}</div>
        <h2 style={{ marginTop: 14 }}>{j.title}</h2>
        <p>{j.text}</p>
      </div>
      <div className="j-scroll">
        <div className="j-stick">
          <div className="in">
            <div className="j-stage">
              <div className="j-texts">
                {j.stages.map((s, i) => (
                  <article className={`j-text${i === 0 ? ' on' : ''}`} key={s.step}>
                    <div className="step">{s.step}</div>
                    <h3>{s.title}</h3>
                    <p>{s.text}</p>
                    <ul>
                      {s.points.map((pt) => (
                        <li key={pt}>{pt}</li>
                      ))}
                    </ul>
                  </article>
                ))}
              </div>

              <div className="j-panels" aria-hidden="true">
                <div className="panel on">
                  <div className="panel-bar"><i /><i /><i /><span>{j.chat.channel}</span></div>
                  <div className="chat">
                    <div className="bub c"><small>{j.chat.customer} · {j.chat.time}</small>{j.chat.q}</div>
                    <div className="bub a"><small>{j.chat.aiName}</small>{j.chat.ai}</div>
                    <div className="bub c">{j.chat.reply}</div>
                    <div className="typing"><i /><i /><i /></div>
                    <div className="lead-card"><span className="ic">📥</span><div><b>{j.chat.leadTitle}</b>{j.chat.leadText}</div></div>
                  </div>
                </div>

                <div className="panel">
                  <div className="panel-bar"><i /><i /><i /><span>{j.map.title}</span></div>
                  <div className="map">
                    <svg viewBox="0 0 400 300" preserveAspectRatio="xMidYMid slice">
                      <rect width="400" height="300" fill="#033237" />
                      <g stroke="#0b5158" strokeWidth="10" fill="none" strokeLinecap="round">
                        <path d="M-10 70 H410" /><path d="M-10 170 H410" /><path d="M-10 250 H410" />
                        <path d="M70 -10 V310" /><path d="M190 -10 V310" /><path d="M320 -10 V310" />
                      </g>
                      <g stroke="#0e636b" strokeWidth="4" fill="none"><path d="M-10 120 H410" /><path d="M130 -10 V310" /><path d="M260 -10 V310" /></g>
                      <path id="route" d="M70 250 V170 H190 V70 H320" stroke="#14d34b" strokeWidth="5" fill="none" strokeDasharray="10 9" strokeLinecap="round" />
                      <circle cx="70" cy="250" r="9" fill="#e9fbf3" />
                      <circle cx="190" cy="170" r="11" fill="#14d34b" /><text x="190" y="174" fontSize="11" textAnchor="middle" fontWeight="800" fill="#002a30">1</text>
                      <circle cx="320" cy="70" r="11" fill="#14d34b" /><text x="320" y="74" fontSize="11" textAnchor="middle" fontWeight="800" fill="#002a30">2</text>
                      <g id="van" transform="translate(70 250)"><circle r="12" fill="#e9fbf3" /><path d="M-6 -2 h7 l3 3 v4 h-10z" fill="#002a30" /></g>
                    </svg>
                    <div className="eta"><div><b>{j.map.who}</b><br />{j.map.eta}</div><span className="ok">{j.map.ok}</span></div>
                  </div>
                </div>

                <div className="panel">
                  <div className="panel-bar"><i /><i /><i /><span>{j.scan.title}</span></div>
                  <div className="scan">
                    <div className="label">
                      <div className="brandrow"><span>{j.scan.brand}</span><span>{j.scan.intake}</span></div>
                      <div className="mid">
                        <QrGrid seed={7} />
                        <div><div className="no">{NO}152</div><div className="meta">{j.scan.customer}<br />{j.scan.phone}<br />{j.scan.date}</div></div>
                      </div>
                      <div className="foot">{j.scan.item}</div>
                      <div className="scanline" />
                    </div>
                    <div className="scan-res">
                      <div className="found"><small>{j.scan.scanned}</small><b>{NO}152</b>{j.scan.item}</div>
                      <div className="yes">{j.scan.yes}</div>
                      <div className="no-btn">{j.scan.no}</div>
                    </div>
                  </div>
                </div>

                <div className="panel">
                  <div className="panel-bar"><i /><i /><i /><span>{j.wash.title}</span></div>
                  <div className="wash">
                    <div className="rugbox">
                      <div className="rug dirty" /><div className="rug clean" /><div className="wipe-line" />
                      <span className="tg" style={{ left: 10 }}>{j.wash.before}</span>
                      <span className="tg" style={{ right: 10 }}>{j.wash.after}</span>
                    </div>
                    <div className="wash-meta">{j.wash.chips.map((c) => <span className="chip" key={c}>{c}</span>)}</div>
                  </div>
                </div>

                <div className="panel">
                  <div className="panel-bar"><i /><i /><i /><span>{j.rack.title}</span></div>
                  <div className="racks">
                    <div className="rack-grid">
                      {RACK.map((row, r) => (
                        <div key={r} style={{ display: 'contents' }}>
                          <div className="rl">{'ABC'[r]}</div>
                          {row.map((s) => (
                            <div key={s.code} className={`slot${s.me ? ' me' : s.n ? ' full' : ''}`}>
                              {s.code}
                              <b>{s.me ? `${NO}152` : s.n ? j.rack.count.replace('{n}', String(s.n)) : '—'}</b>
                            </div>
                          ))}
                        </div>
                      ))}
                    </div>
                    <div className="eta" style={{ position: 'static' }}><div><b>{j.rack.here}</b><br />{j.rack.when}</div><span className="ok">{j.rack.ready}</span></div>
                  </div>
                </div>

                <div className="panel">
                  <div className="panel-bar"><i /><i /><i /><span>{j.pay.title}</span></div>
                  <div className="pay">
                    <div className="receipt">
                      <h6><span>{NO}152</span><span>{j.pay.items}</span></h6>
                      <div className="rrow"><span>{j.pay.line}<small>{j.pay.lineHint}</small></span><b className="num">270 000</b></div>
                      <div className="rrow"><span>{j.pay.discount}</span><b className="num">−13 500</b></div>
                      <div className="rrow"><span>{j.pay.paid}</span><b className="num">50 000</b></div>
                      <div className="rtot"><span>{j.pay.due}</span><span className="num">206 500</span></div>
                    </div>
                    <div className="pay-side">
                      <div className="clickqr">{j.pay.click}<QrGrid seed={31} /></div>
                      <div className="done">{j.pay.delivered}</div>
                      <div className="stars" aria-label={j.pay.stars}>★★★★★</div>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <div className="rail" aria-hidden="true">
              <div className="rail-line" />
              <div className="rail-fill" />
              <div className="rail-stops">
                {j.stages.map((s, i) => (
                  <div className={`rs${i === 0 ? ' on done' : ''}`} key={s.rail}>
                    <b />
                    <span>{s.rail}</span>
                  </div>
                ))}
              </div>
              <div className="rail-token">{NO}152</div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
