import {
  ArrowRight,
  Banknote,
  Car,
  CircleCheck,
  Clock,
  MapPin,
  Navigation,
  PhoneMissed,
  QrCode,
  ScanLine,
  Send,
  Sparkles,
  TriangleAlert,
  Users,
} from 'lucide-react';
import type { HomeContent } from '@/content/home';
import { AppFrame, Mark } from './AppFrame';

/**
 * Ilova ekranlari — haqiqiy Cleanet sahifalarining tuzilishi va zichligi bilan
 * chizilgan (skrinshot emas). `s-anim` ichidagi `data-d` — paydo bo'lish navbati.
 */
type C = HomeContent;

const d = (n: number) => ({ style: { ['--d' as string]: `${n * 0.12}s` } });

/* ── Tahlil (birinchi ekran) ── */
export function InsightsScreen({ c }: { c: C }) {
  const h = c.hero.dash;
  return (
    <AppFrame active="insights">
      <div className="s-page-h">
        <span className="s-page-ico"><Sparkles size={16} /></span>
        <div><b>{h.title}</b><span>{h.period}</span></div>
        <span className="s-btn-ai"><Sparkles size={13} /> AI&apos;dan tahlil so&apos;rash</span>
      </div>
      <div className="s-panel">
        <div className="s-verdict"><span className="s-verdict-i"><TriangleAlert size={16} /></span><div><b>{h.verdict}</b><span>Tahlil har soatda yangilanadi</span></div></div>
        {h.problems.map((p, i) => (
          <div className="s-prob s-rise" key={p.title} {...d(i + 2)}>
            <i className={`s-dot ${p.tone}`} />
            <div><b>{p.title}</b><span className={`s-tag ${p.tone}`}>{p.meta.split(' · ')[0]}</span><span className="s-muted">{p.meta.split(' · ')[1]}</span></div>
            <span className="s-out-btn">{p.page} <ArrowRight size={12} /></span>
          </div>
        ))}
      </div>
      <div className="s-kpis">
        {h.metrics.map((m, i) => (
          <div className="s-kpi s-rise" key={m.label} {...d(i + 5)}>
            <span>{m.label}</span>
            <b className="s-count" data-to={m.value}>{m.value}</b>
            <em className={m.good ? 'good' : 'bad'}>{m.change}</em>
            <svg viewBox="0 0 100 24" preserveAspectRatio="none" className="s-spark"><path d={m.good ? 'M0 20 L15 16 L30 18 L45 11 L60 13 L75 7 L100 4' : 'M0 6 L15 8 L30 7 L45 12 L60 11 L75 16 L100 19'} /></svg>
          </div>
        ))}
      </div>
    </AppFrame>
  );
}

/* Telefon: ertalabki xabar */
export function MorningPhone({ c }: { c: C }) {
  const p = c.hero.phone;
  return (
    <div className="s-phone" aria-hidden="true">
      <div className="s-phone-in s-tg">
        <div className="s-tg-head"><span className="s-tg-ava"><Mark size={13} /></span><div><b>Cleanet</b><span>{p.bot}</span></div></div>
        <div className="s-tg-body">
          <span className="s-tg-day">{p.today}</span>
          <div className="s-tg-msg s-pop" {...d(8)}>
            <b>{p.title}</b>
            {p.lines.map((l, i) => <p key={l} className="s-rise" {...d(10 + i * 2)}><i className={`s-dot ${i === 0 ? 'crit' : 'warn'}`} />{l}</p>)}
            <span className="s-tg-time">{p.time}</span>
          </div>
          <div className="s-tg-btn s-rise" {...d(16)}>{p.ask}</div>
          <div className="s-tg-btn s-rise" {...d(17)}>{p.open}</div>
        </div>
      </div>
    </div>
  );
}

