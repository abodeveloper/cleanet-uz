import type { HomeContent } from '@/content/home';
import { MARK_PATH } from '../Logo';

/**
 * Bosh sahifadagi chizilgan maketlar (haqiqiy skrinshot EMAS — foydalanuvchi
 * qarori). Hamma yozuv tildan keladi, maket faqat shaklni chizadi.
 */
type M = HomeContent['mocks'];
type AM = HomeContent['aiMocks'];

const Mark = ({ size = 16 }: { size?: number }) => (
  <svg width={size} height={Math.round(size * 1.22)} viewBox="3 1.4 18 22" aria-hidden="true">
    <path fill="#14d34b" fillRule="evenodd" d={MARK_PATH} />
  </svg>
);

const Dot = ({ tone }: { tone: 'crit' | 'warn' | 'ok' }) => <span className={`k-dot k-dot-${tone}`} />;

/* ── 1. Birinchi ekran ── */
export function HeroDash({ d, phone }: { d: HomeContent['hero']['dash']; phone: HomeContent['hero']['phone'] }) {
  return (
    <div className="k-hero-mock">
      <div className="k-mock k-dash">
        <aside>
          <div className="k-dash-brand"><Mark /> <b>Cleanet</b></div>
          {d.menu.map((m, i) => (
            <div key={m} className={i === 1 ? 'on' : undefined}>{m}</div>
          ))}
        </aside>
        <div className="k-dash-main">
          <div><b className="k-dash-title">{d.title}</b><p className="k-tiny">{d.period}</p></div>
          <div className="k-card k-dash-verdict">
            <b>{d.verdict}</b>
            {d.problems.map((p) => (
              <div className="k-prob" key={p.title}>
                <Dot tone={p.tone} />
                <div><p>{p.title}</p><span className="k-tiny">{p.meta}</span></div>
                <span className="k-chip k-mute">{p.page}</span>
              </div>
            ))}
          </div>
          <div className="k-metrics">
            {d.metrics.map((m) => (
              <div className="k-card" key={m.label}>
                <span className="k-tiny">{m.label}</span>
                <b className="k-num">{m.value}</b>
                <span className={`k-chip ${m.good ? 'k-ok' : 'k-crit'}`}>{m.change}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
      <div className="k-phone k-hero-phone" aria-hidden="true">
        <div className="k-screen k-tg">
          <div className="k-tg-head"><span className="k-tg-ava"><Mark size={13} /></span><div><b>Cleanet</b><p className="k-tiny">{phone.bot}</p></div></div>
          <div className="k-tg-body">
            <span className="k-tg-day">{phone.today}</span>
            <div className="k-tg-msg">
              <b>{phone.title}</b>
              {phone.lines.map((l, i) => (
                <p key={l}><Dot tone={i === 0 ? 'crit' : 'warn'} />{l}</p>
              ))}
              <span className="k-tiny k-tg-time">{phone.time}</span>
            </div>
            <div className="k-tg-btn">{phone.ask}</div>
            <div className="k-tg-btn">{phone.open}</div>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ── AI ── */
export function ForecastMock({ m }: { m: AM['forecast'] }) {
  return (
    <div className="k-mock k-pad">
      <div className="k-between">
        <div><span className="k-tiny">{m.caption}</span><b className="k-big k-num">{m.value}</b></div>
        <span className="k-chip k-ok">{m.next}</span>
      </div>
      <svg width="100%" height="170" viewBox="0 0 560 170" preserveAspectRatio="none" aria-hidden="true">
        <path d="M0 120 L40 112 L80 118 L120 100 L160 106 L200 92 L240 98 L280 80 L320 88 L360 72 L400 78" stroke="#a9b8b5" strokeWidth="2" fill="none" strokeDasharray="5 5" />
        <path d="M0 112 L40 100 L80 108 L120 86 L160 92 L200 74 L240 82 L280 62 L320 70 L360 54 L400 60" stroke="#14d34b" strokeWidth="3" fill="none" />
        <path d="M400 52 L440 40 L480 44 L520 30 L560 34 L560 78 L520 76 L480 86 L440 82 L400 68Z" fill="#14d34b" opacity=".14" />
        <path d="M400 60 L440 61 L480 65 L520 53 L560 56" stroke="#14d34b" strokeWidth="3" fill="none" strokeDasharray="7 6" />
        <line x1="400" y1="10" x2="400" y2="160" stroke="#d6e0dd" strokeDasharray="3 4" />
      </svg>
      <div className="k-grid3">
        {m.cards.map((c) => (
          <div className="k-card k-cell" key={c.label}><span className="k-tiny">{c.label}</span><b>{c.value}</b></div>
        ))}
      </div>
    </div>
  );
}

export function SellerMock({ m }: { m: AM['seller'] }) {
  return (
    <div className="k-seller">
      <div className="k-phone">
        <div className="k-screen k-chat">
          <div className="k-chat-head"><span className="k-ava">GS</span><div><b>{m.shop}</b><p className="k-tiny">{m.status}</p></div></div>
          <div className="k-chat-body">
            {m.msgs.map((x) => <div key={x.text} className={x.me ? 'k-out' : 'k-in'}>{x.text}</div>)}
            <div className="k-chat-card">
              <b>{m.cardTitle}</b>
              <span className="k-tiny">{m.cardText}</span>
              <span className="k-chat-send">{m.send}</span>
            </div>
          </div>
        </div>
      </div>
      <div className="k-side-notes">
        {m.notes.map((n) => <div className="k-card k-note" key={n.title}><span className="k-tiny">{n.meta}</span><b>{n.title}</b></div>)}
      </div>
    </div>
  );
}

export function AssistantMock({ m }: { m: AM['assistant'] }) {
  const bars = [80, 48, 52, 76, 70, 84, 64];
  return (
    <div className="k-mock k-pad">
      <div className="k-row-c"><svg width="18" height="18" viewBox="0 0 24 24" fill="#14d34b" aria-hidden="true"><path d="M12 2l2.2 6.3L20.5 10.5l-6.3 2.2L12 19l-2.2-6.3L3.5 10.5l6.3-2.2z" /></svg><b>{m.title}</b></div>
      <div className="k-out k-out-wide">{m.q}</div>
      <p className="k-answer">{m.a}</p>
      <div className="k-card k-chart">
        <span className="k-tiny">{m.chart}</span>
        <div className="k-bars" aria-hidden="true">
          {bars.map((h, i) => <span key={i} style={{ height: `${h}%` }} className={i === 1 || i === 2 ? 'warn' : undefined} />)}
        </div>
        <div className="k-days">{m.days.map((d) => <span key={d}>{d}</span>)}</div>
      </div>
      <div className="k-chips">{m.chips.map((c) => <span className="k-chip k-mute k-chip-lg" key={c}>{c}</span>)}</div>
    </div>
  );
}

export function InboxMock({ m }: { m: AM['inbox'] }) {
  return (
    <div className="k-mock k-inbox">
      <div className="k-inbox-list">
        <b>{m.title}</b>
        <span className="k-chip k-crit">{m.waiting}</span>
        {m.items.map((it, i) => (
          <div key={it.name} className={i === 0 ? 'on' : undefined}><b>{it.name}</b><span className="k-tiny">{it.meta}</span></div>
        ))}
      </div>
      <div className="k-inbox-chat">
        <div className="k-between"><b>{m.items[0].name}</b><span className="k-chip k-info">{m.ad}</span></div>
        {m.msgs.map((x) => <div key={x.text} className={x.me ? 'k-out' : 'k-in'}>{x.text}</div>)}
        <div className="k-card k-inbox-foot">
          <div><b>{m.foot}</b><span className="k-tiny">{m.footHint}</span></div>
          <span className="k-btn k-btn-p k-btn-sm">{m.action}</span>
        </div>
      </div>
    </div>
  );
}

/* ── Platforma ── */
export function OrderMock({ m }: { m: M['order'] }) {
  return (
    <div className="k-order">
      <div className="k-mock k-pad">
        <div className="k-between"><div><b className="k-h-mock">{m.title}</b><span className="k-tiny">{m.customer}</span></div><span className="k-chip k-info">{m.status}</span></div>
        <div className="k-steps">
          {m.steps.map((s, i) => (
            <span key={s} className="k-steps-i">
              {i > 0 && <span className={`k-steps-line${i < 2 ? ' on' : ''}`} />}
              <span className={`k-chip ${i < 2 ? 'k-ok' : 'k-mute'}`}>{s}</span>
            </span>
          ))}
        </div>
        <div className="k-card k-table">
          {m.items.map((it, i) => (
            <div className="k-tr k-tr-3" key={i}><span><b>{it.name}</b> · {it.size}</span><span className="k-tiny k-num">{it.qty}</span><span className={`k-chip k-${it.tone}`}>{it.status}</span></div>
          ))}
        </div>
        <div className="k-grid2">
          <div className="k-card k-cell"><span className="k-tiny">{m.ready}</span><b>{m.readyValue}</b></div>
          <div className="k-card k-cell"><span className="k-tiny">{m.rack}</span><b>{m.rackValue}</b></div>
        </div>
      </div>
      <div className="k-label" aria-hidden="true">
        <div className="k-between"><b>{m.label.brand}</b><b className="k-num">2/3</b></div>
        <div className="k-row-c">
          <svg width="66" height="66" viewBox="0 0 21 21"><rect width="21" height="21" fill="#fff" /><path d="M1 1h7v7H1zM13 1h7v7h-7zM1 13h7v7H1z" fill="none" stroke="#0b1f22" strokeWidth="1.4" /><path d="M3 3h3v3H3zM15 3h3v3h-3zM3 15h3v3H3zM10 1h2v2h-2zM10 5h2v4h-2zM13 10h3v2h-3zM10 13h2v2h-2zM14 14h2v2h-2zM17 12h3v2h-3zM12 17h3v3h-3zM17 16h2v4h-2zM1 10h3v2H1zM6 10h2v2H6z" fill="#0b1f22" /></svg>
          <div><b className="k-num k-label-no">№ 152</b><span>{m.label.customer}</span></div>
        </div>
        <div className="k-label-item"><b>{m.label.item}</b><br />{m.label.calc}</div>
        <div className="k-label-sum"><span>{m.label.sum}</span><b className="k-num">{m.label.sumValue}</b></div>
      </div>
    </div>
  );
}

export function RouteMock({ m }: { m: M['route'] }) {
  return (
    <div className="k-center">
      <div className="k-phone k-phone-wide">
        <div className="k-screen k-route">
          <div className="k-route-head"><b>{m.title}</b><span className="k-tiny">{m.sub}</span></div>
          <div className="k-route-list">
            <div className="k-route-first">
              <div className="k-row-c"><b className="k-n on">1</b><div><b>{m.first.title}</b><span className="k-tiny">{m.first.meta}</span></div></div>
              <p>{m.first.eta}</p>
              <span className="k-chip k-ok">{m.first.ok}</span>
              <span className="k-route-go">{m.first.action}</span>
            </div>
            {m.rest.map((r) => (
              <div key={r.n} className={`k-route-item${r.late ? ' late' : ''}`}><b className="k-n">{r.n}</b><div><b>{r.title}</b><span className="k-tiny">{r.meta}</span></div></div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

export function MapMock({ m }: { m: M['map'] }) {
  return (
    <div className="k-mock k-map">
      <svg width="100%" height="100%" viewBox="0 0 620 460" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        <rect width="620" height="460" fill="#eef3f0" />
        <path d="M0 100 H620 M0 250 H620 M0 380 H620 M110 0 V460 M280 0 V460 M460 0 V460" stroke="#fff" strokeWidth="16" />
        <path d="M0 175 H620 M0 315 H620 M195 0 V460 M370 0 V460 M540 0 V460" stroke="#fff" strokeWidth="7" />
        <rect x="300" y="270" width="60" height="90" rx="6" fill="#dbe9df" /><rect x="130" y="120" width="50" height="40" rx="6" fill="#dbe9df" /><rect x="480" y="120" width="40" height="110" rx="6" fill="#dbe9df" />
        <path d="M110 380 V250 H280 V175 H460 V100" stroke="#fff" strokeWidth="9" fill="none" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M110 380 V250 H280" stroke="#14d34b" strokeWidth="5" fill="none" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M280 250 V175 H370" stroke="#f5a524" strokeWidth="5" fill="none" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M370 175 H460 V100" stroke="#e5484d" strokeWidth="5" fill="none" strokeLinecap="round" strokeLinejoin="round" />
        <circle cx="110" cy="380" r="11" fill="#0b1f22" /><text x="110" y="384" fontSize="11" textAnchor="middle" fontWeight="800" fill="#fff">A</text>
        <circle cx="280" cy="250" r="11" fill="#fff" stroke="#647779" strokeWidth="2" /><text x="280" y="254" fontSize="10" textAnchor="middle" fontWeight="800" fill="#3d5154">P</text>
        <circle cx="460" cy="100" r="18" fill="#14d34b" /><path d="M460 90 L467 108 L460 104 L453 108Z" fill="#03270c" />
      </svg>
      <div className="k-card k-map-car">
        <div className="k-between"><b>{m.car}</b><span className="k-chip k-ok"><Dot tone="ok" />{m.moving}</span></div>
        <b className="k-map-street">{m.street}</b><span className="k-tiny">{m.area}</span>
        <span className="k-tiny">{m.driver}</span>
      </div>
      <div className="k-card k-map-alert"><b>{m.alert}</b><span className="k-tiny">{m.alertText}</span></div>
    </div>
  );
}

export function CustomersMock({ m }: { m: M['customers'] }) {
  const tones = ['k-mute', 'k-info', 'k-ok', 'k-warn'];
  return (
    <div className="k-mock">
      <div className="k-pad k-pad-b0"><b>{m.title}</b><div className="k-chips">{m.chips.map((c, i) => <span key={c} className={`k-chip ${tones[i]}`}>{c}</span>)}</div></div>
      {m.rows.map((r) => (
        <div className="k-tr k-tr-cust" key={r.name}><b>{r.name}</b><span className="k-tiny">{r.meta}</span><span className={`k-chip k-${r.tone}`}>{r.stage}</span></div>
      ))}
      <div className="k-foot k-between"><span><b>{m.ad}</b></span><span className="k-chip k-mute">{m.adCost}</span></div>
    </div>
  );
}

export function CabinetMock({ m }: { m: M['cabinet'] }) {
  return (
    <div className="k-seller">
      <div className="k-phone">
        <div className="k-screen k-cab">
          <div className="k-cab-top"><span>{m.shop}</span><b>{m.hello}</b></div>
          <div className="k-cab-ring">
            <svg width="60" height="60" viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="26" fill="none" stroke="#e6edeb" strokeWidth="7" /><circle cx="32" cy="32" r="26" fill="none" stroke="#14d34b" strokeWidth="7" strokeDasharray="98 164" strokeLinecap="round" transform="rotate(-90 32 32)" /></svg>
            <div><span className="k-tiny">{m.order}</span><b>{m.status}</b><span className="k-tiny">{m.ready}</span></div>
          </div>
          <div className="k-cab-body">
            <div className="k-cab-due"><span>{m.due}</span><b className="k-num">{m.dueValue}</b></div>
            <span className="k-cab-pay">{m.pay}</span>
            <div className="k-cab-works"><span /><span /></div>
            <span className="k-tiny">{m.works}</span>
          </div>
        </div>
      </div>
      <div className="k-side-notes">
        {m.notes.map((n) => <div className="k-card k-note" key={n.title}><span className="k-tiny">{n.meta}</span><b>{n.title}</b>{n.text && <span className="k-tiny">{n.text}</span>}</div>)}
        <div className="k-card k-note"><span className="k-tiny">{m.rating}</span><b className="k-stars">★★★★★</b></div>
      </div>
    </div>
  );
}

export function CashMock({ m }: { m: M['cash'] }) {
  return (
    <div className="k-mock k-pad">
      <div><span className="k-tiny">{m.total}</span><b className="k-huge k-num">{m.totalValue}</b></div>
      <div className="k-grid2">
        {m.places.map((p) => (
          <div className={`k-card k-cell${p.warn ? ' k-cell-warn' : ''}`} key={p.name}>
            <span className="k-tiny">{p.name}</span><b className="k-num k-mid">{p.value}</b>
            {p.note && <span className={`k-chip ${p.warn ? 'k-warn' : 'k-mute'}`}>{p.note}</span>}
          </div>
        ))}
      </div>
      <div className="k-card k-cell-bad k-between">
        <div><b>{m.day}</b><span className="k-tiny">{m.dayText}</span></div>
        <span className="k-chip k-crit">{m.dayStatus}</span>
      </div>
    </div>
  );
}

export function TeamMock({ m }: { m: M['team'] }) {
  return (
    <div className="k-stack">
      <div className="k-mock">
        <div className="k-pad k-between"><b>{m.title}</b><span className="k-chip k-ok">{m.came}</span></div>
        {m.rows.map((r) => (
          <div className={`k-tr k-tr-team${r.late ? ' late' : ''}`} key={r.name}>
            <b>{r.name}</b><span className="k-chip k-mute">{r.role}</span><span className="k-num">{r.time}</span>
            {r.late ? <span className="k-chip k-warn">{r.late}</span> : <span className="k-tiny">{r.via}</span>}
          </div>
        ))}
      </div>
      <div className="k-card k-pay k-between"><div><span className="k-tiny">{m.pay}</span><b>{m.payValue}</b></div><span className="k-chip k-ok">{m.payStatus}</span></div>
    </div>
  );
}

export function AuditMock({ m }: { m: M['audit'] }) {
  return (
    <div className="k-mock">
      <div className="k-pad"><b>{m.title}</b></div>
      {m.rows.map((r) => (
        <div className="k-tr k-tr-audit" key={r.time}><span className="k-tiny k-num">{r.time}</span><span><b>{r.who}</b> · {r.what}{r.hint && <span className="k-tiny"> · {r.hint}</span>}</span></div>
      ))}
      <div className="k-foot k-row-c"><Dot tone="ok" /><span>{m.ready}</span></div>
    </div>
  );
}
