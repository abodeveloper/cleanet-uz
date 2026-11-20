import { Fragment } from 'react';
import type { Dict } from '@/content';

const NO = '№ ';

/** Sarlavhani so'zlarga bo'ladi — GSAP har so'zni pastdan chiqaradi. Matn serverda to'liq, JS'siz ham o'qiladi. */
function Words({ text, accent }: { text: string; accent?: boolean }) {
  return (
    <>
      {text
        .split(/\s+/)
        .filter(Boolean)
        .map((w, i) => (
          <Fragment key={`${w}-${i}`}>
            <span className="w">
              <span>{accent ? <em>{w}</em> : w}</span>
            </span>{' '}
          </Fragment>
        ))}
    </>
  );
}

export function Hero({ dict }: { dict: Dict }) {
  const h = dict.hero;
  const b = h.board;
  return (
    <section className="hero">
      <div className="glow" />
      <div className="grid-bg" />
      <div className="in">
        <div>
          <span className="pill">
            <b>{h.badgeTag}</b> {h.badge}
          </span>
          <h1 id="h1">
            <Words text={h.titleBefore} />
            <Words text={h.titleAccent} accent />
            <Words text={h.titleAfter} />
          </h1>
          <p className="sub">{h.sub}</p>
          <div className="ctas">
            <a className="btn btn-primary" href="#demo">
              {h.ctaPrimary} →
            </a>
            <a className="btn btn-ghost" href="#yol">
              {h.ctaSecondary}
            </a>
          </div>
          <div className="facts">
            {h.facts.map((f) => (
              <span key={f.value}>
                <b className="num">{f.value}</b>
                {f.label}
              </span>
            ))}
          </div>
        </div>

        <div className="board reveal" aria-hidden="true">
          <div className="board-top">
            <span className="live">
              <span className="dot" /> {b.live}
            </span>
            <span className="num">{b.summary}</span>
          </div>
          <div className="lanes" id="lanes">
            <div className="lane" data-m="Instagram · AI">
              <h5>{b.lanes[0]} <span className="num">3</span></h5>
              <div className="ticket">{NO}158<small>Instagram · AI</small></div>
              <div className="ticket">{NO}157<small>Telegram bot</small></div>
            </div>
            <div className="lane" data-m="Bekzod · 14:20">
              <h5>{b.lanes[1]} <span className="num">4</span></h5>
              <div className="ticket urg" data-tag={b.urgent}>{NO}151<small>Bekzod · 14:20</small></div>
              <div className="ticket">{NO}153<small>Sardor · 15:00</small></div>
            </div>
            <div className="lane" data-m="3 × 4 = 12 m²">
              <h5>{b.lanes[2]} <span className="num">9</span></h5>
              <div className="ticket hot" id="mover">{NO}152<small>3 × 4 = 12 m²</small></div>
              <div className="ticket">{NO}149<small>5 kg</small></div>
            </div>
            <div className="lane" data-m="A2">
              <h5>{b.lanes[3]} <span className="num">6</span></h5>
              <div className="ticket">{NO}144<small>A2</small></div>
            </div>
            <div className="lane" data-m="★ 5">
              <h5>{b.lanes[4]} <span className="num">2</span></h5>
              <div className="ticket">{NO}140<small>★ 5</small></div>
            </div>
          </div>
          <div className="board-foot">
            <span className="chip"><span className="d" />{b.late}</span>
            <span className="chip">{b.cash}: <b className="num">4 200 000</b> {b.currency}</span>
          </div>
        </div>
      </div>
    </section>
  );
}
