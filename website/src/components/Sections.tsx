import {
  Banknote,
  ClipboardList,
  LineChart,
  MapPin,
  MessageCircle,
  QrCode,
  ScanFace,
  ShieldCheck,
  Sparkles,
  Truck,
  Users,
  Wallet,
  type LucideIcon,
} from 'lucide-react';
import Link from 'next/link';
import type { Dict } from '@/content';
import type { ModuleIcon } from '@/content/types';

const MODULE_ICON: Record<ModuleIcon, LucideIcon> = {
  orders: ClipboardList,
  requests: MessageCircle,
  logistics: Truck,
  gps: MapPin,
  qr: QrCode,
  cash: Wallet,
  payroll: Banknote,
  attendance: ScanFace,
  insights: LineChart,
  ai: Sparkles,
  customers: Users,
  control: ShieldCheck,
};

export function Pain({ dict }: { dict: Dict }) {
  const p = dict.pain;
  return (
    <section className="pain">
      <div className="in">
        <div className="eyebrow">{p.eyebrow}</div>
        <h2 style={{ marginTop: 14 }}>{p.title}</h2>
        <div className="pain-grid">
          {p.items.map((it) => (
            <div className="pain-card reveal" key={it.title}>
              <span className="old">{it.old}</span>
              <h3 className="q">{it.title}</h3>
              <p>{it.text}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function Sparkline({ good }: { good: boolean }) {
  const d = good ? 'M0 24 L15 20 L30 22 L45 14 L60 16 L75 8 L100 5' : 'M0 8 L20 9 L40 7 L60 12 L80 14 L100 13';
  return (
    <svg viewBox="0 0 100 30" preserveAspectRatio="none" aria-hidden="true">
      <path d={d} stroke={good ? '#14d34b' : '#e5484d'} strokeWidth="2.2" fill="none" />
    </svg>
  );
}

export function Owner({ dict }: { dict: Dict }) {
  const o = dict.owner;
  return (
    <section className="light band" id="rahbar">
      <div className="in">
        <div className="eyebrow">{o.eyebrow}</div>
        <h2>{o.title}</h2>
        <p className="lead">{o.lead}</p>
        <div className="owner-grid">
          <div className="lcard reveal">
            <div className="verdict">
              <span className="vi">!</span>
              <div>
                <h4>{o.verdict}</h4>
                <p className="s">{o.verdictHint}</p>
              </div>
            </div>
            {o.problems.map((pr) => (
              <div className="prob" key={pr.title}>
                <span className="pd" style={{ background: pr.tone === 'crit' ? '#e5484d' : '#f5b546' }} />
                <div>
                  <b>{pr.title}</b>
                  <small>{pr.meta}</small>
                </div>
                <span className="go">{pr.action}</span>
              </div>
            ))}
            <div className="metrics">
              {o.metrics.map((m) => (
                <div className="metric" key={m.label}>
                  <small>{m.label}</small>
                  <b className="num">{m.value}</b>
                  <span className={`ch ${m.good ? 'up' : 'dn'}`}>{m.change}</span>
                  <Sparkline good={m.good} />
                </div>
              ))}
            </div>
          </div>
          <div className="lcard ai reveal">
            <div>
              <h4>{o.ai.title}</h4>
              <p className="s">{o.ai.hint}</p>
            </div>
            <div className="q">{o.ai.q}</div>
            <div className="stage">{o.ai.stages.map((s) => <span key={s}>{s}</span>)}</div>
            <div className="a">
              {o.ai.answer}
              <ol>{o.ai.reasons.map((r) => <li key={r}>{r}</li>)}</ol>
            </div>
          </div>
        </div>

        <div className="split" style={{ marginTop: 110 }}>
          <div>
            <div className="eyebrow">{o.cash.eyebrow}</div>
            <h2>{o.cash.title}</h2>
            <p className="lead">{o.cash.lead}</p>
          </div>
          <div className="cash" style={{ marginTop: 0, gridTemplateColumns: 'repeat(2,minmax(0,1fr))' }}>
            {o.cash.places.map((pl) => (
              <div className={`lcard reveal${pl.warn ? ' warnc' : ''}`} key={pl.name}>
                <small>{pl.name}</small>
                <b className="num">{pl.amount}</b>
                <small>{pl.note}</small>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

export function Modules({ dict }: { dict: Dict }) {
  const m = dict.modules;
  const s = dict.steps;
  return (
    <section className="light band" id="imkoniyatlar" style={{ paddingTop: 0 }}>
      <div className="in">
        <div className="eyebrow">{m.eyebrow}</div>
        <h2>{m.title}</h2>
        <div className="mods">
          {m.items.map((it) => {
            const Icon = MODULE_ICON[it.icon];
            return (
              <div className="mod reveal" key={it.title}>
                <span className="mi"><Icon aria-hidden="true" /></span>
                <h3 style={{ fontSize: 16 }}>{it.title}</h3>
                <p>{it.text}</p>
                {it.href && <Link className="more" href={it.href}>{m.more} →</Link>}
              </div>
            );
          })}
        </div>

        <div style={{ marginTop: 110 }}>
          <div className="eyebrow">{s.eyebrow}</div>
          <h2>{s.title}</h2>
          <div className="steps">
            {s.items.map((st, i) => (
              <div className="stp reveal" key={st.n}>
                <div className="n">{st.n}</div>
                <h4>{st.title}</h4>
                <p>{st.text}</p>
                {i === s.items.length - 1 && (
                  <div className="ready">
                    {s.ready.map((r) => (
                      <div key={r.label}>
                        <span>{r.label}</span>
                        <span className={r.ok ? 'ok' : 'todo'}>{r.ok ? s.okText : s.todoText}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* Mijoz fikri bloki (`dict.quote`) haqiqiy fikr bo'lguncha chizilmaydi. */}
      </div>
    </section>
  );
}

export function PricingFaq({ dict }: { dict: Dict }) {
  const p = dict.pricing;
  const f = dict.faq;
  return (
    <section className="light band" id="narx" style={{ paddingTop: 0 }}>
      <div className="in">
        <div className="eyebrow">{p.eyebrow}</div>
        <h2>{p.title}</h2>
        <p className="lead">{p.lead}</p>
        <div className="price">
          <div className="lcard main reveal">
            <h3 style={{ fontSize: 18 }}>{p.mainTitle}</h3>
            <p className="s">{p.mainHint}</p>
            <ul>{p.main.map((x) => <li key={x}>{x}</li>)}</ul>
            <a className="btn btn-primary" href="#demo" style={{ marginTop: 22 }}>{p.cta}</a>
          </div>
          <div className="lcard reveal">
            <h3 style={{ fontSize: 18 }}>{p.extraTitle}</h3>
            <p className="s">{p.extraHint}</p>
            <ul>{p.extra.map((x) => <li key={x}>{x}</li>)}</ul>
          </div>
        </div>

        <div id="savollar" style={{ marginTop: 110 }}>
          <div className="eyebrow">{f.eyebrow}</div>
          <h2>{f.title}</h2>
          <div className="faq">
            {f.items.map((it, i) => (
              <details key={it.q} open={i === 0}>
                <summary>{it.q}</summary>
                <p>{it.a}</p>
              </details>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
