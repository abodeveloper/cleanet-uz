import { useId, type ReactNode } from 'react';
import { cn } from '@/lib/utils';
import { isEvening, type EmptyDomain, type SceneName } from './scene-rules';

/**
 * Holat rasmlari — buyumlar hajmli (gradient, soya), xodimlar personaj.
 * Bitta to'plam: hammasi shu qismlardan yig'iladi (mashina, haydovchi,
 * yuvuvchi, sex, javon, gilam), shuning uchun uslub bir xil qoladi.
 * Qaysi holatda qaysi rasm — `scene-rules.ts`.
 *
 * Harakat `index.css` dagi `ill-*` sinflarida: tugagan holat bir marta
 * o'ynaydi, davom etayotgan jarayon sekin takrorlanadi, «kamroq harakat»
 * yoqilgan bo'lsa rasm harakatsiz. CSS transform ATRIBUTI bor elementga
 * berilmaydi (atributni bosib qo'yadi) — doim o'rami (`<g>`) harakatlanadi.
 */

const DROP =
  'M12 2.4C12 2.4 4.8 10.7 4.8 15.2C4.8 19.18 7.98 22.4 12 22.4C16.02 22.4 19.2 19.18 19.2 15.2C19.2 10.7 12 2.4 12 2.4ZM12 10.6L15.9 15.3L12 20L8.1 15.3Z';
const BLOB =
  'M40 112 C40 56 96 26 160 30 C232 34 278 76 272 128 C266 180 214 202 158 200 C96 198 40 170 40 112 Z';

type P = { u: (name: string) => string };

/** Gradientlar — har rasmda o'z id si bilan (bir sahifada bir nechta rasm bo'ladi). */
function Defs({ id }: { id: string }) {
  const k = (n: string) => `${id}${n}`;
  return (
    <defs>
      <linearGradient id={k('body')} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#ffffff" /><stop offset="1" stopColor="#d3e8e2" /></linearGradient>
      <linearGradient id={k('green')} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#3ee36e" /><stop offset="1" stopColor="#0fae3d" /></linearGradient>
      <linearGradient id={k('glass')} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#d6f3ff" /><stop offset="1" stopColor="#6cc0ea" /></linearGradient>
      <linearGradient id={k('rugO')} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#ffb877" /><stop offset="1" stopColor="#e2683a" /></linearGradient>
      <linearGradient id={k('rugB')} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#8fd0ff" /><stop offset="1" stopColor="#3a8fd6" /></linearGradient>
      <linearGradient id={k('rugP')} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#c7a6ff" /><stop offset="1" stopColor="#7c4fe0" /></linearGradient>
      <radialGradient id={k('tyre')} cx="40%" cy="35%" r="70%"><stop offset="0" stopColor="#2b5c63" /><stop offset="1" stopColor="#05262b" /></radialGradient>
      <linearGradient id={k('jacket')} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#2fe064" /><stop offset="1" stopColor="#0ea33c" /></linearGradient>
      <linearGradient id={k('jacketB')} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#5fb3f5" /><stop offset="1" stopColor="#2a76c2" /></linearGradient>
      <linearGradient id={k('skin')} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#f7c7a1" /><stop offset="1" stopColor="#e9a77c" /></linearGradient>
      <linearGradient id={k('wall')} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="var(--ill-wall-a)" /><stop offset="1" stopColor="var(--ill-wall-b)" /></linearGradient>
      <linearGradient id={k('roof')} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#2fd17a" /><stop offset="1" stopColor="#0b8d6e" /></linearGradient>
      <radialGradient id={k('sun')} cx="40%" cy="40%" r="60%"><stop offset="0" stopColor="#ffe38a" /><stop offset="1" stopColor="#ffb43d" /></radialGradient>
      <filter id={k('hsh')} x="-20%" y="-20%" width="140%" height="160%"><feDropShadow dx="0" dy="6" stdDeviation="7" floodColor="#00261c" floodOpacity=".25" /></filter>
      <filter id={k('blur')} x="-20%" y="-60%" width="140%" height="220%"><feGaussianBlur stdDeviation="4" /></filter>
    </defs>
  );
}

/* ---------------- qismlar (o'z koordinatasida, joyi `place` bilan) ---------------- */

function place(x: number, y: number, s: number, ox: number, oy: number) {
  return `translate(${x} ${y}) scale(${s}) translate(${-ox} ${-oy})`;
}

/** Mashina: o'z koordinatasi x 60..256, y 96..212. */
function Van({ u, x, y, s = 0.8 }: P & { x: number; y: number; s?: number }) {
  return (
    <g transform={place(x, y, s, 60, 96)}>
      <rect x="76" y="99" width="124" height="6" rx="3" fill="var(--ill-metal)" />
      <path d="M64 112 Q64 105 71 105 H206 Q216 105 224 117 L246 147 Q252 154 252 164 V181 Q252 188 245 188 H71 Q64 188 64 181 Z" fill={u('body')} />
      <path d="M66 112 Q66 107 72 107 H140" stroke="#fff" strokeWidth="3" strokeLinecap="round" opacity=".9" fill="none" />
      <path d="M210 115 H215 Q221 115 226 122 L239 141 H210 Z" fill={u('glass')} />
      <path d="M214 120 L220 120 L228 132" stroke="#fff" strokeWidth="2.5" strokeLinecap="round" fill="none" opacity=".8" />
      <path d="M64 150 H250 V162 H64 Z" fill={u('green')} />
      <path d="M203 109 V186" stroke="#0b4a52" strokeOpacity=".12" strokeWidth="2" />
      <path d={DROP} fillRule="evenodd" transform="translate(132 128) scale(1.55) translate(-12 -12.4)" fill="#14d34b" />
      <circle cx="248" cy="168" r="13" fill="#ffd25e" opacity=".3" />
      <circle cx="247" cy="168" r="5.5" fill="#ffd25e" />
      <circle cx="104" cy="188" r="21" fill={u('tyre')} /><circle cx="104" cy="188" r="9" fill="#cfe3df" />
      <circle cx="214" cy="188" r="21" fill={u('tyre')} /><circle cx="214" cy="188" r="9" fill="#cfe3df" />
    </g>
  );
}

const ROLL = {
  O: { grad: 'rugO', end: '#ffd6ab', ring: '#e2683a', stripe: '#ffe0bd' },
  B: { grad: 'rugB', end: '#cbe8ff', ring: '#3a8fd6', stripe: '#d7efff' },
  P: { grad: 'rugP', end: '#e3d4ff', ring: '#7c4fe0', stripe: '#eadcff' },
} as const;

/** O'ralgan gilam: o'z koordinatasi 0..124 × 0..26. */
function Roll({ u, x, y, s = 0.75, c = 'O' }: P & { x: number; y: number; s?: number; c?: keyof typeof ROLL }) {
  const r = ROLL[c];
  return (
    <g transform={place(x, y, s, 0, 0)}>
      <rect x="0" y="1" width="112" height="24" rx="12" fill={u(r.grad)} />
      <path d="M18 3 V23 M36 3 V23 M54 3 V23" stroke={r.stripe} strokeWidth="3" opacity=".7" />
      <circle cx="112" cy="13" r="12" fill={r.end} />
      <circle cx="112" cy="13" r="6.5" fill="none" stroke={r.ring} strokeWidth="3" />
    </g>
  );
}

/** Qadoqlangan buyum (plyonka + yorliq): 0..80 × 0..30. */
function Pack({ u, x, y, s = 1, c = 'O' }: P & { x: number; y: number; s?: number; c?: 'O' | 'B' }) {
  return (
    <g transform={place(x, y, s, 0, 0)}>
      <rect x="0" y="2" width="80" height="26" rx="13" fill={u(c === 'O' ? 'rugO' : 'rugB')} />
      <rect x="0" y="2" width="80" height="26" rx="13" fill="#ffffff" opacity=".35" />
      <path d="M10 6 Q40 2 70 6" stroke="#fff" strokeWidth="2.5" fill="none" opacity=".9" />
      <rect x="30" y="9" width="20" height="13" rx="2" fill="#ffffff" />
      <path d="M33 13 H47 M33 17 H43" stroke="#0b4a52" strokeWidth="1.6" />
    </g>
  );
}

function Eyes() {
  return (
    <>
      <g className="ill-blink ill-fb"><ellipse cx="166" cy="78" rx="2.4" ry="3.2" fill="#002a30" /></g>
      <g className="ill-blink ill-fb"><ellipse cx="177" cy="78" rx="2.4" ry="3.2" fill="#002a30" /></g>
      <circle cx="181" cy="87" r="4.5" fill="#ff8f7a" opacity=".45" />
      <path d="M164 88 Q170 94 177 88" stroke="#002a30" strokeWidth="2.4" fill="none" strokeLinecap="round" />
    </>
  );
}

/**
 * Xodim (qo'lsiz) o'z koordinatasida x 118..208, y 40..212; `dx`/`dy` —
 * sahnadagi siljish. Qo'llar sahnaning o'zida chiziladi (har holatda boshqa).
 */
function Person({ u, dx, dy, kind }: P & { dx: number; dy: number; kind: 'driver' | 'washer' }) {
  const washer = kind === 'washer';
  return (
    <g transform={`translate(${dx} ${dy})`}>
      <rect x="140" y="158" width="17" height={washer ? 40 : 46} rx="8" fill="var(--ill-pants)" />
      <rect x="162" y="158" width="17" height={washer ? 40 : 46} rx="8" fill="var(--ill-pants)" opacity=".85" />
      {washer ? (
        <>
          <rect x="136" y="186" width="22" height="22" rx="6" fill="#ffc83d" />
          <rect x="160" y="186" width="22" height="22" rx="6" fill="#f0b21f" />
        </>
      ) : (
        <>
          <ellipse cx="146" cy="205" rx="13" ry="6" fill="#002a30" />
          <ellipse cx="173" cy="205" rx="13" ry="6" fill="#002a30" />
        </>
      )}
      <rect x="127" y="104" width="66" height="66" rx="26" fill={u(washer ? 'jacketB' : 'jacket')} />
      {washer ? (
        <path d="M140 120 H180 V168 Q160 172 140 168 Z" fill="#ffffff" opacity=".22" />
      ) : (
        <path d="M160 108 V168" stroke="#0a8f34" strokeWidth="2" opacity=".5" />
      )}
      <path d={DROP} fillRule="evenodd" transform={`translate(${washer ? 160 : 176} ${washer ? 136 : 130}) scale(.62) translate(-12 -12.4)`} fill="#ffffff" />
      <rect x="153" y="90" width="15" height="16" rx="5" fill="#e3a074" />
      <circle cx="160" cy="74" r="23" fill={u('skin')} />
      <circle cx="138" cy="77" r="5.5" fill="#e9a77c" />
      {washer ? (
        <>
          <path d="M136 68 Q138 47 160 47 Q182 47 184 68 Q160 62 136 68 Z" fill="#ffc83d" />
          <path d="M136 66 L126 60 L128 72 Z" fill="#f0b21f" />
        </>
      ) : (
        <>
          <path d="M136 70 Q137 46 160 45 Q183 46 184 70 Z" fill="var(--ill-cap)" />
          <path d="M160 66 Q186 63 196 71 Q181 75 160 72 Z" fill="var(--ill-cap)" />
          <path d="M143 66 Q160 60 182 66" stroke="#14d34b" strokeWidth="3" fill="none" />
        </>
      )}
      <Eyes />
    </g>
  );
}

/** Qo'l: yelkadan qo'lgacha, oxirida kaft (qo'lqop). */
function Arm({ u, from, to, color, glove }: P & { from: [number, number]; to: [number, number]; color: string; glove?: boolean }) {
  return (
    <>
      <path d={`M${from[0]} ${from[1]} L${to[0]} ${to[1]}`} stroke={color} strokeWidth="16" strokeLinecap="round" />
      <circle cx={to[0]} cy={to[1] + 3} r="7.5" fill={glove ? '#ffc83d' : u('skin')} />
    </>
  );
}

/** Sex binosi: 0..120 × 0..120. */
function Shop({ u, x, y, s = 0.97 }: P & { x: number; y: number; s?: number }) {
  return (
    <g transform={place(x, y, s, 0, 0)}>
      <path d="M2 36 L60 6 L118 36 Z" fill={u('roof')} />
      <rect x="12" y="34" width="96" height="86" fill={u('wall')} />
      <rect x="36" y="40" width="48" height="14" rx="4" fill="#002a30" />
      <path d={DROP} fillRule="evenodd" transform="translate(60 47) scale(.42) translate(-12 -12.4)" fill="#14d34b" />
      <rect x="38" y="64" width="44" height="56" rx="2" fill="#cfe0dc" />
      <path d="M38 74 H82 M38 84 H82 M38 94 H82 M38 104 H82" stroke="#9fbdb7" strokeWidth="2" />
      <rect x="18" y="64" width="13" height="13" rx="2" fill={u('glass')} />
      <rect x="89" y="64" width="13" height="13" rx="2" fill={u('glass')} />
    </g>
  );
}

function Star({ x, y, fill, className }: { x: number; y: number; fill: string; className?: string }) {
  return (
    <g className={className}>
      <path d={`M${x} ${y - 8} L${x + 2.4} ${y - 2.4} L${x + 8} ${y} L${x + 2.4} ${y + 2.4} L${x} ${y + 8} L${x - 2.4} ${y + 2.4} L${x - 8} ${y} L${x - 2.4} ${y - 2.4} Z`} fill={fill} />
    </g>
  );
}

function Ground({ u }: P) {
  return <ellipse cx="160" cy="203" rx="140" ry="8" fill="var(--ill-shadow)" filter={u('blur')} />;
}

function Sky({ u, evening }: P & { evening: boolean }) {
  return evening ? (
    <g className="ill-rise ill-fb">
      <path d="M62 34 A20 20 0 1 0 84 62 A16 16 0 1 1 62 34 Z" fill="#fff3c4" />
      <Star x={116} y={40} fill="#ffc83d" className="ill-twinkle ill-fb" />
    </g>
  ) : (
    <g className="ill-rise ill-fb"><circle cx="70" cy="58" r="22" fill={u('sun')} /></g>
  );
}

const DRIVER_ARM = '#1fc552';
const WASHER_ARM = '#3a8fd6';

/* ---------------- sahnalar ---------------- */

function DutyStart({ u, evening }: P & { evening: boolean }) {
  return (
    <>
      <Sky u={u} evening={evening} />
      <Ground u={u} />
      <Shop u={u} x={196} y={82} />
      <Van u={u} x={12} y={110} />
      <g className="ill-hop ill-fb">
        <Person u={u} kind="driver" dx={10} dy={-10} />
        <Arm u={u} from={[148, 106]} to={[141, 134]} color={DRIVER_ARM} />
        <g className="ill-jingle ill-vb" style={{ transformOrigin: '190px 108px' }}>
          <Arm u={u} from={[190, 108]} to={[208, 84]} color={DRIVER_ARM} />
          <circle cx="214" cy="95" r="5" fill="none" stroke="#ffc83d" strokeWidth="2.5" />
          <rect x="212" y="99" width="5" height="13" rx="1.5" fill="#ffc83d" />
          <rect x="217" y="106" width="4" height="2.5" fill="#ffc83d" />
        </g>
      </g>
    </>
  );
}