/* ── AI tayllari ── */
export function ForecastTile({ c }: { c: C }) {
  const m = c.aiMocks.forecast;
  return (
    <div className="s-tile-vis s-fore">
      <div className="s-fore-h"><div><span>{m.caption}</span><b>{m.value}</b></div><em>{m.next}</em></div>
      <svg viewBox="0 0 560 180" preserveAspectRatio="none" className="s-fore-svg">
        <defs><linearGradient id="fg" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="#14d34b" stopOpacity=".35" /><stop offset="1" stopColor="#14d34b" stopOpacity="0" /></linearGradient></defs>
        {[40, 80, 120, 160].map((y) => <line key={y} x1="0" x2="560" y1={y} y2={y} className="s-grid" />)}
        <path className="s-draw prev" d="M0 128 L40 120 L80 126 L120 108 L160 114 L200 100 L240 106 L280 88 L320 96 L360 80 L400 86" />
        <path className="s-area" d="M0 120 L40 108 L80 116 L120 94 L160 100 L200 82 L240 90 L280 70 L320 78 L360 62 L400 68 L400 180 L0 180Z" fill="url(#fg)" />
        <path className="s-draw main" d="M0 120 L40 108 L80 116 L120 94 L160 100 L200 82 L240 90 L280 70 L320 78 L360 62 L400 68" />
        <path className="s-band" d="M400 58 L440 44 L480 48 L520 32 L560 36 L560 84 L520 82 L480 92 L440 88 L400 76Z" />
        <path className="s-draw fc" d="M400 68 L440 66 L480 70 L520 57 L560 60" />
        <line x1="400" x2="400" y1="8" y2="172" className="s-today" />
      </svg>
      <div className="s-fore-cards">{m.cards.map((x, i) => <div key={x.label} className="s-rise" {...d(6 + i)}><span>{x.label}</span><b>{x.value}</b></div>)}</div>
    </div>
  );
}

export function SellerTile({ c }: { c: C }) {
  const m = c.aiMocks.seller;
  return (
    <div className="s-tile-vis s-seller">
      <div className="s-phone s-phone-sm">
        <div className="s-phone-in s-chat">
          <div className="s-chat-h"><span className="s-chat-ava">GS</span><div><b>{m.shop}</b><span>{m.status}</span></div></div>
          <div className="s-chat-b">
            {m.msgs.map((x, i) => (
              <div key={x.text} className={`${x.me ? 's-out' : 's-in'} s-pop`} {...d(2 + i * 4)}>{x.text}</div>
            ))}
            <div className="s-typing s-pop" {...d(18)}><i /><i /><i /></div>
            <div className="s-chat-card s-pop" {...d(20)}><b>{m.cardTitle}</b><span>{m.cardText}</span><em>{m.send}</em></div>
          </div>
        </div>
      </div>
    </div>
  );
}

export function AssistantTile({ c }: { c: C }) {
  const m = c.aiMocks.assistant;
  const bars = [80, 46, 50, 74, 70, 86, 62];
  return (
    <div className="s-tile-vis s-asst">
      <div className="s-out s-pop" {...d(1)}>{m.q}</div>
      <p className="s-asst-a s-rise" {...d(3)}>{m.a}</p>
      <div className="s-bars">
        {bars.map((h, i) => (
          <div key={i} className="s-bar"><span className={`s-grow${i === 1 || i === 2 ? ' warn' : ''}`} style={{ height: `${h}%`, ['--d' as string]: `${0.6 + i * 0.08}s` }} /><em>{m.days[i]}</em></div>
        ))}
      </div>
    </div>
  );
}

export function InboxTile({ c }: { c: C }) {
  const m = c.aiMocks.inbox;
  const icons = [Send, PhoneMissed, Send, Clock];
  return (
    <div className="s-tile-vis s-inbox">
      <span className="s-inbox-w">{m.waiting}</span>
      {m.items.map((it, i) => {
        const Icon = icons[i];
        return (
          <div key={it.name} className={`s-inbox-i s-slide${i === 0 ? ' on' : ''}`} {...d(2 + i * 2)}>
            <span className="s-inbox-ico"><Icon size={14} /></span>
            <div><b>{it.name}</b><span>{it.meta}</span></div>
          </div>
        );
      })}
    </div>
  );
}