function NoWork({ u, evening }: P & { evening: boolean }) {
  return (
    <>
      <Sky u={u} evening={evening} />
      <Ground u={u} />
      <Van u={u} x={8} y={110} />
      <g className="ill-hop ill-fb">
        <Person u={u} kind="driver" dx={40} dy={-10} />
        <Arm u={u} from={[178, 106]} to={[172, 134]} color={DRIVER_ARM} />
        <path d="M220 108 L228 126 L212 126" stroke={DRIVER_ARM} strokeWidth="15" strokeLinecap="round" strokeLinejoin="round" fill="none" />
        <rect x="196" y="104" width="16" height="26" rx="3" fill="#002a30" />
        <rect x="198" y="107" width="12" height="18" rx="1.5" fill="#7cc7f0" />
        <circle cx="211" cy="126" r="7" fill={u('skin')} />
      </g>
      <g className="ill-pop ill-fb">
        <rect x="236" y="40" width="58" height="30" rx="15" fill="var(--ill-card)" />
        <path d="M248 68 L244 78 L256 69 Z" fill="var(--ill-card)" />
        <circle className="ill-dot ill-fb" cx="252" cy="55" r="4" fill="#14d34b" />
        <circle className="ill-dot ill-fb ill-d2" cx="265" cy="55" r="4" fill="#14d34b" />
        <circle className="ill-dot ill-fb ill-d3" cx="278" cy="55" r="4" fill="#14d34b" />
      </g>
    </>
  );
}

function DayDone({ u, evening }: P & { evening: boolean }) {
  return (
    <>
      <Sky u={u} evening={evening} />
      <Ground u={u} />
      <Shop u={u} x={200} y={82} />
      <Van u={u} x={6} y={110} />
      <g className="ill-hop ill-fb">
        <Person u={u} kind="driver" dx={22} dy={-10} />
        <Arm u={u} from={[160, 106]} to={[153, 134]} color={DRIVER_ARM} />
        <g className="ill-wave ill-vb" style={{ transformOrigin: '202px 108px' }}>
          <Arm u={u} from={[202, 108]} to={[222, 78]} color={DRIVER_ARM} />
        </g>
      </g>
      <Star x={252} y={50} fill="#14d34b" className="ill-pop ill-fb" />
    </>
  );
}

function Returning({ u }: P) {
  return (
    <>
      <Ground u={u} />
      <Shop u={u} x={214} y={90} s={0.88} />
      <g stroke="#9cc7bd" strokeWidth="4" strokeLinecap="round">
        <line className="ill-speed ill-fb" x1="6" y1="132" x2="30" y2="132" />
        <line className="ill-speed ill-fb ill-d2" x1="0" y1="152" x2="28" y2="152" />
        <line className="ill-speed ill-fb ill-d3" x1="8" y1="172" x2="30" y2="172" />
      </g>
      <g className="ill-in-left ill-fb">
        <g className="ill-bob ill-fb">
          <Van u={u} x={34} y={110} />
          <Roll u={u} x={50} y={93} c="O" />
          <Roll u={u} x={58} y={74.5} c="B" />
          <Roll u={u} x={54} y={56} c="P" />
          <rect x="96" y="56" width="5" height="57" rx="2" fill="#0b4a52" opacity=".55" />
        </g>
      </g>
      <g fill="none" stroke="#14d34b" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round">
        <path className="ill-chev" d="M192 122 L200 130 L192 138" />
        <path className="ill-chev ill-d2" d="M202 122 L210 130 L202 138" />
        <path className="ill-chev ill-d3" d="M212 122 L220 130 L212 138" />
      </g>
    </>
  );
}

/** Mashinada gilam, sex oldida turibdi — yo'l emas, kutish holati. */
function VanLoaded({ u }: P) {
  return (
    <>
      <Ground u={u} />
      <Shop u={u} x={200} y={82} />
      <g className="ill-hop ill-fb">
        <Van u={u} x={14} y={110} />
        <Roll u={u} x={30} y={93} c="O" />
        <Roll u={u} x={38} y={74.5} c="B" />
        <rect x="76" y="74" width="5" height="39" rx="2" fill="#0b4a52" opacity=".55" />
      </g>
      <g className="ill-pin ill-fb">
        <circle cx="258" cy="58" r="16" fill="#14d34b" />
        <path d="M250 58 h14 M258 51 l7 7 -7 7" stroke="#002a30" strokeWidth="3.5" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      </g>
    </>
  );
}

/** To'xtash: mashina chapda, o'ngda sababiga mos buyum. */
function Pause({ u, reason }: P & { reason: 'fuel' | 'lunch' | 'repair' | 'other' }) {
  return (
    <>
      <Ground u={u} />
      <Van u={u} x={6} y={110} />
      {reason === 'fuel' ? (
        <g className="ill-hop ill-fb">
          <rect x="214" y="78" width="46" height="118" rx="8" fill="#e2683a" />
          <rect x="222" y="88" width="30" height="22" rx="4" fill="#fff3c4" />
          <path d="M228 96 H246 M228 102 H240" stroke="#a0522d" strokeWidth="2.5" />
          <rect x="208" y="190" width="58" height="8" rx="4" fill="var(--ill-metal)" />
          <path d="M214 132 Q194 134 192 150 L190 164" stroke="#002a30" strokeWidth="5" fill="none" strokeLinecap="round" />
          <rect x="180" y="160" width="16" height="10" rx="3" fill="#002a30" />
          <g className="ill-drip ill-fb"><path d="M186 176 q-4 6 0 8 q4 -2 0 -8 Z" fill="#ffc83d" /></g>
        </g>
      ) : reason === 'lunch' ? (
        <g className="ill-hop ill-fb">
          <Person u={u} kind="driver" dx={52} dy={-10} />
          <Arm u={u} from={[190, 106]} to={[184, 134]} color={DRIVER_ARM} />
          <path d="M232 108 L242 128 L224 128" stroke={DRIVER_ARM} strokeWidth="15" strokeLinecap="round" strokeLinejoin="round" fill="none" />
          <rect x="206" y="110" width="17" height="20" rx="3" fill="#ffffff" stroke="#0b4a52" strokeWidth="2" />
          <path d="M206 116 Q200 118 203 124 Q205 127 207 126" stroke="#0b4a52" strokeWidth="2" fill="none" />
          <rect x="206" y="110" width="17" height="5" rx="2" fill="#a0522d" />
          <circle cx="222" cy="127" r="7" fill={u('skin')} />
          <path className="ill-steam ill-fb" d="M210 104 Q206 98 210 92" stroke="#9cc7bd" strokeWidth="2.5" fill="none" strokeLinecap="round" />
          <path className="ill-steam ill-fb ill-d2" d="M216 104 Q220 98 216 92" stroke="#9cc7bd" strokeWidth="2.5" fill="none" strokeLinecap="round" />
        </g>
      ) : reason === 'repair' ? (
        <g className="ill-hop ill-fb">
          <Person u={u} kind="driver" dx={52} dy={-10} />
          <Arm u={u} from={[190, 106]} to={[184, 134]} color={DRIVER_ARM} />
          <g className="ill-jingle ill-vb" style={{ transformOrigin: '232px 108px' }}>
            <Arm u={u} from={[232, 108]} to={[252, 88]} color={DRIVER_ARM} />
            <path d="M258 70 l8 -8 a8 8 0 0 0 -10 10 l-12 12 4 4 12 -12 a8 8 0 0 0 10 -10 l-8 8 z" fill="#9fbdb7" stroke="#0b4a52" strokeWidth="1.5" />
          </g>
        </g>
      ) : (
        <g className="ill-hop ill-fb">
          <Person u={u} kind="driver" dx={52} dy={-10} />
          <Arm u={u} from={[190, 106]} to={[184, 134]} color={DRIVER_ARM} />
          <Arm u={u} from={[232, 108]} to={[226, 134]} color={DRIVER_ARM} />
        </g>
      )}
      {/* soat — to'xtash vaqti o'tib turibdi */}
      <circle cx="282" cy="52" r="20" fill="var(--ill-card)" stroke="#f59e0b" strokeWidth="4" />
      <path d="M282 52 V41" stroke="var(--ill-ink)" strokeWidth="3" strokeLinecap="round" />
      <g className="ill-hand ill-vb" style={{ transformOrigin: '282px 52px' }}>
        <path d="M282 52 L290 58" stroke="#f59e0b" strokeWidth="3" strokeLinecap="round" />
      </g>
      <circle cx="282" cy="52" r="2.5" fill="var(--ill-ink)" />
    </>
  );
}

function Wash({ u, done }: P & { done: boolean }) {
  return (
    <>
      <Ground u={u} />
      <rect x="176" y="58" width="6" height="140" rx="3" fill="var(--ill-metal)" />
      <rect x="294" y="58" width="6" height="140" rx="3" fill="var(--ill-metal)" />
      <path d="M179 66 Q238 76 297 66" stroke="var(--ill-metal)" strokeWidth="2.5" fill="none" />
      {done ? (
        <>
          <ellipse cx="238" cy="196" rx="54" ry="6" fill="#8fd0ff" opacity=".45" />
          <g className="ill-drop ill-fb">
            <path d="M192 70 L284 70 L282 168 L194 168 Z" fill={u('rugB')} />
            <path d="M200 78 L276 78 L274 160 L202 160 Z" fill="none" stroke="#d7efff" strokeWidth="3" />
            <path d="M238 98 L254 118 L238 138 L222 118 Z" fill="#ffc83d" />
            <path d="M200 168 v8 M212 168 v8 M224 168 v8 M236 168 v8 M248 168 v8 M260 168 v8 M272 168 v8" stroke="#3a8fd6" strokeWidth="2.5" strokeLinecap="round" />
            <rect x="204" y="64" width="6" height="12" rx="2" fill="#ffc83d" />
            <rect x="266" y="64" width="6" height="12" rx="2" fill="#ffc83d" />
          </g>
          <Star x={292} y={40} fill="#14d34b" className="ill-pop ill-fb" />
          <Star x={186} y={44} fill="#ffc83d" className="ill-pop ill-fb ill-d2" />
        </>
      ) : (
        <>
          <rect x="214" y="64" width="6" height="12" rx="2" fill="#ffc83d" />
          <rect x="256" y="68" width="6" height="12" rx="2" fill="#ffc83d" />
        </>
      )}
      <g className="ill-hop ill-fb">
        <Person u={u} kind="washer" dx={-68} dy={-10} />
        <path d="M136 132 Q156 176 120 196 Q90 210 40 202" stroke="#2b5c63" strokeWidth="5" fill="none" strokeLinecap="round" />
        <Arm u={u} from={[70, 106]} to={[64, 134]} color={WASHER_ARM} glove />
        <Arm u={u} from={[112, 108]} to={[130, 122]} color={WASHER_ARM} glove />
        <rect x="134" y="118" width="15" height="8" rx="3" fill="#2b5c63" />
      </g>
    </>
  );
}

function Storage({ u, full }: P & { full: boolean }) {
  return (
    <>
      <ellipse cx="160" cy="203" rx="120" ry="8" fill="var(--ill-shadow)" filter={u('blur')} />
      <g transform={place(60, 36, 1.25, 0, 0)}>
        <rect x="8" y="0" width="8" height="130" rx="3" fill="var(--ill-metal)" />
        <rect x="144" y="0" width="8" height="130" rx="3" fill="var(--ill-metal)" />
        <rect x="2" y="40" width="156" height="7" rx="3" fill="var(--ill-metal)" />
        <rect x="2" y="90" width="156" height="7" rx="3" fill="var(--ill-metal)" />
      </g>
      {full ? (
        <>
          <g className="ill-drop ill-fb"><Pack u={u} x={84} y={56} s={0.85} c="O" /></g>
          <g className="ill-drop ill-fb ill-d2"><Pack u={u} x={164} y={56} s={0.85} c="B" /></g>
          <g className="ill-drop ill-fb ill-d3"><Pack u={u} x={84} y={119} s={0.85} c="B" /></g>
          <g className="ill-drop ill-fb ill-d4"><Pack u={u} x={164} y={119} s={0.85} c="O" /></g>
          <g className="ill-pop ill-fb">
            <circle cx="262" cy="44" r="18" fill="#14d34b" />
            <path d="M254 44.5 L260 50.5 L271 39" fill="none" stroke="#002a30" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
          </g>
        </>
      ) : (
        <Star x={160} y={70} fill="#9cc7bd" className="ill-twinkle ill-fb" />
      )}
    </>
  );
}

/* ---------------- gilam (mijoz sahnalari) ---------------- */

/**
 * Gilam GILAMGA o'xshasin (foydalanuvchi, 2026-11-22): qisqa chetlarida
 * popuk, naqshli hoshiya (to'q tasma + oltin nuqtalar), burchak naqshi va
 * o'rtada medalyon. Oddiy rangli to'rtburchak «gilam emas» deb rad etilgan.
 */
const RUG = {
  red: { field: '#a8322b', inner: '#b8443a', band: '#1f3552', gold: '#e2b354', core: '#f1e4c4' },
  cream: { field: '#e3d4b5', inner: '#ece0c6', band: '#2d5b86', gold: '#c8614b', core: '#2d5b86' },
  blue: { field: '#2d5b86', inner: '#36689a', band: '#e3d4b5', gold: '#e2b354', core: '#f1e4c4' },
} as const;
type RugColor = keyof typeof RUG;
const FRINGE = '#efe3c8';

/** Old ko'rinishdagi gilam: o'z koordinatasi 0..w × 0..h, popuk chetdan tashqarida. */
function Rug({ x, y, w, h, c = 'red' }: { x: number; y: number; w: number; h: number; c?: RugColor }) {
  const p = RUG[c];
  const b = Math.max(4, Math.round(h * 0.09));
  const ix = b + 4;
  const m = Math.min(w, h) * 0.3;
  const cx = w / 2;
  const cy = h / 2;
  const k = Math.max(6, Math.round(Math.min(w, h) * 0.12));
  return (
    <g transform={`translate(${x} ${y})`}>
      <path d={`M-4 3 V${h - 3} M${w + 4} 3 V${h - 3}`} stroke={FRINGE} strokeWidth="7" strokeDasharray="1.6 2.2" />
      <rect width={w} height={h} rx="2" fill={p.field} />
      <rect x={b / 2 + 2} y={b / 2 + 2} width={w - b - 4} height={h - b - 4} fill="none" stroke={p.band} strokeWidth={b} />
      <rect x={b / 2 + 2} y={b / 2 + 2} width={w - b - 4} height={h - b - 4} fill="none" stroke={p.gold} strokeWidth="1.6" strokeDasharray="2.5 4" />
      <rect x={ix} y={ix} width={w - ix * 2} height={h - ix * 2} fill={p.inner} stroke={p.gold} strokeWidth="1.2" />
      <path
        d={`M${ix} ${ix} h${k} L${ix} ${ix + k} Z M${w - ix} ${ix} h${-k} L${w - ix} ${ix + k} Z M${ix} ${h - ix} h${k} L${ix} ${h - ix - k} Z M${w - ix} ${h - ix} h${-k} L${w - ix} ${h - ix - k} Z`}
        fill={p.band}
      />
      <path d={`M${cx} ${cy - m} L${cx + m * 1.25} ${cy} L${cx} ${cy + m} L${cx - m * 1.25} ${cy} Z`} fill={p.band} />
      <path d={`M${cx} ${cy - m * 0.68} L${cx + m * 0.85} ${cy} L${cx} ${cy + m * 0.68} L${cx - m * 0.85} ${cy} Z`} fill={p.gold} />
      <path d={`M${cx} ${cy - m * 0.36} L${cx + m * 0.45} ${cy} L${cx} ${cy + m * 0.36} L${cx - m * 0.45} ${cy} Z`} fill={p.field} />
      <circle cx={cx} cy={cy} r={Math.max(1.5, m * 0.12)} fill={p.core} />
    </g>
  );
}