/* ── Platforma ekranlari ── */
export function OrderScreen({ c }: { c: C }) {
  const m = c.mocks.order;
  return (
    <AppFrame active="orders">
      <div className="s-page-h"><div><b>{m.title}</b><span>{m.customer}</span></div><span className="s-tag info s-tag-lg">{m.status}</span></div>
      <div className="s-steps">
        {m.steps.map((s, i) => (
          <div key={s} className={`s-step${i < 2 ? ' done' : ''}${i === 1 ? ' now' : ''}`}><i>{i < 2 ? <CircleCheck size={13} /> : i + 1}</i><span>{s}</span></div>
        ))}
      </div>
      <div className="s-panel">
        <div className="s-th s-tr-o"><span>Buyum</span><span>O&apos;lcham</span><span>Holat</span><span>QR</span></div>
        {m.items.map((it, i) => (
          <div className="s-tr s-tr-o s-rise" key={i} {...d(2 + i)}><b>{it.name} · {it.size}</b><span>{it.qty}</span><span className={`s-tag ${it.tone}`}>{it.status}</span><span className="s-qr"><ScanLine size={14} /> {i < 2 ? 'Skanerlandi' : '—'}</span></div>
        ))}
      </div>
      <div className="s-cards2">
        <div className="s-mini"><span>{m.ready}</span><b>{m.readyValue}</b></div>
        <div className="s-mini"><span>{m.rack}</span><b>{m.rackValue}</b></div>
        <div className="s-mini"><span>Yuvuvchi</span><b>Sardor Aliyev</b></div>
      </div>
      <div className="s-label s-pop" {...d(6)}>
        <div className="s-label-h"><b>{m.label.brand}</b><b>2/3</b></div>
        <div className="s-label-m"><QrCode size={56} strokeWidth={1.4} /><div><b>№ 152</b><span>{m.label.customer}</span></div></div>
        <div className="s-label-i"><b>{m.label.item}</b><span>{m.label.calc}</span></div>
        <div className="s-label-s"><span>{m.label.sum}</span><b>{m.label.sumValue}</b></div>
      </div>
    </AppFrame>
  );
}

export function LogisticsScreen() {
  const rows = [
    { name: 'Bekzod Ergashev', sub: 'Yetkazish: 1 ta · Olib kelish: 2 ta', state: 'Mijozga ketyapti', meta: '#42 · 13,1 km · 18 daqiqa', tone: 'crit' },
    { name: 'Javohir Rahmonov', sub: 'Olib kelish: 1 ta', state: 'Sexga topshirdi — qabul kutilmoqda', meta: '#45 · 1 soat 10 daqiqadan beri', tone: 'warn' },
    { name: 'Sardor Nematov', sub: '2 ta bajardi · Labo', state: "Bo'sh — ishi yo'q", meta: 'Sexda', tone: 'ok' },
  ];
  return (
    <AppFrame active="logistics">
      <div className="s-page-h"><div><b>Logistika</b><span>Haydovchilar hozir nima qilyapti va nima joyida emas</span></div></div>
      <div className="s-alert s-rise" {...d(1)}><Users size={16} /><div><b>Haydovchi yetmayapti — yana 2 kishi kerak</b><span>Bugun 7 ta manzil qoldi · har biriga taxminan 30 daqiqa</span></div><em>Haydovchilarni chaqirish</em></div>
      <div className="s-panel">
        <div className="s-th s-tr-l"><span>Haydovchi</span><span>Hozir</span></div>
        {rows.map((r, i) => (
          <div className="s-tr s-tr-l s-rise" key={r.name} {...d(2 + i)}>
            <div className="s-person"><i>{r.name[0]}</i><div><b>{r.name}</b><span>{r.sub}</span></div></div>
            <div className="s-now"><i className={`s-dot ${r.tone}`} /><div><b>{r.state}</b><span>{r.meta}</span></div></div>
          </div>
        ))}
      </div>
    </AppFrame>
  );
}

export function MapScreen({ c }: { c: C }) {
  const m = c.mocks.map;
  return (
    <AppFrame active="logistics">
      <div className="s-map">
        <svg viewBox="0 0 620 400" preserveAspectRatio="xMidYMid slice">
          <rect width="620" height="400" fill="#e9f0ec" />
          <path d="M0 90 H620 M0 230 H620 M0 340 H620 M110 0 V400 M290 0 V400 M470 0 V400" stroke="#fff" strokeWidth="16" />
          <path d="M0 160 H620 M0 290 H620 M200 0 V400 M380 0 V400 M550 0 V400" stroke="#fff" strokeWidth="7" />
          <rect x="310" y="245" width="58" height="80" rx="6" fill="#d7e6dc" /><rect x="128" y="108" width="54" height="38" rx="6" fill="#d7e6dc" /><rect x="488" y="104" width="44" height="110" rx="6" fill="#d7e6dc" />
          <path className="s-draw route" d="M110 340 V230 H290 V160 H470 V90" />
          <circle cx="110" cy="340" r="10" fill="#0b1f22" /><circle cx="290" cy="230" r="9" fill="#fff" stroke="#647779" strokeWidth="2" />
          <g className="s-car"><circle cx="470" cy="90" r="17" fill="#14d34b" /><path d="M470 80 L477 98 L470 94 L463 98Z" fill="#03270c" /></g>
        </svg>
        <div className="s-map-card s-rise" {...d(3)}>
          <div className="s-map-card-h"><Car size={15} /><b>{m.car}</b><span className="s-tag ok">{m.moving}</span></div>
          <b className="s-map-st"><MapPin size={13} /> {m.street}</b><span>{m.area}</span><span>{m.driver}</span>
        </div>
        <div className="s-map-alert s-pop" {...d(8)}><Navigation size={14} /><div><b>{m.alert}</b><span>{m.alertText}</span></div></div>
      </div>
    </AppFrame>
  );
}

export function CustomersScreen({ c }: { c: C }) {
  const m = c.mocks.customers;
  const tones = ['mute', 'info', 'ok', 'warn'];
  return (
    <AppFrame active="customers">
      <div className="s-page-h"><div><b>{m.title}</b><span>Har qiziqqan odam bazada, bosqichi bilan</span></div></div>
      <div className="s-chips">{m.chips.map((x, i) => <span key={x} className={`s-tag ${tones[i]} s-tag-lg`}>{x}</span>)}</div>
      <div className="s-panel">
        {m.rows.map((r, i) => (
          <div className="s-tr s-tr-c s-rise" key={r.name} {...d(2 + i)}><div className="s-person"><i>{r.name[0]}</i><b>{r.name}</b></div><span>{r.meta}</span><span className={`s-tag ${r.tone}`}>{r.stage}</span></div>
        ))}
        <div className="s-foot"><b>{m.ad}</b><span className="s-tag mute">{m.adCost}</span></div>
      </div>
    </AppFrame>
  );
}