/** Yerda yozilgan gilam — old ko'rinishni bo'yiga qisib (yuqoridan qiya qaralgan). */
function FloorRug({ x, y, w, h, c = 'red' }: { x: number; y: number; w: number; h: number; c?: RugColor }) {
  return (
    <g transform={`translate(${x} ${y}) scale(1 0.36)`}>
      <Rug x={0} y={0} w={w} h={h} c={c} />
    </g>
  );
}

/** O'ralgan gilam: chap uchi — popuk, o'ng uchi — o'ram (spiral), ustida hoshiya tasmasi. */
function RugRoll({ x, y, len, r, c = 'red' }: { x: number; y: number; len: number; r: number; c?: RugColor }) {
  const p = RUG[c];
  const d = r * 2;
  return (
    <g transform={`translate(${x} ${y})`}>
      <path d={`M-4 ${3} V${d - 3}`} stroke={FRINGE} strokeWidth="8" strokeDasharray="1.6 2.2" />
      <rect width={len} height={d} rx="3" fill={p.field} />
      <rect y={d * 0.12} width={len} height={d * 0.13} fill={p.band} />
      <rect y={d * 0.75} width={len} height={d * 0.13} fill={p.band} />
      <path d={`M0 ${d * 0.185} H${len} M0 ${d * 0.815} H${len}`} stroke={p.gold} strokeWidth="1.6" strokeDasharray="2.5 4" />
      <path d={`M${len * 0.3} ${r - 6} l6 6 -6 6 -6 -6z M${len * 0.62} ${r - 6} l6 6 -6 6 -6 -6z`} fill={p.gold} />
      <rect width={len} height={d * 0.5} fill="#ffffff" opacity=".08" />
      <ellipse cx={len} cy={r} rx={r * 0.5} ry={r} fill="#7e2621" opacity={c === 'red' ? 1 : 0.85} />
      <path
        d={`M${len} ${r - r * 0.86} a${r * 0.42} ${r * 0.86} 0 0 1 0 ${r * 1.72} a${r * 0.3} ${r * 0.62} 0 0 0 0 ${-r * 1.24} a${r * 0.18} ${r * 0.38} 0 0 1 0 ${r * 0.76}`}
        fill="none"
        stroke={p.gold}
        strokeWidth="2"
      />
      <path d={`M${len + r * 0.5 + 3} ${4} V${d - 4}`} stroke={FRINGE} strokeWidth="6" strokeDasharray="1.6 2.2" />
    </g>
  );
}

/** Mijoz buyumi — rasm buyurtmadagi buyumga mos (ko'rpa buyurtmasiga gilam chizilmasin). */
export type CustomerItem = 'carpet' | 'quilt' | 'curtain';

const TEXTILE = {
  quilt: { base: '#6fb592', line: '#d6efe2', dark: '#4f9474' },
  curtain: { base: '#8fb4dc', line: '#d6e6f5', dark: '#6b94c2' },
} as const;

/** Yozilgan ko'rpa yoki parda: old ko'rinish 0..w × 0..h. */
function FlatTextile({ x, y, w, h, kind }: { x: number; y: number; w: number; h: number; kind: 'quilt' | 'curtain' }) {
  const t = TEXTILE[kind];
  return (
    <g transform={`translate(${x} ${y})`}>
      {kind === 'quilt' ? (
        <>
          <rect width={w} height={h} rx={h * 0.16} fill={t.base} />
          {[0.25, 0.5, 0.75].map((f) => (
            <path key={f} d={`M8 ${h * f} q${w / 4} ${h * 0.12} ${w / 2 - 8} 0 t${w / 2 - 8} 0`} stroke={t.line} strokeWidth="3" fill="none" />
          ))}
          <rect width={w} height={h * 0.3} rx={h * 0.16} fill="#ffffff" opacity=".14" />
        </>
      ) : (
        <>
          <rect width={w} height={h} rx="3" fill={t.base} />
          <rect width={w} height={h * 0.1} fill={t.dark} />
          {Array.from({ length: Math.max(3, Math.round(w / 22)) }, (_, i) => (
            <path key={i} d={`M${(i + 0.5) * (w / Math.max(3, Math.round(w / 22)))} ${h * 0.12} V${h - 4}`} stroke={t.line} strokeWidth="3" />
          ))}
        </>
      )}
    </g>
  );
}

/** Yerda yozilgan buyum (gilam — `Rug`, boshqasi — `FlatTextile`). */
function FloorItem({ x, y, w, h, item }: { x: number; y: number; w: number; h: number; item: CustomerItem }) {
  return (
    <g transform={`translate(${x} ${y}) scale(1 0.36)`}>
      {item === 'carpet' ? <Rug x={0} y={0} w={w} h={h} c="red" /> : <FlatTextile x={0} y={0} w={w} h={h} kind={item} />}
    </g>
  );
}

/** Taxlangan ko'rpa yoki parda — ikki qavat, buklangan cheti bilan. */
function FoldedStack({ x, y, w, kind }: { x: number; y: number; w: number; kind: 'quilt' | 'curtain' }) {
  const t = TEXTILE[kind];
  const h = w * 0.24;
  return (
    <g transform={`translate(${x} ${y})`}>
      {[0, 1].map((i) => (
        <g key={i} transform={`translate(${i * 6} ${-i * (h + 4)})`}>
          <rect width={w} height={h} rx={kind === 'quilt' ? h * 0.45 : 6} fill={i ? t.base : t.dark} />
          <path d={`M10 ${h * 0.5} H${w - 10}`} stroke={t.line} strokeWidth="3" strokeLinecap="round" opacity=".8" />
          <path d={`M${w} ${h * 0.15} q8 ${h * 0.35} 0 ${h * 0.7}`} stroke="#ffffff" strokeWidth="3" fill="none" opacity=".5" />
        </g>
      ))}
    </g>
  );
}

/** O'ralgan gilam yoki taxlangan ko'rpa/parda — qabul va tayyor sahnalari uchun. */
function ItemBundle({ x, y, size, item }: { x: number; y: number; size: number; item: CustomerItem }) {
  if (item === 'carpet') return <RugRoll x={x} y={y} len={size} r={size * 0.22} c="red" />;
  return <FoldedStack x={x} y={y + size * 0.2} w={size} kind={item} />;
}

/** Mijoz: buyurtma qabul qilindi — ro'yxatli varaq va olib ketiladigan o'ralgan gilam. */
function CustomerReceived({ u, item }: P & { item: CustomerItem }) {
  return (
    <>
      <HeroFloor />
      <g className="ill-rise">
        <rect x="82" y="46" width="104" height="138" rx="12" fill="#c98a4b" />
        <rect x="90" y="56" width="88" height="122" rx="6" fill="#ffffff" filter={u('hsh')} />
        <rect x="114" y="40" width="40" height="16" rx="6" fill="#5b6b7a" />
        {[78, 104, 130].map((yy, i) => (
          <g key={yy}>
            <circle cx="106" cy={yy} r="7" fill={i < 2 ? '#12a57a' : '#dfe8ee'} />
            {i < 2 ? <path d={`M102.5 ${yy} l2.5 2.5 5 -5`} stroke="#fff" strokeWidth="2" fill="none" strokeLinecap="round" /> : null}
            <rect x="120" y={yy - 4} width={i === 2 ? 34 : 46} height="8" rx="4" fill="#dfe8ee" />
          </g>
        ))}
        <rect x="100" y="150" width="68" height="16" rx="8" fill="#e6f3fb" />
      </g>
      <g className="ill-pop ill-fb">
        <ItemBundle x={196} y={160} size={84} item={item} />
      </g>
    </>
  );
}

/**
 * Mijoz: yuvilmoqda — yuvuvchi (umumiy `Character`, kelishilgan vazmin
 * uslub) yerda yozilgan gilamni uzun cho'tka bilan ko'piklaydi. Baraban
 * EMAS (foydalanuvchi: «gilamni odam yuvadi»). Rasm faqat ko'rinish —
 * matnda yuvish usuli haqida hech narsa aytilmaydi.
 */
function CustomerWashing({ item }: { item: CustomerItem }) {
  return (
    <>
      <HeroFloor />
      <FloorItem x={124} y={158} w={150} h={112} item={item} />
      {[[168, 176, 9], [196, 184, 7], [150, 186, 6], [228, 180, 5]].map(([cx, cy, r], i) => (
        <g key={cx} className={cn('ill-foam ill-fb', i % 2 && 'ill-d2')}><circle cx={cx} cy={cy} r={r} fill="#ffffff" /></g>
      ))}
      {[[160, 150], [214, 142], [186, 160]].map(([cx, cy], i) => (
        <circle key={cx} className={cn('ill-bub ill-fb', i === 1 && 'ill-d2', i === 2 && 'ill-d3')} cx={cx} cy={cy} r="4.5" fill="#ffffff" stroke="#8fd0ff" strokeWidth="1.2" />
      ))}
      <g transform="translate(298 174)">
        <path d="M-13 0 H13 L10 26 H-10 Z" fill="#4a8fd6" />
        <ellipse cx="0" cy="0" rx="13" ry="4" fill="#8fd0ff" />
        <path d="M-12 0 Q0 -15 12 0" stroke="#2b3440" strokeWidth="1.8" fill="none" />
      </g>
      <g className="ill-scrub ill-fb">
        <path d="M110 134 L184 176" stroke="#a8673f" strokeWidth="5" strokeLinecap="round" />
        <rect x="172" y="171" width="36" height="9" rx="4" fill="#f2c14e" transform="rotate(10 190 175)" />
      </g>
      <Character
        x={74}
        y={201}
        look={{ top: '#4a8fd6', pants: '#26405e', shoes: '#2f5d50', head: 'cap', hat: '#1f6f5c', apron: '#e3ecf2', gloves: '#f2c14e' }}
        r={[38, -66]}
      />
    </>
  );
}

/** Mijoz: tayyor — o'ralgan toza gilam lenta bilan, ustida uchqunlar. */
function CustomerReady({ u, item }: P & { item: CustomerItem }) {
  return (
    <>
      <HeroFloor />
      <g className="ill-pop ill-fb">
        {item === 'carpet' ? (
          <>
            <RugRoll x={74} y={128} len={150} r={34} c="red" />
            <rect x="132" y="126" width="16" height="72" fill="#ffffff" filter={u('hsh')} />
            <path d="M140 126 c-16 -20 -34 -11 -25 2 c7 9 25 2 25 -2 c0 4 18 11 25 2 c9 -13 -9 -22 -25 -2z" fill="#ffffff" />
          </>
        ) : (
          <>
            <FoldedStack x={86} y={156} w={150} kind={item} />
            <rect x="152" y="118" width="14" height="76" fill="#ffffff" filter={u('hsh')} />
            <path d="M159 134 c-16 -20 -34 -11 -25 2 c7 9 25 2 25 -2 c0 4 18 11 25 2 c9 -13 -9 -22 -25 -2z" fill="#ffffff" filter={u('hsh')} />
          </>
        )}
      </g>
      <Star x={86} y={92} fill="#f2c14e" className="ill-twinkle ill-fb" />
      <Star x={248} y={86} fill="#8fd0ff" className="ill-twinkle ill-fb ill-d2" />
      <Star x={262} y={130} fill="#f2c14e" className="ill-twinkle ill-fb ill-d3" />
    </>
  );
}

/** Mijoz: topshirildi — uy, oldida yozilgan toza gilam va galochka. */
function CustomerDone({ u }: P) {
  return (
    <>
      <HeroFloor />
      <rect x="70" y="86" width="128" height="114" rx="4" fill={u('wall')} />
      <path d="M58 90 L134 34 L210 90 Z" fill="#1f6f5c" />
      <rect x="118" y="140" width="32" height="60" rx="3" fill="#a8673f" />
      <circle cx="143" cy="172" r="2.2" fill="#f2c14e" />
      <rect x="84" y="106" width="24" height="22" rx="3" fill={u('glass')} />
      <rect x="160" y="106" width="24" height="22" rx="3" fill={u('glass')} />
      <FloorRug x={150} y={186} w={140} h={60} c="cream" />
      <g className="ill-pop ill-fb">
        <circle cx="244" cy="96" r="24" fill="#12a57a" />
        <path d="M233 96 l8 8 15 -16" stroke="#ffffff" strokeWidth="5" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      </g>
    </>
  );
}

function CustomerOnWay({ u }: P) {
  return (
    <>
      <rect x="0" y="194" width="320" height="16" rx="8" fill="var(--ill-road)" />
      <g className="ill-road">
        <path d="M0 202 h18 M40 202 h18 M80 202 h18 M120 202 h18 M160 202 h18 M200 202 h18 M240 202 h18 M280 202 h18 M320 202 h18 M360 202 h18" stroke="#ffffff" strokeWidth="3" strokeLinecap="round" />
      </g>
      <rect x="254" y="134" width="56" height="60" rx="3" fill={u('wall')} />
      <path d="M248 136 L282 110 L316 136 Z" fill="#e2683a" />
      <rect x="274" y="160" width="16" height="34" rx="2" fill="#a0522d" />
      <rect x="260" y="144" width="11" height="11" rx="2" fill={u('glass')} />
      <g className="ill-pin ill-fb">
        <path d="M282 64 C270 64 262 72 262 83 C262 96 282 110 282 110 C282 110 302 96 302 83 C302 72 294 64 282 64 Z" fill="#14d34b" />
        <circle cx="282" cy="83" r="7" fill="#ffffff" />
      </g>
      <g stroke="#9cc7bd" strokeWidth="4" strokeLinecap="round">
        <line className="ill-speed ill-fb" x1="10" y1="128" x2="36" y2="128" />
        <line className="ill-speed ill-fb ill-d2" x1="4" y1="150" x2="32" y2="150" />
        <line className="ill-speed ill-fb ill-d3" x1="12" y1="172" x2="34" y2="172" />
      </g>
      <g className="ill-bob ill-fb">
        <Van u={u} x={56} y={104} />
        <Pack u={u} x={84} y={77} />
      </g>
    </>
  );
}

/** Bo'sh ro'yxat — bo'sh kir savati, yonida taxlangan toza gilam. */
function Empty({ u }: P) {
  return (
    <>
      <Ground u={u} />
      <g className="ill-hop ill-fb">
        <path d="M96 104 H224 L210 196 H110 Z" fill={u('glass')} opacity=".55" />
        <path d="M96 104 H224 L210 196 H110 Z" fill="none" stroke="var(--ill-metal)" strokeWidth="5" strokeLinejoin="round" />
        <path d="M104 128 H216 M108 152 H212 M110 176 H210" stroke="var(--ill-metal)" strokeWidth="3" opacity=".35" />
        <rect x="86" y="96" width="148" height="14" rx="7" fill="var(--ill-metal)" />
        <path d="M118 96 Q118 74 140 74 M202 96 Q202 74 180 74" stroke="var(--ill-metal)" strokeWidth="5" fill="none" strokeLinecap="round" />
      </g>
      <g className="ill-drop ill-fb ill-d2">
        <Pack u={u} x={232} y={166} s={0.7} c="B" />
        <Pack u={u} x={240} y={146} s={0.7} c="O" />
      </g>
      <Star x={74} y={70} fill="#14d34b" className="ill-twinkle ill-fb" />
      <Star x={250} y={92} fill="#ffc83d" className="ill-twinkle ill-fb" />
    </>
  );
}

/** Qidiruv natijasiz — lupa ostida bo'sh joy, savol belgisi. */
function SearchEmpty({ u, domain }: P & { domain: EmptyDomain }) {
  return (
    <>
      <Ground u={u} />
      <g className="ill-drop ill-fb">
        <SearchSubject u={u} domain={domain} />
      </g>
      <g className="ill-search ill-vb" style={{ transformOrigin: '150px 104px' }}>
        <circle cx="150" cy="98" r="46" fill={u('glass')} opacity=".5" />
        <circle cx="150" cy="98" r="46" fill="none" stroke="var(--ill-metal)" strokeWidth="9" />
        <path d="M134 80 Q142 70 154 72" stroke="#ffffff" strokeWidth="5" fill="none" strokeLinecap="round" opacity=".9" />
        <path d="M184 132 L214 162" stroke="var(--ill-metal)" strokeWidth="15" strokeLinecap="round" />
        <path d="M140 90 Q140 78 152 78 Q164 78 164 90 Q164 98 152 102 V110" stroke="#f59e0b" strokeWidth="6" fill="none" strokeLinecap="round" />
        <circle cx="152" cy="122" r="4" fill="#f59e0b" />
      </g>
    </>
  );
}

/** Sahifa topilmadi — chorrahada yo'l ko'rsatkich, mashina adashgan. */
function NotFound({ u }: P) {
  return (
    <>
      <rect x="0" y="190" width="320" height="14" rx="7" fill="var(--ill-road)" />
      <rect x="196" y="56" width="8" height="136" rx="3" fill="var(--ill-metal)" />
      <g className="ill-sway ill-vb" style={{ transformOrigin: '200px 60px' }}>
        <path d="M150 62 H246 L262 76 L246 90 H150 Z" fill="#14d34b" />
        <text x="198" y="82" textAnchor="middle" fontFamily="Inter, sans-serif" fontWeight="800" fontSize="16" fill="#002a30">404</text>
        <path d="M250 100 H154 L138 114 L154 128 H250 Z" fill="#ffc83d" />
        <text x="196" y="120" textAnchor="middle" fontFamily="Inter, sans-serif" fontWeight="800" fontSize="16" fill="#002a30">?</text>
      </g>
      <g className="ill-in-left ill-fb">
        <Van u={u} x={8} y={118} s={0.68} />
      </g>
      <g className="ill-pop ill-fb">
        <circle cx="136" cy="128" r="14" fill="var(--ill-card)" />
        <text x="136" y="134" textAnchor="middle" fontFamily="Inter, sans-serif" fontWeight="800" fontSize="16" fill="#f59e0b">?</text>
      </g>
    </>
  );
}

/** Xaritada nuqta yo'q — yoyilgan xarita, so'roq belgili pin. */
function MapEmpty({ u }: P) {
  return (
    <>
      <Ground u={u} />
      <g className="ill-hop ill-fb">
        <path d="M60 88 L120 70 L190 92 L258 72 L258 182 L190 202 L120 180 L60 198 Z" fill="var(--ill-card)" />
        <path d="M120 70 L120 180 M190 92 L190 202" stroke="var(--ill-road)" strokeWidth="3" />
        <path d="M60 88 L120 70 L190 92 L258 72 L258 182 L190 202 L120 180 L60 198 Z" fill="none" stroke="var(--ill-metal)" strokeWidth="3" strokeLinejoin="round" opacity=".5" />
        <path d="M74 150 Q110 120 150 150 T236 132" stroke="#7cc7f0" strokeWidth="6" fill="none" strokeLinecap="round" />
        <path d="M80 112 L104 104 M150 116 L176 124 M206 104 L238 96" stroke="var(--ill-road)" strokeWidth="5" strokeLinecap="round" />
      </g>
      <g className="ill-pin ill-fb">
        <path d="M160 40 C146 40 136 50 136 63 C136 79 160 98 160 98 C160 98 184 79 184 63 C184 50 174 40 160 40 Z" fill="#f59e0b" />
        <text x="160" y="70" textAnchor="middle" fontFamily="Inter, sans-serif" fontWeight="800" fontSize="20" fill="#ffffff">?</text>
      </g>
    </>
  );
}

const TXT = { fontFamily: 'Inter, sans-serif', fontWeight: 800 } as const;

/** Odam (ko'krak qismi): mijoz va xodim rasmlarida. */
function Bust({ u, x, y, s = 1, shirt, hair }: P & { x: number; y: number; s?: number; shirt: string; hair: string }) {
  return (
    <g transform={place(x, y, s, 0, 0)}>
      <path d="M-34 70 Q-34 34 0 34 Q34 34 34 70 Z" fill={shirt} />
      <rect x="-7" y="22" width="14" height="14" rx="5" fill="#e3a074" />
      <circle cx="0" cy="8" r="20" fill={u('skin')} />
      <path d="M-20 4 Q-18 -14 0 -14 Q18 -14 20 4 Q8 -4 -20 4 Z" fill={hair} />
      <circle cx="-7" cy="10" r="2.2" fill="#002a30" />
      <circle cx="7" cy="10" r="2.2" fill="#002a30" />
      <path d="M-6 18 Q0 23 6 18" stroke="#002a30" strokeWidth="2" fill="none" strokeLinecap="round" />
    </g>
  );
}

/** Buyurtmalar — bo'sh buyurtma varag'i, yonida o'ralgan gilam. */
function OrdersEmpty({ u }: P) {
  return (
    <>
      <Ground u={u} />
      <g className="ill-hop ill-fb">
        <rect x="104" y="46" width="104" height="146" rx="12" fill="var(--ill-card)" />
        <rect x="104" y="46" width="104" height="146" rx="12" fill="none" stroke="var(--ill-metal)" strokeWidth="3" opacity=".35" />
        <rect x="132" y="38" width="48" height="18" rx="6" fill="var(--ill-metal)" />
        <text x="156" y="82" textAnchor="middle" {...TXT} fontSize="15" fill="#14d34b">№</text>
        {[100, 126, 152].map((yy) => (
          <g key={yy}>
            <rect x="120" y={yy} width="14" height="14" rx="4" fill="none" stroke="var(--ill-road)" strokeWidth="3" />
            <rect x="142" y={yy + 4} width="50" height="6" rx="3" fill="var(--ill-road)" />
          </g>
        ))}
      </g>
      <g className="ill-drop ill-fb ill-d2"><Roll u={u} x={208} y={176} s={0.72} c="O" /></g>
      <Star x={86} y={70} fill="#14d34b" className="ill-twinkle ill-fb" />
    </>
  );
}

/** Murojaatlar — telefon jim, chat bo'sh. */
function RequestsEmpty({ u }: P) {
  return (
    <>
      <Ground u={u} />
      <g className="ill-hop ill-fb">
        <rect x="118" y="34" width="84" height="164" rx="16" fill="var(--ill-ink)" />
        <rect x="124" y="46" width="72" height="140" rx="10" fill="var(--ill-card)" />
        <rect x="150" y="38" width="20" height="4" rx="2" fill="var(--ill-card)" opacity=".5" />
        <rect x="132" y="64" width="46" height="18" rx="9" fill="none" stroke="var(--ill-road)" strokeWidth="3" strokeDasharray="5 5" />
        <rect x="144" y="94" width="44" height="18" rx="9" fill="none" stroke="var(--ill-road)" strokeWidth="3" strokeDasharray="5 5" />
        <rect x="132" y="124" width="36" height="18" rx="9" fill="none" stroke="var(--ill-road)" strokeWidth="3" strokeDasharray="5 5" />
      </g>
      <g className="ill-pop ill-fb">
        <path d="M214 56 h46 a10 10 0 0 1 10 10 v20 a10 10 0 0 1 -10 10 h-30 l-12 10 v-10 h-4 a10 10 0 0 1 -10 -10 v-20 a10 10 0 0 1 10 -10 z" fill="#14d34b" />
        <circle className="ill-dot ill-fb" cx="226" cy="76" r="4" fill="#002a30" />
        <circle className="ill-dot ill-fb ill-d2" cx="238" cy="76" r="4" fill="#002a30" />
        <circle className="ill-dot ill-fb ill-d3" cx="250" cy="76" r="4" fill="#002a30" />
      </g>
    </>
  );
}

/**
 * Xabarlar — telefon ekranida jiringlayotgan qo'ng'iroqcha va undan chiqib
 * turgan xabar kartochkalari («tayyor» ✓, «yo'lda»). Bo'sh lenta: xabarlar
 * shu yerga keladi.
 */
function MessagesEmpty({ u }: P) {
  return (
    <>
      <Ground u={u} />
      <g className="ill-hop ill-fb">
        <rect x="110" y="40" width="84" height="158" rx="16" fill="var(--ill-ink)" />
        <rect x="116" y="52" width="72" height="134" rx="10" fill="var(--ill-card)" />
        <rect x="142" y="44" width="20" height="4" rx="2" fill="var(--ill-card)" opacity=".5" />
        <path d="M152 86 c-11 0 -18 8 -18 19 v12 l-6 8 h48 l-6 -8 v-12 c0 -11 -7 -19 -18 -19 z" fill="#ffc94d" />
        <circle cx="152" cy="130" r="5" fill="#ffc94d" />
        <path d="M124 92 q-6 10 0 20 M180 92 q6 10 0 20" stroke="#ffc94d" strokeWidth="3" fill="none" strokeLinecap="round" />
        <circle cx="168" cy="88" r="8" fill="#ff5a5f" />
      </g>
      <g className="ill-pop ill-fb">
        <rect x="200" y="62" width="82" height="34" rx="10" fill="var(--ill-card)" stroke="var(--ill-road)" strokeWidth="2" />
        <circle cx="216" cy="79" r="8" fill="#14d34b" />
        <path d="M212 79 l3 3 l6 -6" stroke="#002a30" strokeWidth="2.4" fill="none" strokeLinecap="round" strokeLinejoin="round" />
        <rect x="230" y="72" width="40" height="5" rx="2.5" fill="var(--ill-road)" />
        <rect x="230" y="82" width="28" height="5" rx="2.5" fill="var(--ill-road)" opacity=".6" />
      </g>
      <g className="ill-pop ill-fb ill-d2">
        <rect x="208" y="106" width="74" height="32" rx="10" fill="var(--ill-card)" stroke="var(--ill-road)" strokeWidth="2" />
        <circle cx="223" cy="122" r="7" fill="#7cc7f0" />
        <rect x="236" y="116" width="34" height="5" rx="2.5" fill="var(--ill-road)" />
        <rect x="236" y="125" width="22" height="5" rx="2.5" fill="var(--ill-road)" opacity=".6" />
      </g>
    </>
  );
}

/** Mijozlar — ikki mijoz, «+» belgi (yangi qo'shish). */
function CustomersEmpty({ u }: P) {
  return (
    <>
      <Ground u={u} />
      <g className="ill-hop ill-fb">
        <Bust u={u} x={124} y={118} s={1.05} shirt="#7cc7f0" hair="#3a2a20" />
        <Bust u={u} x={192} y={126} s={1.15} shirt="#ff9d5c" hair="#0b4a52" />
      </g>
      <g className="ill-pop ill-fb">
        <circle cx="244" cy="74" r="18" fill="#14d34b" />
        <path d="M244 65 V83 M235 74 H253" stroke="#002a30" strokeWidth="4" strokeLinecap="round" />
      </g>
    </>
  );
}

/** Pul — hamyon, pul va tangalar; hisob toza. */
function MoneyEmpty({ u }: P) {
  return (
    <>
      <Ground u={u} />
      <g className="ill-hop ill-fb">
        <rect x="92" y="96" width="132" height="94" rx="16" fill={u('green')} />
        <rect x="104" y="76" width="96" height="44" rx="6" fill="#d9f5e4" transform="rotate(-8 152 98)" />
        <circle cx="150" cy="99.0" r="7" fill="#0a8f34" opacity=".55" transform="rotate(-8 152 98)" />
        <rect x="92" y="112" width="132" height="78" rx="16" fill={u('green')} />
        <rect x="186" y="132" width="50" height="34" rx="10" fill="#0a8f34" />
        <circle cx="204" cy="149" r="6" fill="#d9f5e4" />
      </g>
      <g className="ill-drop ill-fb ill-d2">
        <ellipse cx="252" cy="190" rx="18" ry="6" fill="#f0b21f" />
        <rect x="234" y="176" width="36" height="14" fill="#ffc83d" />
        <ellipse cx="252" cy="176" rx="18" ry="6" fill="#ffd25e" />
      </g>
      <g className="ill-pop ill-fb">
        <circle cx="96" cy="72" r="16" fill="#ffffff" stroke="#14d34b" strokeWidth="3" />
        <path d="M89 72 L94 77 L103 67" stroke="#14d34b" strokeWidth="3.5" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      </g>
    </>
  );
}

/** Xodimlar — xodim nishoni (beyj), bo'sh ro'yxat. */
function StaffEmpty({ u }: P) {
  return (
    <>
      <Ground u={u} />
      <path d="M140 24 L160 64 L180 24" stroke="#14d34b" strokeWidth="7" fill="none" strokeLinejoin="round" />
      <g className="ill-hop ill-fb">
        <rect x="110" y="60" width="100" height="132" rx="14" fill="var(--ill-card)" />
        <rect x="110" y="60" width="100" height="132" rx="14" fill="none" stroke="var(--ill-metal)" strokeWidth="3" opacity=".35" />
        <rect x="146" y="66" width="28" height="8" rx="4" fill="var(--ill-road)" />
        <circle cx="160" cy="108" r="22" fill={u('skin')} />
        <path d="M138 104 Q140 84 160 84 Q180 84 182 104 Q170 96 138 104 Z" fill="var(--ill-cap)" />
        <rect x="130" y="144" width="60" height="7" rx="3.5" fill="var(--ill-road)" />
        <rect x="140" y="160" width="40" height="7" rx="3.5" fill="var(--ill-road)" />
        <path d={DROP} fillRule="evenodd" transform="translate(194 178) scale(.6) translate(-12 -12.4)" fill="#14d34b" />
      </g>
    </>
  );
}