export function CabinetScreen({ c }: { c: C }) {
  const m = c.mocks.cabinet;
  return (
    <div className="s-cab-wrap">
      <div className="s-phone">
        <div className="s-phone-in s-cab">
          <div className="s-cab-top"><span>{m.shop}</span><b>{m.hello}</b></div>
          <div className="s-cab-ring">
            <svg width="62" height="62" viewBox="0 0 64 64"><circle cx="32" cy="32" r="26" fill="none" stroke="#e6edeb" strokeWidth="7" /><circle className="s-ring" cx="32" cy="32" r="26" fill="none" stroke="#14d34b" strokeWidth="7" strokeLinecap="round" transform="rotate(-90 32 32)" /></svg>
            <div><span>{m.order}</span><b>{m.status}</b><span>{m.ready}</span></div>
          </div>
          <div className="s-cab-b">
            <div className="s-cab-due"><span>{m.due}</span><b>{m.dueValue}</b></div>
            <span className="s-cab-pay">{m.pay}</span>
            <div className="s-cab-works"><span /><span /></div>
          </div>
        </div>
      </div>
      <div className="s-cab-notes">
        {m.notes.map((n, i) => <div className="s-cnote s-slide" key={n.title} {...d(3 + i * 3)}><span>{n.meta}</span><b>{n.title}</b>{n.text && <span>{n.text}</span>}</div>)}
        <div className="s-cnote s-slide" {...d(10)}><span>{m.rating}</span><b className="s-stars">★★★★★</b></div>
      </div>
    </div>
  );
}

export function CashScreen({ c }: { c: C }) {
  const m = c.mocks.cash;
  return (
    <AppFrame active="finance">
      <div className="s-page-h"><span className="s-page-ico"><Banknote size={16} /></span><div><b>Kassalar</b><span>Pul qayerda turibdi</span></div></div>
      <div className="s-hero-num s-rise" {...d(1)}><span>{m.total}</span><b>{m.totalValue}</b></div>
      <div className="s-cash">
        {m.places.map((p, i) => (
          <div className={`s-mini${p.warn ? ' warn' : ''} s-rise`} key={p.name} {...d(2 + i)}><span>{p.name}</span><b>{p.value}</b>{p.note && <em className={`s-tag ${p.warn ? 'warn' : 'mute'}`}>{p.note}</em>}</div>
        ))}
      </div>
      <div className="s-alert bad s-rise" {...d(7)}><TriangleAlert size={16} /><div><b>{m.day}</b><span>{m.dayText}</span></div><em>{m.dayStatus}</em></div>
    </AppFrame>
  );
}

export function TeamScreen({ c }: { c: C }) {
  const m = c.mocks.team;
  return (
    <AppFrame active="staff">
      <div className="s-page-h"><div><b>{m.title}</b><span>Yuz bilan belgilangan</span></div><span className="s-tag ok s-tag-lg">{m.came}</span></div>
      <div className="s-panel">
        {m.rows.map((r, i) => (
          <div className={`s-tr s-tr-t s-rise${r.late ? ' late' : ''}`} key={r.name} {...d(2 + i)}>
            <div className="s-person"><i>{r.name[0]}</i><b>{r.name}</b></div><span className="s-tag mute">{r.role}</span><b className="s-time">{r.time}</b>{r.late ? <span className="s-tag warn">{r.late}</span> : <span>{r.via}</span>}
          </div>
        ))}
      </div>
      <div className="s-alert good s-rise" {...d(7)}><CircleCheck size={16} /><div><b>{m.payValue}</b><span>{m.pay}</span></div><em>{m.payStatus}</em></div>
    </AppFrame>
  );
}

export function AuditScreen({ c }: { c: C }) {
  const m = c.mocks.audit;
  return (
    <AppFrame active="audit">
      <div className="s-page-h"><div><b>{m.title}</b><span>Kim, qachon, nimadan nimaga</span></div></div>
      <div className="s-panel s-timeline">
        {m.rows.map((r, i) => (
          <div className="s-tl s-rise" key={r.time} {...d(2 + i)}><span className="s-tl-t">{r.time}</span><i /><div><b>{r.who}</b><span>{r.what}</span>{r.hint && <em>{r.hint}</em>}</div></div>
        ))}
      </div>
      <div className="s-alert good s-rise" {...d(7)}><CircleCheck size={16} /><div><b>{m.ready}</b></div></div>
    </AppFrame>
  );
}