/** Mashinalar — bo'sh turargoh: P belgisi, punktir mashina joyi. */
function VehiclesEmpty() {
  return (
    <>
      <rect x="20" y="186" width="280" height="14" rx="7" fill="var(--ill-road)" />
      <path d="M70 186 V150 M250 186 V150" stroke="#ffffff" strokeWidth="5" strokeLinecap="round" />
      <g className="ill-hop ill-fb">
        <path d="M86 132 Q86 120 98 120 H200 Q212 120 220 132 L236 154 Q240 160 240 168 V176 H86 Z" fill="none" stroke="var(--ill-metal)" strokeWidth="3.5" strokeDasharray="8 7" opacity=".55" />
      </g>
      <rect x="262" y="70" width="7" height="118" rx="3" fill="var(--ill-metal)" />
      <g className="ill-pop ill-fb">
        <rect x="244" y="40" width="44" height="44" rx="10" fill="#3a8fd6" />
        <text x="266" y="72" textAnchor="middle" {...TXT} fontSize="28" fill="#ffffff">P</text>
      </g>
    </>
  );
}

/** Yo'qotishlar — himoya qalqoni ichida gilam: ochiq ish yo'q. */
function LossesEmpty({ u }: P) {
  return (
    <>
      <Ground u={u} />
      <g className="ill-hop ill-fb">
        <path d="M160 30 L224 54 V108 Q224 160 160 190 Q96 160 96 108 V54 Z" fill={u('green')} />
        <path d="M160 46 L210 64 V108 Q210 150 160 174 Q110 150 110 108 V64 Z" fill="#ffffff" opacity=".18" />
        <rect x="126" y="90" width="68" height="44" rx="5" fill={u('rugO')} />
        <rect x="133" y="97" width="54" height="30" rx="3" fill="none" stroke="#ffe0bd" strokeWidth="2.5" />
        <path d="M160 102 L170 112 L160 122 L150 112 Z" fill="#ffe0bd" />
      </g>
      <g className="ill-pop ill-fb">
        <circle cx="216" cy="158" r="17" fill="#ffffff" />
        <path d="M208 158 L214 164 L225 152" stroke="#14d34b" strokeWidth="4" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      </g>
    </>
  );
}

/** Qayta yuvish — kir mashinasi, ichida suv va pufakchalar. */
function RewashEmpty({ u }: P) {
  return (
    <>
      <Ground u={u} />
      <g className="ill-hop ill-fb">
        <rect x="104" y="40" width="112" height="152" rx="14" fill={u('wall')} />
        <rect x="104" y="40" width="112" height="28" rx="14" fill="var(--ill-road)" />
        <circle cx="124" cy="54" r="5" fill="#14d34b" />
        <rect x="170" y="50" width="32" height="8" rx="4" fill="var(--ill-card)" />
        <circle cx="160" cy="128" r="44" fill="var(--ill-metal)" />
        <circle cx="160" cy="128" r="36" fill={u('glass')} />
        <path className="ill-drum ill-vb" style={{ transformOrigin: '160px 128px' }} d="M124 136 Q142 124 160 136 T196 136 V150 Q160 178 124 150 Z" fill="#3a8fd6" opacity=".75" />
      </g>
      <circle className="ill-bub ill-fb" cx="146" cy="134" r="4" fill="#fff" />
      <circle className="ill-bub ill-fb ill-d2" cx="170" cy="138" r="5" fill="#fff" />
      <Star x={236} y={64} fill="#14d34b" className="ill-twinkle ill-fb" />
    </>
  );
}

/** Hisobotlar — grafik taxtasi, davrda ma'lumot yo'q (punktir ustunlar). */
function ReportsEmpty({ u }: P) {
  return (
    <>
      <Ground u={u} />
      <g className="ill-hop ill-fb">
        <rect x="76" y="40" width="168" height="130" rx="12" fill="var(--ill-card)" />
        <rect x="76" y="40" width="168" height="130" rx="12" fill="none" stroke="var(--ill-metal)" strokeWidth="3" opacity=".35" />
        <path d="M100 66 V146 H222" stroke="var(--ill-metal)" strokeWidth="3" fill="none" strokeLinecap="round" opacity=".6" />
        {[[114, 112], [140, 94], [166, 120], [192, 84]].map(([x, y]) => (
          <rect key={x} x={x} y={y} width="16" height={146 - y} rx="3" fill="none" stroke="var(--ill-road)" strokeWidth="3" strokeDasharray="5 4" />
        ))}
        <path d="M150 170 L140 196 M170 170 L180 196" stroke="var(--ill-metal)" strokeWidth="5" strokeLinecap="round" />
      </g>
      <g className="ill-pop ill-fb">
        <rect x="222" y="98" width="52" height="50" rx="8" fill="#ffffff" />
        <rect x="222" y="98" width="52" height="14" rx="7" fill="#e2683a" />
        <rect x="222" y="106" width="52" height="6" fill="#e2683a" />
        <text x="248" y="138" textAnchor="middle" {...TXT} fontSize="18" fill="#002a30">30</text>
      </g>
    </>
  );
}

/** Korxonalar — sex binolari. */
function CompaniesEmpty({ u }: P) {
  return (
    <>
      <Ground u={u} />
      <g className="ill-hop ill-fb">
        <Shop u={u} x={70} y={92} s={0.86} />
        <Shop u={u} x={152} y={66} s={1.1} />
      </g>
      <Star x={268} y={60} fill="#14d34b" className="ill-twinkle ill-fb" />
    </>
  );
}

/** Rag'batlar — kubok. */
function RewardsEmpty({ u }: P) {
  return (
    <>
      <Ground u={u} />
      <g className="ill-hop ill-fb">
        <path d="M118 52 H202 V92 Q202 132 160 136 Q118 132 118 92 Z" fill={u('sun')} />
        <path d="M118 66 H96 Q92 100 124 108 M202 66 H224 Q228 100 196 108" stroke="#f0b21f" strokeWidth="8" fill="none" strokeLinecap="round" />
        <rect x="150" y="134" width="20" height="26" fill="#f0b21f" />
        <rect x="126" y="158" width="68" height="32" rx="6" fill="var(--ill-metal)" />
        <path d={DROP} fillRule="evenodd" transform="translate(160 92) scale(1.1) translate(-12 -12.4)" fill="#ffffff" />
      </g>
      <Star x={232} y={50} fill="#ffc83d" className="ill-pop ill-fb" />
      <Star x={92} y={140} fill="#14d34b" className="ill-pop ill-fb ill-d2" />
    </>
  );
}

function Check({ x, y, r = 17 }: { x: number; y: number; r?: number }) {
  return (
    <g className="ill-pop ill-fb">
      <circle cx={x} cy={y} r={r} fill="#14d34b" />
      <path d={`M${x - r * 0.45} ${y} L${x - r * 0.1} ${y + r * 0.35} L${x + r * 0.5} ${y - r * 0.35}`} fill="none" stroke="#002a30" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
    </g>
  );
}

function Coin({ x, y, w = 22 }: { x: number; y: number; w?: number }) {
  return (
    <g>
      <ellipse cx={x} cy={y + 8} rx={w} ry={w * 0.3} fill="#f0b21f" />
      <rect x={x - w} y={y} width={w * 2} height="8" fill="#ffc83d" />
      <ellipse cx={x} cy={y} rx={w} ry={w * 0.3} fill="#ffd25e" />
    </g>
  );
}

/** Chiqim — chek (pastda tishli), «chiqim yozilmagan». */
function ExpensesEmpty({ u }: P) {
  const teeth = Array.from({ length: 8 }, (_, i) => `L${118 + i * 12 + 6} 188 L${118 + (i + 1) * 12} 180`).join(' ');
  return (
    <>
      <Ground u={u} />
      <g className="ill-hop ill-fb">
        <path d={`M118 180 V34 H214 V180 ${teeth.split(' ').reverse().join(' ')} Z`} fill="var(--ill-card)" />
        <path d={`M118 180 ${teeth} L214 180 V34 H118 Z`} fill="var(--ill-card)" stroke="var(--ill-metal)" strokeOpacity=".35" strokeWidth="2.5" strokeLinejoin="round" />
        <rect x="144" y="52" width="44" height="10" rx="5" fill="var(--ill-metal)" opacity=".5" />
        <path d="M134 78 H198 M134 96 H186 M134 114 H192 M134 132 H178" stroke="var(--ill-road)" strokeWidth="6" strokeLinecap="round" />
        <path d="M134 154 H160" stroke="var(--ill-metal)" strokeWidth="6" strokeLinecap="round" opacity=".6" />
        <rect x="170" y="148" width="30" height="12" rx="6" fill="#e2683a" opacity=".85" />
      </g>
      <g className="ill-drop ill-fb ill-d2"><Coin x={86} y={170} /></g>
      <g className="ill-pop ill-fb">
        <circle cx="236" cy="58" r="18" fill="#e2683a" />
        <path d="M228 58 H244" stroke="#ffffff" strokeWidth="4" strokeLinecap="round" />
      </g>
    </>
  );
}

/** Kirim — cho'chqa xazina, ustidan tanga tushmoqda. */
function IncomeEmpty({ u }: P) {
  return (
    <>
      <Ground u={u} />
      <g className="ill-hop ill-fb">
        <ellipse cx="160" cy="138" rx="72" ry="52" fill="#ffb3c7" />
        <ellipse cx="140" cy="118" rx="34" ry="18" fill="#ffffff" opacity=".35" />
        <circle cx="226" cy="134" r="20" fill="#ff9ab4" />
        <circle cx="220" cy="132" r="3.5" fill="#b8456b" /><circle cx="232" cy="132" r="3.5" fill="#b8456b" />
        <path d="M110 96 L118 74 L132 92 Z" fill="#ff9ab4" />
        <circle cx="196" cy="116" r="4" fill="#002a30" />
        <rect x="140" y="88" width="30" height="7" rx="3.5" fill="#b8456b" />
        <rect x="114" y="176" width="16" height="20" rx="5" fill="#ff9ab4" />
        <rect x="186" y="176" width="16" height="20" rx="5" fill="#ff9ab4" />
        <path d="M88 130 q-14 -4 -10 -16" stroke="#ff9ab4" strokeWidth="5" fill="none" strokeLinecap="round" />
      </g>
      <g className="ill-coin-in ill-fb"><Coin x={155} y={40} w={18} /></g>
      <Star x={246} y={64} fill="#14d34b" className="ill-twinkle ill-fb" />
    </>
  );
}

/** Kassa — kassa apparati, ekranda «0». */
function CashboxEmpty({ u }: P) {
  return (
    <>
      <Ground u={u} />
      <g className="ill-hop ill-fb">
        <path d="M96 116 H224 L236 184 H84 Z" fill={u('green')} />
        <rect x="80" y="182" width="160" height="16" rx="4" fill="#0a8f34" />
        <rect x="140" y="186" width="40" height="5" rx="2.5" fill="#d9f5e4" />
        <rect x="112" y="60" width="96" height="44" rx="8" fill="var(--ill-ink)" />
        <rect x="120" y="68" width="80" height="28" rx="4" fill="#0b2b22" />
        <text x="190" y="90" textAnchor="end" {...TXT} fontSize="20" fill="#3ee36e">0</text>
        <rect x="150" y="104" width="20" height="14" fill="var(--ill-metal)" />
        {[0, 1, 2, 3].map((c) =>
          [0, 1].map((r) => <rect key={`${c}${r}`} x={112 + c * 26} y={130 + r * 22} width="18" height="14" rx="4" fill="#14d34b" />),
        )}
      </g>
      <Check x={246} y={70} />
    </>
  );
}

/** Ish haqi — konvert, ichidan pul ko'rinib turibdi. */
function PayrollEmpty({ u }: P) {
  return (
    <>
      <Ground u={u} />
      <g className="ill-hop ill-fb">
        <rect x="110" y="70" width="104" height="54" rx="6" fill="#7ee8a7" transform="rotate(-6 162 97)" />
        <circle cx="162" cy="99.0" r="7" fill="#0a8f34" opacity=".55" transform="rotate(-6 162 97)" />
        <rect x="88" y="100" width="148" height="92" rx="10" fill="#f4e3c3" />
        <path d="M88 108 L162 156 L236 108" fill="none" stroke="#d9bd8d" strokeWidth="3" />
        <path d="M88 190 L146 148 M236 190 L178 148" stroke="#e6cfa4" strokeWidth="3" />
        <g transform="translate(162 156)">
          <circle r="15" fill="#e2683a" />
          <path d={DROP} fillRule="evenodd" transform="scale(.75) translate(-12 -12.4)" fill="#ffffff" />
        </g>
      </g>
      <Star x={250} y={70} fill="#ffc83d" className="ill-twinkle ill-fb" />
      <Star x={76} y={84} fill="#14d34b" className="ill-twinkle ill-fb ill-d2" />
    </>
  );
}

/** Qarzlar / kechishlar — qarz daftari, hammasi yopilgan (belgili). */
function DebtsEmpty({ u }: P) {
  return (
    <>
      <Ground u={u} />
      <g className="ill-hop ill-fb">
        <path d="M70 60 Q115 48 160 62 V190 Q115 178 70 190 Z" fill="var(--ill-card)" />
        <path d="M250 60 Q205 48 160 62 V190 Q205 178 250 190 Z" fill="var(--ill-card)" />
        <path d="M160 62 V190" stroke="var(--ill-metal)" strokeWidth="3" opacity=".4" />
        <path d="M70 60 Q115 48 160 62 Q205 48 250 60 V190 Q205 178 160 190 Q115 178 70 190 Z" fill="none" stroke="var(--ill-metal)" strokeWidth="3" opacity=".4" />
        {[86, 110, 134, 158].map((y) => (
          <g key={y}>
            <path d={`M84 ${y} H140`} stroke="var(--ill-road)" strokeWidth="5" strokeLinecap="round" />
            <path d={`M180 ${y} H214`} stroke="var(--ill-road)" strokeWidth="5" strokeLinecap="round" />
            <path d={`M222 ${y} l4 4 l8 -8`} stroke="#14d34b" strokeWidth="3.5" fill="none" strokeLinecap="round" strokeLinejoin="round" />
          </g>
        ))}
      </g>
      <g className="ill-drop ill-fb ill-d2">
        <rect x="236" y="120" width="10" height="70" rx="3" fill="#ffc83d" transform="rotate(28 241 155)" />
        <path d="M255 182 l8 14 l-14 -4 Z" fill="#f4e3c3" />
      </g>
    </>
  );
}

/** Pul topshirish — ikki odam, orada pul va strelka. */
function HandoverEmpty({ u }: P) {
  return (
    <>
      <Ground u={u} />
      <g className="ill-hop ill-fb">
        <Bust u={u} x={92} y={128} s={1.05} shirt="#2fe064" hair="#0b4a52" />
        <Bust u={u} x={228} y={128} s={1.05} shirt="#7cc7f0" hair="#3a2a20" />
      </g>
      <g className="ill-swap ill-fb">
        <rect x="134" y="104" width="52" height="28" rx="4" fill="#7ee8a7" />
        <circle cx="160" cy="118" r="8" fill="#0a8f34" opacity=".5" />
      </g>
      <path d="M136 92 H180 l-8 -7 M184 146 H140 l8 7" stroke="var(--ill-metal)" strokeWidth="3.5" fill="none" strokeLinecap="round" strokeLinejoin="round" opacity=".55" />
      <Check x={160} y={44} r={15} />
    </>
  );
}

/** Qo'ng'iroqlar — quloqchinli mikrofon (garnitura), jim. */
function CallsEmpty({ u }: P) {
  return (
    <>
      <Ground u={u} />
      <g className="ill-hop ill-fb">
        <path d="M100 132 Q100 56 160 56 Q220 56 220 132" stroke="var(--ill-metal)" strokeWidth="12" fill="none" strokeLinecap="round" />
        <rect x="80" y="118" width="38" height="58" rx="16" fill={u('green')} />
        <rect x="202" y="118" width="38" height="58" rx="16" fill={u('green')} />
        <path d="M110 170 Q120 198 160 194" stroke="var(--ill-metal)" strokeWidth="6" fill="none" strokeLinecap="round" />
        <rect x="156" y="186" width="28" height="14" rx="7" fill="var(--ill-ink)" />
      </g>
      <g className="ill-pop ill-fb">
        <rect x="228" y="44" width="56" height="30" rx="15" fill="var(--ill-card)" />
        <text x="256" y="65" textAnchor="middle" {...TXT} fontSize="15" fill="var(--ill-metal)">Zzz</text>
      </g>
    </>
  );
}

/** Sifat qo'ng'iroqlari — yulduzli baho varag'i: so'raladigan mijoz yo'q. */
function QualityEmpty({ u }: P) {
  return (
    <>
      <Ground u={u} />
      <g className="ill-hop ill-fb">
        <rect x="100" y="48" width="120" height="146" rx="12" fill="var(--ill-card)" />
        <rect x="134" y="38" width="52" height="20" rx="8" fill="var(--ill-metal)" />
        {[0, 1, 2].map((r) => (
          <g key={r}>
            {[0, 1, 2, 3, 4].map((c) => (
              <path
                key={c}
                transform={`translate(${118 + c * 18} ${80 + r * 34}) scale(0.62)`}
                d="M12 2 L15 9 L22 9.5 L16.5 14 L18.5 21 L12 17 L5.5 21 L7.5 14 L2 9.5 L9 9 Z"
                fill={r === 0 || c < 4 - r ? '#ffc83d' : 'var(--ill-road)'}
              />
            ))}
          </g>
        ))}
      </g>
      <g className="ill-pop ill-fb">
        <circle cx="236" cy="70" r="20" fill="#14d34b" />
        <path d="M226 70 l7 7 l13 -14" stroke="#002a30" strokeWidth="4" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      </g>
    </>
  );
}

/** Shikoyatlar — tasdiq belgili xabar va qalqon: hal qilinmagan shikoyat yo'q. */
function ComplaintsEmpty({ u }: P) {
  return (
    <>
      <Ground u={u} />
      <g className="ill-hop ill-fb">
        <path d="M86 60 h120 a14 14 0 0 1 14 14 v62 a14 14 0 0 1 -14 14 h-70 l-22 20 v-20 h-28 a14 14 0 0 1 -14 -14 v-62 a14 14 0 0 1 14 -14 z" fill="var(--ill-card)" />
        <rect x="100" y="80" width="88" height="10" rx="5" fill="var(--ill-road)" />
        <rect x="100" y="100" width="64" height="10" rx="5" fill="var(--ill-road)" />
        <rect x="100" y="120" width="76" height="10" rx="5" fill="var(--ill-road)" />
      </g>
      <g className="ill-pop ill-fb">
        <path d="M236 92 l30 12 v22 c0 22 -14 36 -30 42 c-16 -6 -30 -20 -30 -42 v-22 z" fill="#14d34b" />
        <path d="M223 128 l9 9 l17 -19" stroke="#002a30" strokeWidth="4.5" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      </g>
    </>
  );
}

/** «Murojaatni tanlang» — o'ng tomonda yozishma ochiladi: chat pufakchalari. */
function PickChat({ u }: P) {
  return (
    <>
      <Ground u={u} />
      <g className="ill-hop ill-fb">
        <rect x="88" y="44" width="144" height="150" rx="14" fill="var(--ill-card)" />
        <circle cx="108" cy="64" r="9" fill="#7cc7f0" />
        <rect x="124" y="58" width="56" height="8" rx="4" fill="var(--ill-road)" />
        <rect x="102" y="84" width="82" height="32" rx="12" fill="var(--ill-road)" />
        <path d="M108 112 l-8 12 l16 -6 z" fill="var(--ill-road)" />
        <rect x="136" y="128" width="84" height="32" rx="12" fill="#14d34b" />
        <path d="M212 156 l10 12 l-2 -14 z" fill="#14d34b" />
        <rect x="146" y="140" width="50" height="7" rx="3.5" fill="#002a30" opacity=".55" />
        <rect x="112" y="98" width="52" height="7" rx="3.5" fill="var(--ill-card)" />
      </g>
      <g className="ill-pop ill-fb">
        <rect x="104" y="170" width="52" height="16" rx="8" fill="var(--ill-road)" />
        <circle className="ill-dot ill-fb" cx="118" cy="178" r="3" fill="var(--ill-metal)" />
        <circle className="ill-dot ill-fb ill-d2" cx="130" cy="178" r="3" fill="var(--ill-metal)" />
        <circle className="ill-dot ill-fb ill-d3" cx="142" cy="178" r="3" fill="var(--ill-metal)" />
      </g>
    </>
  );
}

/** «Ro'yxatdan tanlang» — kartochkalar ro'yxati va ko'rsatkich. */
function PickItem({ u }: P) {
  return (
    <>
      <Ground u={u} />
      <g className="ill-hop ill-fb">
        {[0, 1, 2].map((r) => (
          <g key={r}>
            <rect x="84" y={52 + r * 46} width="132" height="36" rx="10" fill={r === 1 ? 'var(--ill-card)' : 'var(--ill-road)'} stroke={r === 1 ? '#14d34b' : 'none'} strokeWidth="3" />
            <circle cx="104" cy={70 + r * 46} r="9" fill={r === 1 ? '#7cc7f0' : 'var(--ill-card)'} />
            <rect x="120" y={64 + r * 46} width={r === 1 ? 72 : 60} height="8" rx="4" fill={r === 1 ? 'var(--ill-ink)' : 'var(--ill-card)'} opacity={r === 1 ? 0.8 : 1} />
          </g>
        ))}
      </g>
      <g className="ill-pop ill-fb">
        <path d="M222 112 l0 46 l12 -12 l9 20 l9 -4 l-9 -20 l17 0 z" fill="var(--ill-ink)" stroke="var(--ill-card)" strokeWidth="3" strokeLinejoin="round" />
      </g>
    </>
  );
}

/** Davomat — kalendar varag'i va soat. */
function AttendanceEmpty({ u }: P) {
  return (
    <>
      <Ground u={u} />
      <g className="ill-hop ill-fb">
        <rect x="80" y="54" width="140" height="134" rx="12" fill="var(--ill-card)" />
        <rect x="80" y="54" width="140" height="32" rx="12" fill="#e2683a" />
        <rect x="80" y="74" width="140" height="12" fill="#e2683a" />
        <rect x="104" y="44" width="8" height="22" rx="4" fill="var(--ill-metal)" />
        <rect x="188" y="44" width="8" height="22" rx="4" fill="var(--ill-metal)" />
        {[0, 1, 2, 3].map((r) =>
          [0, 1, 2, 3, 4].map((c) => (
            <rect key={`${r}${c}`} x={94 + c * 24} y={96 + r * 22} width="16" height="14" rx="3" fill={r === 1 && c === 2 ? '#14d34b' : 'var(--ill-road)'} />
          )),
        )}
      </g>
      <g className="ill-pop ill-fb">
        <circle cx="226" cy="162" r="30" fill="var(--ill-card)" stroke="var(--ill-metal)" strokeWidth="5" />
        <path d="M226 162 V144" stroke="var(--ill-ink)" strokeWidth="4" strokeLinecap="round" />
        <g className="ill-hand ill-vb" style={{ transformOrigin: '226px 162px' }}>
          <path d="M226 162 L240 170" stroke="#14d34b" strokeWidth="4" strokeLinecap="round" />
        </g>
      </g>
    </>
  );
}

/** Nazorat jurnali — jurnal daftari ustida lupa va qalqon. */
function AuditEmpty({ u }: P) {
  return (
    <>
      <Ground u={u} />
      <g className="ill-hop ill-fb">
        <rect x="88" y="44" width="124" height="150" rx="10" fill="#3a8fd6" />
        <rect x="100" y="44" width="112" height="150" rx="8" fill="var(--ill-card)" />
        {[70, 92, 114, 136, 158].map((y) => (
          <g key={y}>
            <circle cx="116" cy={y} r="4" fill="var(--ill-road)" />
            <path d={`M128 ${y} H196`} stroke="var(--ill-road)" strokeWidth="5" strokeLinecap="round" />
          </g>
        ))}
      </g>
      <g className="ill-pop ill-fb">
        <path d="M236 70 L266 82 V108 Q266 132 236 146 Q206 132 206 108 V82 Z" fill={u('green')} />
        <path d="M224 106 L233 115 L249 98" stroke="#002a30" strokeWidth="4.5" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      </g>
    </>
  );
}

/** Xizmatlar — narx yorliqlari. */
function ServicesEmpty({ u }: P) {
  return (
    <>
      <Ground u={u} />
      <g className="ill-hop ill-fb">
        <path d="M110 60 H190 L222 98 L190 136 H110 Z" fill={u('rugO')} transform="rotate(-12 166 98)" />
        <circle cx="202" cy="91" r="7" fill="var(--ill-card)" transform="rotate(-12 166 98)" />
        <text x="146" y="106" textAnchor="middle" {...TXT} fontSize="18" fill="#ffffff" transform="rotate(-12 166 98)">m²</text>
      </g>
      <g className="ill-drop ill-fb ill-d2">
        <path d="M100 124 H170 L198 156 L170 188 H100 Z" fill={u('rugB')} transform="rotate(8 150 156)" />
        <circle cx="181" cy="156" r="6" fill="var(--ill-card)" transform="rotate(8 150 156)" />
        <circle cx="134" cy="158.0" r="7" fill="#0a8f34" opacity=".55" transform="rotate(8 150 156)" />
      </g>
      <path d="M214 74 Q240 58 250 80" stroke="var(--ill-metal)" strokeWidth="2.5" fill="none" />
      <Star x={252} y={130} fill="#14d34b" className="ill-twinkle ill-fb" />
    </>
  );
}

/** Tartib-qoidalar — yopiq kitob, muqovada Cleanet belgisi. */
function RulesEmpty({ u }: P) {
  return (
    <>
      <Ground u={u} />
      <g className="ill-hop ill-fb">
        <rect x="108" y="44" width="110" height="148" rx="8" fill="#f4e3c3" />
        <rect x="100" y="40" width="110" height="148" rx="8" fill={u('green')} />
        <rect x="100" y="40" width="16" height="148" rx="6" fill="#0a8f34" />
        <rect x="132" y="66" width="60" height="10" rx="5" fill="#d9f5e4" opacity=".8" />
        <path d={DROP} fillRule="evenodd" transform="translate(162 120) scale(1.6) translate(-12 -12.4)" fill="#ffffff" />
        <path d="M176 40 V74 l8 -7 l8 7 V40" fill="#e2683a" />
      </g>
      <Star x={240} y={70} fill="#ffc83d" className="ill-twinkle ill-fb" />
    </>
  );
}

/* ---------------- SMS xabarnoma: har holat o'z rasmi ---------------- */

/** Telefon — SMS rasmlarining umumiy asosi (ekranida nima borligi holatni aytadi). */
function SmsPhone({ x = 0, children }: { x?: number; children?: ReactNode }) {
  return (
    <g transform={`translate(${x} 0)`}>
      <rect x="112" y="36" width="88" height="162" rx="16" fill="var(--ill-ink)" />
      <rect x="118" y="48" width="76" height="138" rx="10" fill="var(--ill-card)" />
      <rect x="146" y="40" width="20" height="4" rx="2" fill="var(--ill-card)" opacity=".5" />
      {children}
    </g>
  );
}

/** Matn hali yo'q — ekranda bo'sh (punktir) SMS pufagi, yonida qalam yozmoqchi. */
function SmsNoText({ u }: P) {
  return (
    <>
      <Ground u={u} />
      <g className="ill-hop ill-fb">
        <SmsPhone>
          <path d="M128 70 h44 a9 9 0 0 1 9 9 v12 a9 9 0 0 1 -9 9 h-30 l-9 8 v-8 h-5 a9 9 0 0 1 -9 -9 v-12 a9 9 0 0 1 9 -9 z" fill="none" stroke="var(--ill-road)" strokeWidth="3" strokeDasharray="5 5" />
          <rect x="128" y="128" width="56" height="8" rx="4" fill="var(--ill-road)" opacity=".5" />
          <rect x="128" y="144" width="40" height="8" rx="4" fill="var(--ill-road)" opacity=".5" />
        </SmsPhone>
      </g>
      <g className="ill-pop ill-fb">
        <path d="M214 120 L254 80 L266 92 L226 132 Z" fill="#ffc83d" />
        <path d="M254 80 L262 72 Q266 68 270 72 L274 76 Q278 80 274 84 L266 92 Z" fill="#e2683a" />
        <path d="M214 120 L208 138 L226 132 Z" fill="#f4e3c3" />
        <path d="M208 138 L211 129 L217 135 Z" fill="var(--ill-ink)" />
      </g>
    </>
  );
}

/** Matn Eskiz tekshiruvida — matn kartasi va sekin aylanayotgan qum soati. */
function SmsModeration({ u }: P) {
  return (
    <>
      <Ground u={u} />
      <g className="ill-hop ill-fb">
        <rect x="70" y="62" width="150" height="104" rx="18" fill="var(--ill-card)" stroke="var(--ill-road)" strokeWidth="3" />
        <path d="M100 166 v22 l20 -22" fill="var(--ill-card)" stroke="var(--ill-road)" strokeWidth="3" strokeLinejoin="round" />
        <rect x="92" y="88" width="96" height="10" rx="5" fill="var(--ill-road)" />
        <rect x="92" y="108" width="72" height="10" rx="5" fill="var(--ill-road)" />
        <rect x="92" y="128" width="84" height="10" rx="5" fill="var(--ill-road)" />
      </g>
      <g className="ill-pop ill-fb">
        <circle cx="228" cy="150" r="34" fill="#fff4d6" />
        <g className="ill-sway ill-vb" style={{ transformOrigin: '228px 150px' }}>
          <rect x="210" y="124" width="36" height="6" rx="3" fill="#b07a12" />
          <rect x="210" y="170" width="36" height="6" rx="3" fill="#b07a12" />
          <path d="M214 130 H242 L228 150 L242 170 H214 L228 150 Z" fill="#ffc83d" />
          <path d="M219 134 H237 L228 146 Z" fill="#f0b21f" />
          <path d="M228 154 L238 166 H218 Z" fill="#f0b21f" />
        </g>
      </g>
    </>
  );
}

/** Rozi mijoz yo'q — mijoz va hali belgilanmagan rozilik varag'i. */
function SmsNoConsent({ u }: P) {
  return (
    <>
      <Ground u={u} />
      <g className="ill-hop ill-fb">
        <Bust u={u} x={108} y={128} s={1} shirt="#ff9d5c" hair="#0b4a52" />
      </g>
      <g className="ill-pop ill-fb">
        <rect x="170" y="70" width="88" height="112" rx="10" fill="var(--ill-card)" stroke="var(--ill-road)" strokeWidth="3" />
        <rect x="184" y="88" width="20" height="20" rx="5" fill="none" stroke="#14d34b" strokeWidth="4" />
        <rect x="212" y="94" width="32" height="8" rx="4" fill="var(--ill-road)" />
        <rect x="184" y="122" width="60" height="7" rx="3.5" fill="var(--ill-road)" opacity=".6" />
        <rect x="184" y="138" width="46" height="7" rx="3.5" fill="var(--ill-road)" opacity=".6" />
        <path d="M184 164 q10 -10 20 0 t20 0" stroke="var(--ill-ink)" strokeWidth="3" fill="none" strokeLinecap="round" opacity=".5" />
      </g>
    </>
  );
}

/** Hammasi tayyor, jo'natma yo'q — tasdiqlangan matn va uchishga tayyor SMS. */
function SmsNoCampaigns({ u }: P) {
  return (
    <>
      <Ground u={u} />
      <g className="ill-hop ill-fb">
        <SmsPhone x={-30}>
          <path d="M128 70 h48 a9 9 0 0 1 9 9 v14 a9 9 0 0 1 -9 9 h-34 l-9 8 v-8 h-5 a9 9 0 0 1 -9 -9 v-14 a9 9 0 0 1 9 -9 z" fill="#14d34b" />
          <rect x="130" y="80" width="40" height="6" rx="3" fill="#ffffff" opacity=".9" />
          <rect x="130" y="91" width="26" height="6" rx="3" fill="#ffffff" opacity=".9" />
          <circle cx="178" cy="160" r="12" fill="#14d34b" />
          <path d="M172 160 l4 4 l8 -8" stroke="#ffffff" strokeWidth="3" fill="none" strokeLinecap="round" strokeLinejoin="round" />
        </SmsPhone>
      </g>
      <g className="ill-in-left ill-fb">
        <path d="M200 112 L274 80 L250 150 L236 128 Z" fill="#14d34b" />
        <path d="M236 128 L274 80 L226 122 Z" fill="#0a8f34" />
        <path d="M236 128 L240 146 L250 150 Z" fill="#0a8f34" />
        <path d="M188 136 q-14 8 -30 6 M196 152 q-12 6 -24 6" stroke="#14d34b" strokeWidth="3" fill="none" strokeLinecap="round" strokeDasharray="4 6" opacity=".6" />
      </g>
    </>
  );
}

/* ---------------- Bosh sahifa salomlashuv kartasi (rol bo'yicha) ---------------- */

/* ---------------- Bosh sahifa: har rolning PERSONAJI ---------------- */

/**
 * Uslub — VAZMIN yarim-yassi (foydalanuvchi uch namunadan tanlagan,
 * 2026-11-20): kontur YO'Q, hajm yumshoq soya bilan, gavda odam nisbatida,
 * ranglar kam (kiyim bitta oilada + bitta urg'u). Avvalgi qalin konturli,
 * katta boshli variant «multfilmga o'xshab ketgan» deb rad etilgan.
 */
const HERO_SKIN = '#f1c4a0';
const HERO_INK = '#2a1f1a';

type Look = {
  top: string;
  pants: string;
  shoes?: string;
  head: 'short' | 'bun' | 'cap' | 'helmet';
  hair?: string;
  hat?: string;
  headset?: boolean;
  glasses?: boolean;
  tie?: string;
  vest?: string;
  apron?: string;
  stripe?: string;
  gloves?: string;
};

function Limb({ from, to, color, hand }: { from: [number, number]; to: [number, number]; color: string; hand: string }) {
  return (
    <>
      <path d={`M${from[0]} ${from[1]} L${to[0]} ${to[1]}`} stroke={color} strokeWidth="11" strokeLinecap="round" />
      <circle cx={to[0]} cy={to[1]} r="5" fill={hand} />
    </>
  );
}

/** Ko'ylakning o'ng yarmidagi yumshoq soya — hajm konturisiz. */
const TORSO = 'M-23 -97 Q-23 -111 -9 -112 L9 -112 Q23 -111 23 -97 L20 -47 L-20 -47 Z';
const TORSO_SHADE = 'M6 -112 L9 -112 Q23 -111 23 -97 L20 -47 L5 -47 Z';

/**
 * To'liq bo'yli personaj. O'z koordinatasida oyoq — y 0, markaz — x 0,
 * boshi ~ y -151. `l`/`r` — kaftlar joyi, `front` — qo'ldagi buyum.
 */
function Character({
  x, y, s = 1, look, l = [-25, -61], r = [25, -61], front,
}: { x: number; y: number; s?: number; look: Look; l?: [number, number]; r?: [number, number]; front?: ReactNode }) {
  const hand = look.gloves ?? HERO_SKIN;
  const hair = look.hair ?? '#3a2d27';
  const shoes = look.shoes ?? '#15212f';
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <ellipse cx="0" cy="1" rx="30" ry="4" fill="#00261c" opacity=".22" />
      <rect x="-14" y="-53" width="12" height="52" rx="5" fill={look.pants} />
      <rect x="2" y="-53" width="12" height="52" rx="5" fill={look.pants} />
      <rect x="2" y="-53" width="12" height="52" rx="5" fill="#000" opacity=".12" />
      <ellipse cx="-9" cy="0" rx="10" ry="4.5" fill={shoes} />
      <ellipse cx="9" cy="0" rx="10" ry="4.5" fill={shoes} />
      <Limb from={[-21, -101]} to={l} color={look.top} hand={hand} />
      <rect x="-6" y="-123" width="12" height="14" rx="4" fill="#e2a982" />
      <path d={TORSO} fill={look.vest ? '#ffffff' : look.top} />
      {look.vest ? (
        <>
          <path d="M-23 -97 Q-23 -111 -9 -112 L-6 -112 L-6 -47 L-20 -47 Z" fill={look.vest} />
          <path d="M23 -97 Q23 -111 9 -112 L6 -112 L6 -47 L20 -47 Z" fill={look.vest} />
        </>
      ) : null}
      {look.stripe ? <path d="M-21 -72 H21" stroke={look.stripe} strokeWidth="4" /> : null}
      {look.tie ? (
        <>
          <path d="M-8 -112 L0 -95 L8 -112 Z" fill="#ffffff" />
          <path d="M0 -106 L-3 -101 L0 -77 L3 -101 Z" fill={look.tie} />
        </>
      ) : null}
      {look.apron ? (
        <>
          <path d="M-9 -112 L-12 -100 M9 -112 L12 -100" stroke={look.apron} strokeWidth="2.5" />
          <rect x="-15" y="-100" width="30" height="58" rx="7" fill={look.apron} />
        </>
      ) : null}
      <path d={TORSO_SHADE} fill="#000" opacity=".12" />
      <circle cx="0" cy="-135" r="16" fill={HERO_SKIN} />
      {look.head === 'bun' ? <circle cx="0" cy="-154" r="7" fill={hair} /> : null}
      {look.head === 'short' || look.head === 'bun' ? (
        <path d="M-16 -135 Q-17 -153 0 -153 Q17 -153 16 -137 Q8 -145 -2 -144 Q-11 -143 -16 -135 Z" fill={hair} />
      ) : null}
      {look.head === 'cap' ? (
        <>
          <path d="M-16 -137 Q-16 -154 0 -154 Q16 -154 16 -137 Z" fill={look.hat} />
          <path d="M2 -139 Q20 -141 25 -136 Q14 -133 2 -136 Z" fill={look.hat} />
          <path d="M2 -139 Q20 -141 25 -136 Q14 -133 2 -136 Z" fill="#000" opacity=".1" />
        </>
      ) : null}
      {look.head === 'helmet' ? (
        <>
          <path d="M-17 -138 Q-17 -157 0 -157 Q17 -157 17 -138 Z" fill={look.hat} />
          <rect x="-20" y="-140" width="40" height="5" rx="2.5" fill={look.hat} />
          <rect x="-20" y="-140" width="40" height="5" rx="2.5" fill="#000" opacity=".1" />
        </>
      ) : null}
      <g className="ill-blink ill-fb"><circle cx="-5.5" cy="-133" r="1.7" fill={HERO_INK} /></g>
      <g className="ill-blink ill-fb"><circle cx="5.5" cy="-133" r="1.7" fill={HERO_INK} /></g>
      <path d="M-4 -127 Q0 -124 4 -127" stroke="#a5654a" strokeWidth="1.6" fill="none" strokeLinecap="round" />
      {look.glasses ? (
        <g fill="none" stroke={HERO_INK} strokeWidth="1.4">
          <circle cx="-5.5" cy="-133" r="4.6" /><circle cx="5.5" cy="-133" r="4.6" /><path d="M-1 -133 H1" />
        </g>
      ) : null}
      {look.headset ? (
        <>
          <path d="M-17 -136 Q-17 -157 0 -157 Q17 -157 17 -136" stroke="#2b3440" strokeWidth="3" fill="none" strokeLinecap="round" />
          <rect x="-21" y="-141" width="7" height="12" rx="3.5" fill="#f4f6f8" />
          <rect x="14" y="-141" width="7" height="12" rx="3.5" fill="#f4f6f8" />
          <path d="M-17 -130 Q-15 -121 -6 -122" stroke="#2b3440" strokeWidth="1.8" fill="none" strokeLinecap="round" />
          <circle cx="-5" cy="-122" r="2" fill="#2b3440" />
        </>
      ) : null}
      <Limb from={[20, -103]} to={r} color={look.top} hand={hand} />
      {front}
    </g>
  );
}

/** Sahna osti — yumshoq soya (kontur va chiziq emas). */
function HeroFloor() {
  return <ellipse cx="190" cy="204" rx="130" ry="6" fill="#00261c" opacity=".16" />;
}

/** Rahbar — kostyumda, o'sib borayotgan grafikka ishora qiladi. */
function HeroOwner({ u }: P) {
  return (
    <>
      <HeroFloor />
      <g className="ill-rise">
        <path d="M206 146 L198 202 M262 146 L270 202" stroke="#dfe9e6" strokeWidth="4" strokeLinecap="round" />
        <rect x="166" y="50" width="132" height="98" rx="12" fill="#ffffff" filter={u('hsh')} />
        {[24, 38, 52, 70].map((h, i) => (
          <rect key={h} x={186 + i * 26} y={132 - h} width="16" height={h} rx="4" fill={['#d4f4de', '#a9e9bf', '#6fd996', '#19b856'][i]} />
        ))}
        <path d="M190 102 L216 88 L240 94 L280 66" stroke="#0f8a43" strokeWidth="2.6" fill="none" strokeLinecap="round" strokeLinejoin="round" />
        <circle cx="280" cy="66" r="3.5" fill="#0f8a43" />
      </g>
      <Character x={97} y={201} look={{ top: '#3f6ea8', pants: '#1f3550', head: 'short', tie: '#14b866' }} r={[39, -128]} />
    </>
  );
}

/** Operator — garnituradagi qiz, mijoz bilan yozishma. */
function HeroOperator({ u }: P) {
  return (
    <>
      <HeroFloor />
      <g className="ill-pop ill-fb">
        <path d="M168 44 h108 a12 12 0 0 1 12 12 v26 a12 12 0 0 1 -12 12 h-80 l-14 12 v-12 h-14 a12 12 0 0 1 -12 -12 v-26 a12 12 0 0 1 12 -12 z" fill="#ffffff" filter={u('hsh')} />
        <circle className="ill-dot ill-fb" cx="200" cy="69" r="5" fill="#19b856" />
        <circle className="ill-dot ill-fb ill-d2" cx="220" cy="69" r="5" fill="#19b856" />
        <circle className="ill-dot ill-fb ill-d3" cx="240" cy="69" r="5" fill="#19b856" />
      </g>
      <g className="ill-pop ill-fb ill-d2">
        <path d="M206 122 h78 a11 11 0 0 1 11 11 v18 a11 11 0 0 1 -11 11 h-10 v11 l-13 -11 h-55 a11 11 0 0 1 -11 -11 v-18 a11 11 0 0 1 11 -11 z" fill="#e3f8ea" filter={u('hsh')} />
        <path d="M220 141 h40 M220 151 h26" stroke="#7fa898" strokeWidth="3" strokeLinecap="round" />
        <path d="M268 146 l5 5 l9 -10" stroke="#0f8a43" strokeWidth="3" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      </g>
      <Character x={100} y={201} look={{ top: '#7b6fd6', pants: '#2d3550', head: 'bun', hair: '#4a2c1e', headset: true }} r={[30, -96]} />
    </>
  );
}

/** Kassir — jiletda, qo'lida pul, yonida kassa apparati. */
function HeroCashier({ u }: P) {
  const bills = (
    <g transform="translate(34 -116)">
      {[-26, -8, 10].map((a, i) => (
        <rect key={a} x="-8" y="-26" width="16" height="28" rx="2.5" transform={`rotate(${a})`} fill={['#4fcf7d', '#8fe3ac', '#2fbb63'][i]} />
      ))}
    </g>
  );
  return (
    <>
      <HeroFloor />
      <g className="ill-hop ill-fb">
        <rect x="200" y="78" width="76" height="38" rx="8" fill="#12302b" />
        <path d="M214 97 H262" stroke="#4fe08a" strokeWidth="3.5" strokeLinecap="round" strokeDasharray="7 5" />
        <rect x="231" y="116" width="14" height="12" fill="#2a4a44" />
        <path d="M184 128 H292 L302 186 H174 Z" fill="#f7fbf8" filter={u('hsh')} />
        <rect x="170" y="184" width="136" height="12" rx="4" fill="#dcebe2" />
        {[0, 1, 2, 3].map((c) =>
          [0, 1].map((rr) => <rect key={`${c}${rr}`} x={196 + c * 22} y={140 + rr * 20} width="15" height="11" rx="3" fill={rr ? '#8fe3ac' : '#19b856'} />),
        )}
      </g>
      <g className="ill-coin-in ill-fb"><Coin x={296} y={58} w={12} /></g>
      <Character x={96} y={201} look={{ top: '#ffffff', vest: '#d99a43', pants: '#34495e', head: 'short', hair: '#2b2320' }} r={[32, -112]} front={bills} />
    </>
  );
}

/** Haydovchi — kepkada, qo'l silkitadi, yonida tomida gilam ortilgan mashina. */
function HeroDriver({ u }: P) {
  return (
    <>
      <HeroFloor />
      <g className="ill-in-left ill-fb">
        <Van u={u} x={146} y={130} s={0.68} />
        <Roll u={u} x={162} y={114} s={0.6} c="O" />
        <Roll u={u} x={170} y={99} s={0.55} c="B" />
      </g>
      <Character x={90} y={201} look={{ top: '#2c4a6e', pants: '#1f2f45', head: 'cap', hat: '#ffffff', stripe: '#3fd67c' }} r={[32, -140]} />
    </>
  );
}

/** Yuvuvchi — kaska va qo'lqopda, cho'tka bilan gilamni ko'piklaydi. */
function HeroWasher({ u }: P) {
  return (
    <>
      <HeroFloor />
      <path d="M170 174 L290 174 L306 200 L154 200 Z" fill={u('rugO')} />
      <path d="M178 179 L286 179 L297 195 L167 195 Z" fill="none" stroke="#fff3e3" strokeWidth="2" opacity=".75" />
      {[[186, 180, 8], [206, 184, 6], [272, 182, 8], [288, 188, 5]].map(([cx, cy, r], i) => (
        <g key={cx} className={cn('ill-foam ill-fb', i % 2 && 'ill-d2')}><circle cx={cx} cy={cy} r={r} fill="#ffffff" /></g>
      ))}
      {[[198, 152], [256, 144], [236, 158]].map(([cx, cy], i) => (
        <circle key={cx} className={cn('ill-bub ill-fb', i === 1 && 'ill-d2', i === 2 && 'ill-d3')} cx={cx} cy={cy} r="4.5" fill="#ffffff" opacity=".9" />
      ))}
      <g className="ill-scrub ill-fb">
        <path d="M134 136 L208 178" stroke="#a8673f" strokeWidth="5" strokeLinecap="round" />
        <rect x="196" y="172" width="34" height="9" rx="4" fill="#19b856" transform="rotate(10 213 176)" />
      </g>
      <Character x={96} y={201} look={{ top: '#4a8fd6', pants: '#26405e', shoes: '#e9b53f', head: 'helmet', hat: '#f2c14e', gloves: '#f2c14e' }} r={[38, -66]} />
    </>
  );
}

/** Joyida yuvuvchi — mijoz uyi oldida, chelak va purkagich bilan. */
function HeroOnSite({ u }: P) {
  const bucket = (
    <g transform="translate(-27 -58)">
      <path d="M-11 0 H11 L8 22 H-8 Z" fill="#4a8fd6" />
      <path d="M-11 0 Q0 -11 11 0" stroke="#2b3440" strokeWidth="1.6" fill="none" />
      <circle cx="-4" cy="-1" r="4" fill="#ffffff" /><circle cx="4" cy="-3" r="5" fill="#ffffff" />
    </g>
  );
  const sprayer = (
    <g><rect x="31" y="-110" width="18" height="8" rx="3" fill="#19b856" /><rect x="46" y="-108" width="8" height="4" rx="2" fill="#2b3440" /></g>
  );
  return (
    <>
      <HeroFloor />
      <g className="ill-hop ill-fb">
        <g filter={u('hsh')}>
          <path d="M188 94 L246 50 L304 94 Z" fill="#e8825c" />
          <rect x="198" y="92" width="96" height="108" fill="#f7f4ee" />
        </g>
        <rect x="236" y="138" width="22" height="62" rx="3" fill="#b0714a" />
        <circle cx="253" cy="170" r="2" fill="#ffd25e" />
        <rect x="208" y="108" width="18" height="18" rx="3" fill={u('glass')} />
        <rect x="268" y="108" width="18" height="18" rx="3" fill={u('glass')} />
      </g>
      {[[156, 96], [166, 108], [150, 112]].map(([cx, cy], i) => (
        <g key={cx} className={cn('ill-drip ill-fb', i === 1 && 'ill-d2', i === 2 && 'ill-d3')}><circle cx={cx} cy={cy} r="3" fill="#cfeaff" /></g>
      ))}
      <Character x={92} y={201} look={{ top: '#4a8fd6', pants: '#26405e', shoes: '#e9b53f', head: 'helmet', hat: '#f2c14e', gloves: '#f2c14e' }}
        r={[36, -104]} l={[-27, -60]} front={<>{sprayer}{bucket}</>} />
    </>
  );
}

/** Qadoqlovchi — fartukda, qo'lida qadoqlangan buyum, yonida to'la javon. */
function HeroPackager({ u }: P) {
  return (
    <>
      <HeroFloor />
      <g className="ill-rise">
        <path d="M204 54 V202 M300 54 V202 M200 104 H304 M200 156 H304" stroke="#dfe9e6" strokeWidth="5" strokeLinecap="round" />
        <Pack u={u} x={210} y={76} s={0.52} c="O" /><Pack u={u} x={254} y={76} s={0.52} c="B" />
        <Pack u={u} x={210} y={128} s={0.52} c="B" /><Pack u={u} x={254} y={128} s={0.52} c="O" />
        <Pack u={u} x={232} y={180} s={0.52} c="O" />
      </g>
      <g className="ill-pop ill-fb">
        <circle cx="294" cy="44" r="12" fill="#ffffff" filter={u('hsh')} />
        <path d="M288 44 l4 4 l8 -9" stroke="#19b856" strokeWidth="2.8" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      </g>
      <Character x={98} y={201} look={{ top: '#3aa99f', apron: '#f3ead8', pants: '#26405e', head: 'short', hair: '#6b3e22' }}
        l={[-18, -80]} r={[18, -80]} front={<Pack u={u} x={-32} y={-94} s={0.8} c="O" />} />
    </>
  );
}

/** Super admin — noutbukda, ko'p korxonani boshqaradi. */
function HeroPlatform({ u }: P) {
  const laptop = (
    <g>
      <rect x="-24" y="-108" width="48" height="31" rx="3" fill="#e9eef6" />
      <rect x="-19" y="-104" width="38" height="22" rx="2" fill={u('glass')} />
      <rect x="-30" y="-78" width="60" height="6" rx="3" fill="#cfd8e6" />
    </g>
  );
  return (
    <>
      <HeroFloor />
      <circle cx="250" cy="54" r="15" fill="#ffffff" filter={u('hsh')} />
      <path d={DROP} fillRule="evenodd" transform="translate(250 54) scale(.66) translate(-12 -12.4)" fill="#19b856" />
      <path d="M250 70 L200 148 M250 70 L250 148 M250 70 L300 148" stroke="#ffffff" strokeWidth="2" strokeDasharray="4 5" opacity=".5" />
      <g className="ill-drop ill-fb"><Shop u={u} x={176} y={152} s={0.42} /></g>
      <g className="ill-drop ill-fb ill-d2"><Shop u={u} x={226} y={152} s={0.42} /></g>
      <g className="ill-drop ill-fb ill-d3"><Shop u={u} x={276} y={152} s={0.42} /></g>
      <Character x={96} y={201} look={{ top: '#4b4fc9', pants: '#26304a', head: 'short', hair: '#2b2320', glasses: true }}
        l={[-22, -80]} r={[22, -80]} front={laptop} />
    </>
  );
}

/** Lupa ostidagi buyum — sahifa sohasiga qarab (qidiruv natijasiz). */
function SearchSubject({ u, domain }: P & { domain: EmptyDomain }) {
  switch (domain) {
    case 'customers':
    case 'staff':
    case 'attendance':
      return <Bust u={u} x={104} y={142} s={0.8} shirt={domain === 'customers' ? '#ff9d5c' : '#2fe064'} hair="#0b4a52" />;
    case 'money':
    case 'expenses':
    case 'income':
    case 'cashbox':
    case 'payroll':
    case 'debts':
    case 'handover':
      return (
        <g>
          <ellipse cx="100" cy="196" rx="24" ry="7" fill="#f0b21f" />
          <rect x="76" y="176" width="48" height="20" fill="#ffc83d" />
          <ellipse cx="100" cy="176" rx="24" ry="7" fill="#ffd25e" />
          <ellipse cx="236" cy="196" rx="18" ry="6" fill="#f0b21f" />
          <rect x="218" y="186" width="36" height="10" fill="#ffc83d" />
          <ellipse cx="236" cy="186" rx="18" ry="6" fill="#ffd25e" />
        </g>
      );
    case 'vehicles':
      return <Van u={u} x={44} y={150} s={0.5} />;
    case 'reports':
      return (
        <g>
          <rect x="132" y="170" width="12" height="26" rx="3" fill="#7cc7f0" />
          <rect x="152" y="158" width="12" height="38" rx="3" fill="#14d34b" />
          <rect x="172" y="176" width="12" height="20" rx="3" fill="#ffc83d" />
        </g>
      );
    case 'requests':
    case 'calls':
      return <rect x="142" y="150" width="36" height="50" rx="8" fill="var(--ill-ink)" />;
    case 'quality':
    case 'complaints':
      return <rect x="138" y="150" width="44" height="50" rx="8" fill="var(--ill-card)" stroke="#ffc83d" strokeWidth="4" />;
    case 'companies':
      return <Shop u={u} x={132} y={146} s={0.46} />;
    case 'sms':
      // Lupa ostidagi yashil SMS pufagi — oq bo'lsa fonda yo'qolib ketardi.
      return (
        <g>
          <path d="M70 140 h70 a12 12 0 0 1 12 12 v22 a12 12 0 0 1 -12 12 h-46 l-14 12 v-12 h-10 a12 12 0 0 1 -12 -12 v-22 a12 12 0 0 1 12 -12 z" fill="#14d34b" />
          <rect x="72" y="156" width="56" height="7" rx="3.5" fill="#ffffff" opacity=".9" />
          <rect x="72" y="169" width="36" height="7" rx="3.5" fill="#ffffff" opacity=".9" />
        </g>
      );
    default:
      return (
        <>
          <Roll u={u} x={58} y={170} s={0.8} c="O" />
          <Roll u={u} x={168} y={174} s={0.7} c="P" />
        </>
      );
  }
}

function render(scene: SceneName, u: P['u'], evening: boolean, domain: EmptyDomain, item: CustomerItem): ReactNode {
  switch (scene) {
    case 'dutyStart': return <DutyStart u={u} evening={evening} />;
    case 'noWork': return <NoWork u={u} evening={evening} />;
    case 'dayDone': return <DayDone u={u} evening={evening} />;
    case 'returning': return <Returning u={u} />;
    case 'vanLoaded': return <VanLoaded u={u} />;
    case 'pauseFuel': return <Pause u={u} reason="fuel" />;
    case 'pauseLunch': return <Pause u={u} reason="lunch" />;
    case 'pauseRepair': return <Pause u={u} reason="repair" />;
    case 'pauseOther': return <Pause u={u} reason="other" />;
    case 'washDone': return <Wash u={u} done />;
    case 'washIdle': return <Wash u={u} done={false} />;
    case 'storageFull': return <Storage u={u} full />;
    case 'storageEmpty': return <Storage u={u} full={false} />;
    case 'customerReceived': return <CustomerReceived u={u} item={item} />;
    case 'customerWashing': return <CustomerWashing item={item} />;
    case 'customerReady': return <CustomerReady u={u} item={item} />;
    case 'customerDone': return <CustomerDone u={u} />;
    case 'customerOnWay': return <CustomerOnWay u={u} />;
    case 'empty': return <Empty u={u} />;
    case 'searchEmpty': return <SearchEmpty u={u} domain={domain} />;
    case 'ordersEmpty': return <OrdersEmpty u={u} />;
    case 'requestsEmpty': return <RequestsEmpty u={u} />;
    case 'messagesEmpty': return <MessagesEmpty u={u} />;
    case 'customersEmpty': return <CustomersEmpty u={u} />;
    case 'moneyEmpty': return <MoneyEmpty u={u} />;
    case 'staffEmpty': return <StaffEmpty u={u} />;
    case 'vehiclesEmpty': return <VehiclesEmpty />;
    case 'lossesEmpty': return <LossesEmpty u={u} />;
    case 'rewashEmpty': return <RewashEmpty u={u} />;
    case 'reportsEmpty': return <ReportsEmpty u={u} />;
    case 'companiesEmpty': return <CompaniesEmpty u={u} />;
    case 'rewardsEmpty': return <RewardsEmpty u={u} />;
    case 'expensesEmpty': return <ExpensesEmpty u={u} />;
    case 'incomeEmpty': return <IncomeEmpty u={u} />;
    case 'cashboxEmpty': return <CashboxEmpty u={u} />;
    case 'payrollEmpty': return <PayrollEmpty u={u} />;
    case 'debtsEmpty': return <DebtsEmpty u={u} />;
    case 'handoverEmpty': return <HandoverEmpty u={u} />;
    case 'callsEmpty': return <CallsEmpty u={u} />;
    case 'qualityEmpty': return <QualityEmpty u={u} />;
    case 'complaintsEmpty': return <ComplaintsEmpty u={u} />;
    case 'pickItem': return <PickItem u={u} />;
    case 'pickChat': return <PickChat u={u} />;
    case 'attendanceEmpty': return <AttendanceEmpty u={u} />;
    case 'auditEmpty': return <AuditEmpty u={u} />;
    case 'servicesEmpty': return <ServicesEmpty u={u} />;
    case 'rulesEmpty': return <RulesEmpty u={u} />;
    case 'smsNoText': return <SmsNoText u={u} />;
    case 'smsModeration': return <SmsModeration u={u} />;
    case 'smsNoConsent': return <SmsNoConsent u={u} />;
    case 'smsNoCampaigns': return <SmsNoCampaigns u={u} />;
    case 'heroOwner': return <HeroOwner u={u} />;
    case 'heroOperator': return <HeroOperator u={u} />;
    case 'heroCashier': return <HeroCashier u={u} />;
    case 'heroDriver': return <HeroDriver u={u} />;
    case 'heroWasher': return <HeroWasher u={u} />;
    case 'heroOnSite': return <HeroOnSite u={u} />;
    case 'heroPackager': return <HeroPackager u={u} />;
    case 'heroPlatform': return <HeroPlatform u={u} />;
    case 'notFound': return <NotFound u={u} />;
    case 'mapEmpty': return <MapEmpty u={u} />;
  }
}

export function SceneIllustration({
  scene,
  domain = 'general',
  className,
  blob = true,
  item = 'carpet',
}: {
  scene: SceneName;
  /** Mijoz sahnalarida buyum turi (gilam / ko'rpa / parda). */
  item?: CustomerItem;
  /** Sahifa sohasi — qidiruv rasmida lupa ostidagi buyum. */
  domain?: EmptyDomain;
  className?: string;
  /** Orqadagi yumshoq dog' (bo'sh holatda bor, karta ichida kerak emas). */
  blob?: boolean;
}) {
  const raw = useId();
  const id = `ill${raw.replace(/[^a-zA-Z0-9]/g, '')}`;
  const u = (name: string) => `url(#${id}${name})`;
  const blobFill = scene.startsWith('wash') || scene === 'customerWashing' ? 'var(--ill-blob2)' : 'var(--ill-blob)';
  return (
    <svg
      viewBox="0 0 320 220"
      aria-hidden
      focusable="false"
      className={cn('ill block h-auto w-full overflow-hidden', className)}
    >
      <Defs id={id} />
      {blob ? <path d={BLOB} fill={blobFill} /> : null}
      {render(scene, u, isEvening(), domain, item)}
    </svg>
  );
}
