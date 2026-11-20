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

function CustomerWashing({ u }: P) {
  return (
    <>
      <ellipse cx="160" cy="196" rx="132" ry="8" fill="var(--ill-shadow)" filter={u('blur')} />
      <path d="M64 118 L256 118 L278 188 L42 188 Z" fill={u('rugO')} />
      <path d="M80 128 L240 128 L256 178 L64 178 Z" fill="none" stroke="#ffe0bd" strokeWidth="3" />
      <path d="M160 136 L182 153 L160 170 L138 153 Z" fill="#ffe0bd" />
      <path d="M42 188 v7 M58 188 v7 M74 188 v7 M246 188 v7 M262 188 v7 M278 188 v7" stroke="#e2683a" strokeWidth="2.5" strokeLinecap="round" />
      <g className="ill-foam ill-fb"><circle cx="104" cy="140" r="14" fill="#fff" /><circle cx="120" cy="134" r="10" fill="#fff" /><circle cx="92" cy="132" r="8" fill="#fff" /></g>
      <g className="ill-foam ill-fb ill-d2"><circle cx="214" cy="148" r="15" fill="#fff" /><circle cx="232" cy="156" r="10" fill="#fff" /><circle cx="200" cy="158" r="9" fill="#fff" /></g>
      <g className="ill-foam ill-fb ill-d3"><circle cx="150" cy="172" r="10" fill="#fff" /><circle cx="166" cy="176" r="8" fill="#fff" /></g>
      <g className="ill-scrub ill-fb">
        <rect x="152" y="58" width="9" height="58" rx="4" fill="#a0522d" transform="rotate(20 156 87)" />
        <rect x="126" y="108" width="64" height="18" rx="7" fill="#14d34b" />
        <rect x="126" y="108" width="64" height="7" rx="3" fill="#3ee36e" />
        <path d="M132 126 v6 M142 126 v6 M152 126 v6 M162 126 v6 M172 126 v6 M182 126 v6" stroke="#0b4a52" strokeWidth="2.5" strokeLinecap="round" />
      </g>
      <circle className="ill-bub ill-fb" cx="96" cy="112" r="5" fill="#fff" stroke="#8fd0ff" strokeWidth="1.5" />
      <circle className="ill-bub ill-fb ill-d2" cx="226" cy="122" r="6" fill="#fff" stroke="#8fd0ff" strokeWidth="1.5" />
      <circle className="ill-bub ill-fb ill-d3" cx="200" cy="112" r="4" fill="#fff" stroke="#8fd0ff" strokeWidth="1.5" />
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

/* ---------------- Bosh sahifa salomlashuv kartasi (rol bo'yicha) ---------------- */

/* ---------------- Bosh sahifa: har rolning PERSONAJI ---------------- */

const INK = '#0b2a2e';
/** Kontur — yashil kartaning ikkala mavzusida ham personaj fonga qo'shilmasin. */
const OL = { stroke: INK, strokeWidth: 2.4, strokeLinejoin: 'round' as const };

type Look = {
  top: string;
  pants: string;
  shoes: string;
  head: 'short' | 'bun' | 'cap' | 'helmet' | 'curly';
  hair?: string;
  hat?: string;
  headset?: boolean;
  glasses?: boolean;
  tie?: string;
  vest?: string;
  apron?: string;
  hood?: boolean;
  gloves?: string;
};

/** Qo'l: kontur + rang, oxirida kaft (yoki qo'lqop). */
function Limb({ from, to, color, hand }: { from: [number, number]; to: [number, number]; color: string; hand: string }) {
  const d = `M${from[0]} ${from[1]} L${to[0]} ${to[1]}`;
  return (
    <>
      <path d={d} stroke={INK} strokeWidth="18.5" strokeLinecap="round" />
      <path d={d} stroke={color} strokeWidth="14" strokeLinecap="round" />
      <circle cx={to[0]} cy={to[1]} r="7.5" fill={hand} {...OL} />
    </>
  );
}

/**
 * To'liq bo'yli personaj. O'z koordinatasida oyoq — y 0, markaz — x 0,
 * boshi ~ y -172. `l`/`r` — kaftlar joyi, `front` — qo'ldagi buyum
 * (personaj koordinatasida, qo'llardan keyin chiziladi).
 */
function Character({
  u, x, y, s = 1, look, l = [-36, -62], r = [36, -62], front, flip,
}: P & { x: number; y: number; s?: number; look: Look; l?: [number, number]; r?: [number, number]; front?: ReactNode; flip?: boolean }) {
  const skin = u('skin');
  const hand = look.gloves ?? skin;
  const hairC = look.hair ?? '#3a2a20';
  return (
    <g transform={`translate(${x} ${y}) scale(${flip ? -s : s} ${s})`}>
      <ellipse cx="0" cy="-1" rx="44" ry="6" fill="var(--ill-shadow)" filter={u('blur')} />
      <rect x="-19" y="-58" width="15" height="52" rx="7" fill={look.pants} {...OL} />
      <rect x="4" y="-58" width="15" height="52" rx="7" fill={look.pants} {...OL} />
      <ellipse cx="-13" cy="-6" rx="13" ry="6.5" fill={look.shoes} {...OL} />
      <ellipse cx="13" cy="-6" rx="13" ry="6.5" fill={look.shoes} {...OL} />
      <rect x="-7" y="-128" width="14" height="16" rx="5" fill="#e3a074" {...OL} />
      <rect x="-33" y="-118" width="66" height="70" rx="24" fill={look.top} {...OL} />
      {look.vest ? (
        <>
          <path d="M-10 -117 H10 V-50 H-10 Z" fill="#ffffff" />
          <path d="M-33 -94 Q-33 -118 -9 -118 L-10 -48 H-26 Q-33 -48 -33 -60 Z" fill={look.vest} {...OL} />
          <path d="M33 -94 Q33 -118 9 -118 L10 -48 H26 Q33 -48 33 -60 Z" fill={look.vest} {...OL} />
        </>
      ) : null}
      {look.tie ? (
        <>
          <path d="M-13 -117 L0 -96 L13 -117 Z" fill="#ffffff" />
          <path d="M0 -112 L-6 -106 L0 -78 L6 -106 Z" fill={look.tie} {...OL} strokeWidth={1.6} />
        </>
      ) : null}
      {look.apron ? (
        <>
          <path d="M-14 -118 L-16 -104 M14 -118 L16 -104" stroke={INK} strokeWidth="2.4" />
          <rect x="-24" y="-104" width="48" height="66" rx="10" fill={look.apron} {...OL} />
          <rect x="-12" y="-80" width="24" height="14" rx="4" fill="none" stroke={INK} strokeWidth="1.8" opacity=".5" />
        </>
      ) : null}
      {look.hood ? <path d="M-22 -116 Q0 -102 22 -116" stroke="#ffffff" strokeWidth="3" fill="none" opacity=".6" /> : null}
      <circle cx="-24" cy="-147" r="5.5" fill="#e9a77c" {...OL} />
      <circle cx="24" cy="-147" r="5.5" fill="#e9a77c" {...OL} />
      {look.head === 'bun' ? <circle cx="0" cy="-178" r="11" fill={hairC} {...OL} /> : null}
      <circle cx="0" cy="-149" r="24" fill={skin} {...OL} />
      {look.head === 'short' || look.head === 'bun' ? (
        <path d="M-24 -150 Q-25 -175 0 -175 Q25 -175 24 -150 Q16 -163 -2 -161 Q-16 -160 -24 -150 Z" fill={hairC} {...OL} />
      ) : null}
      {look.head === 'curly' ? (
        <path d="M-25 -148 Q-30 -160 -22 -166 Q-20 -178 -8 -176 Q0 -184 9 -177 Q22 -178 23 -166 Q30 -158 25 -148 Q14 -160 0 -159 Q-14 -160 -25 -148 Z" fill={hairC} {...OL} />
      ) : null}
      {look.head === 'cap' ? (
        <>
          <path d="M-25 -151 Q-24 -176 0 -176 Q24 -176 25 -151 Z" fill={look.hat} {...OL} />
          <path d="M2 -154 Q30 -157 38 -149 Q22 -145 2 -149 Z" fill={look.hat} {...OL} />
        </>
      ) : null}
      {look.head === 'helmet' ? (
        <>
          <path d="M-25 -152 Q-25 -179 0 -179 Q25 -179 25 -152 Z" fill={look.hat} {...OL} />
          <rect x="-30" y="-155" width="60" height="7" rx="3.5" fill={look.hat} {...OL} />
          <path d="M0 -178 V-156" stroke={INK} strokeWidth="2" opacity=".35" />
        </>
      ) : null}
      <g className="ill-blink ill-fb"><ellipse cx="-8" cy="-147" rx="2.5" ry="3.3" fill={INK} /></g>
      <g className="ill-blink ill-fb"><ellipse cx="8" cy="-147" rx="2.5" ry="3.3" fill={INK} /></g>
      <circle cx="-14" cy="-138" r="4.2" fill="#ff8f7a" opacity=".45" />
      <circle cx="14" cy="-138" r="4.2" fill="#ff8f7a" opacity=".45" />
      <path d="M-7 -137 Q0 -131 7 -137" stroke={INK} strokeWidth="2.4" fill="none" strokeLinecap="round" />
      {look.glasses ? (
        <g fill="none" stroke={INK} strokeWidth="2.2">
          <circle cx="-8" cy="-147" r="7" /><circle cx="8" cy="-147" r="7" /><path d="M-1 -147 H1" />
        </g>
      ) : null}
      {look.headset ? (
        <>
          <path d="M-27 -150 Q-27 -181 0 -181 Q27 -181 27 -150" stroke={INK} strokeWidth="5" fill="none" strokeLinecap="round" />
          <rect x="-33" y="-157" width="11" height="18" rx="5" fill="#ffffff" {...OL} />
          <rect x="22" y="-157" width="11" height="18" rx="5" fill="#ffffff" {...OL} />
          <path d="M-27 -141 Q-24 -127 -9 -129" stroke={INK} strokeWidth="2.6" fill="none" strokeLinecap="round" />
          <circle cx="-8" cy="-129" r="3.2" fill={INK} />
        </>
      ) : null}
      <Limb from={[-25, -104]} to={l} color={look.top} hand={hand} />
      <Limb from={[25, -104]} to={r} color={look.top} hand={hand} />
      {front}
    </g>
  );
}

/** Personaj ortidagi yumshoq yorug'lik — to'q yashil kartada ham ajralib tursin. */
function Halo({ x, y = 120, r = 82 }: { x: number; y?: number; r?: number }) {
  return <circle cx={x} cy={y} r={r} fill="#ffffff" opacity=".09" />;
}

/** Rahbar — kostyumda, o'sib borayotgan grafikka ishora qiladi. */
function HeroOwner({ u }: P) {
  const bars = [30, 46, 62, 82];
  return (
    <>
      <Halo x={92} />
      <g className="ill-rise">
        <path d="M204 146 L194 202 M270 146 L280 202" stroke="#d7e6e2" strokeWidth="5" strokeLinecap="round" />
        <rect x="166" y="40" width="140" height="108" rx="14" fill="#ffffff" {...OL} />
        {bars.map((h, i) => (
          <rect key={h} x={184 + i * 28} y={134 - h} width="18" height={h} rx="4" fill={i === 3 ? '#14d34b' : '#9fe6b4'} />
        ))}
        <path d="M188 104 L216 86 L242 94 L284 58" stroke="#ff9f43" strokeWidth="4" fill="none" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M272 56 L286 56 L284 70" stroke="#ff9f43" strokeWidth="4" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      </g>
      <g className="ill-coin-in ill-fb"><Coin x={292} y={176} w={14} /></g>
      <Character u={u} x={92} y={204} look={{ top: '#3f6fd8', pants: '#24407e', shoes: '#1d2a3a', head: 'short', hair: '#2b2320', tie: '#14d34b' }}
        r={[56, -126]} l={[-34, -64]} />
      <Star x={150} y={30} fill="#ffc83d" className="ill-twinkle ill-fb" />
    </>
  );
}

/** Operator — garnituradagi qiz, mijoz bilan yozishma. */
function HeroOperator({ u }: P) {
  return (
    <>
      <Halo x={94} />
      <g className="ill-pop ill-fb">
        <path d="M168 40 h112 a14 14 0 0 1 14 14 v28 a14 14 0 0 1 -14 14 h-82 l-16 14 v-14 h-14 a14 14 0 0 1 -14 -14 v-28 a14 14 0 0 1 14 -14 z" fill="#ffffff" {...OL} />
        <circle className="ill-dot ill-fb" cx="200" cy="68" r="6" fill="#14d34b" />
        <circle className="ill-dot ill-fb ill-d2" cx="222" cy="68" r="6" fill="#14d34b" />
        <circle className="ill-dot ill-fb ill-d3" cx="244" cy="68" r="6" fill="#14d34b" />
      </g>
      <g className="ill-pop ill-fb ill-d2">
        <path d="M206 120 h80 a12 12 0 0 1 12 12 v20 a12 12 0 0 1 -12 12 h-10 v12 l-14 -12 h-56 a12 12 0 0 1 -12 -12 v-20 a12 12 0 0 1 12 -12 z" fill="#c8f3d6" {...OL} />
        <path d="M222 141 h44 M222 152 h28" stroke={INK} strokeWidth="3" strokeLinecap="round" opacity=".55" />
        <path d="M272 147 l5 5 l9 -10" stroke="#0a8f34" strokeWidth="3.4" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      </g>
      <Character u={u} x={94} y={204} look={{ top: '#8b5cf6', pants: '#3b3577', shoes: '#1d2a3a', head: 'bun', hair: '#4a2c1e', headset: true }}
        r={[44, -100]} l={[-34, -64]} />
    </>
  );
}

/** Kassir — jiletda, qo'lida pul, yonida kassa apparati. */
function HeroCashier({ u }: P) {
  const bills = (
    <g transform="translate(46 -120)">
      {[-28, -10, 8].map((a, i) => (
        <rect key={a} x="-10" y="-30" width="20" height="34" rx="3" transform={`rotate(${a})`} fill={i === 1 ? '#7ee8a7' : '#3ee36e'} {...OL} strokeWidth={1.8} />
      ))}
    </g>
  );
  return (
    <>
      <Halo x={88} />
      <g className="ill-hop ill-fb">
        <rect x="200" y="78" width="78" height="38" rx="8" fill="#002a30" {...OL} />
        <path d="M214 97 H264" stroke="#3ee36e" strokeWidth="4" strokeLinecap="round" strokeDasharray="7 5" />
        <rect x="232" y="116" width="14" height="12" fill="#0b4a52" />
        <path d="M184 128 H294 L304 186 H174 Z" fill="#f4fbf6" {...OL} />
        <rect x="168" y="184" width="142" height="14" rx="4" fill="#cfe7d7" {...OL} />
        {[0, 1, 2, 3].map((c) =>
          [0, 1].map((r) => <rect key={`${c}${r}`} x={196 + c * 23} y={140 + r * 20} width="16" height="12" rx="3.5" fill="#14d34b" />),
        )}
      </g>
      <g className="ill-coin-in ill-fb"><Coin x={300} y={56} w={13} /></g>
      <Character u={u} x={88} y={204} look={{ top: '#ffffff', vest: '#ff9f43', pants: '#3a4a5c', shoes: '#1d2a3a', head: 'curly', hair: '#2b2320' }}
        r={[46, -120]} l={[-34, -64]} front={bills} />
    </>
  );
}

/** Haydovchi — kepkada, qo'l silkitadi, yonida tomida gilam ortilgan mashina. */
function HeroDriver({ u }: P) {
  return (
    <>
      <Halo x={84} />
      <g className="ill-in-left ill-fb">
        <Van u={u} x={146} y={130} s={0.68} />
        <Roll u={u} x={162} y={114} s={0.6} c="O" />
        <Roll u={u} x={170} y={99} s={0.55} c="B" />
      </g>
      <Character u={u} x={84} y={204} look={{ top: u('jacket'), pants: '#26405e', shoes: '#1d2a3a', head: 'cap', hat: '#ffffff' }}
        r={[46, -146]} l={[-34, -64]} />
    </>
  );
}

/** Yuvuvchi — kaska, qo'lqop, cho'tka bilan gilamni ko'piklaydi. */
function HeroWasher({ u }: P) {
  return (
    <>
      <Halo x={90} />
      <path d="M168 172 L292 172 L310 200 L150 200 Z" fill={u('rugO')} {...OL} />
      <path d="M176 178 L288 178 L300 194 L164 194 Z" fill="none" stroke="#fff3e3" strokeWidth="2.5" opacity=".8" />
      <path d="M230 178 L246 186 L230 194 L214 186 Z" fill="#fff3e3" opacity=".85" />
      {[[184, 178, 9], [204, 182, 7], [272, 180, 9], [288, 186, 6]].map(([cx, cy, r], i) => (
        <g key={cx} className={cn('ill-foam ill-fb', i % 2 && 'ill-d2')}><circle cx={cx} cy={cy} r={r} fill="#ffffff" /></g>
      ))}
      {[[196, 150], [258, 142], [236, 156]].map(([cx, cy], i) => (
        <circle key={cx} className={cn('ill-bub ill-fb', i === 1 && 'ill-d2', i === 2 && 'ill-d3')} cx={cx} cy={cy} r="5" fill="#ffffff" stroke="#bfe6ff" strokeWidth="1.5" />
      ))}
      <g className="ill-scrub ill-fb">
        <path d="M142 128 L214 176" stroke="#b5643a" strokeWidth="6" strokeLinecap="round" />
        <rect x="200" y="170" width="38" height="10" rx="4" fill="#14d34b" {...OL} transform="rotate(10 219 175)" />
      </g>
      <Character u={u} x={90} y={204} look={{ top: u('jacketB'), pants: '#26405e', shoes: '#ffc83d', head: 'helmet', hat: '#ffc83d', gloves: '#ffc83d' }}
        r={[52, -76]} l={[-34, -66]} />
    </>
  );
}

/** Joyida yuvuvchi — mijoz uyi oldida, chelak va purkagich bilan. */
function HeroOnSite({ u }: P) {
  const bucket = (
    <g transform="translate(-40 -70)">
      <path d="M-14 0 H14 L10 28 H-10 Z" fill="#5fb3f5" {...OL} />
      <path d="M-14 0 Q0 -14 14 0" stroke={INK} strokeWidth="2.2" fill="none" />
      <circle cx="-6" cy="-2" r="5" fill="#ffffff" /><circle cx="4" cy="-4" r="6" fill="#ffffff" />
    </g>
  );
  return (
    <>
      <Halo x={86} />
      <g className="ill-hop ill-fb">
        <path d="M184 92 L246 46 L308 92 Z" fill="#ff8a5b" {...OL} />
        <rect x="194" y="90" width="104" height="110" fill="var(--ill-card)" {...OL} />
        <rect x="236" y="134" width="26" height="66" rx="3" fill="#b5643a" {...OL} />
        <circle cx="256" cy="168" r="2.5" fill="#ffd25e" />
        <rect x="206" y="108" width="20" height="20" rx="3" fill={u('glass')} {...OL} />
        <rect x="270" y="108" width="20" height="20" rx="3" fill={u('glass')} {...OL} />
      </g>
      {[[160, 120], [170, 132], [152, 136]].map(([cx, cy], i) => (
        <g key={cx} className={cn('ill-drip ill-fb', i === 1 && 'ill-d2', i === 2 && 'ill-d3')}><circle cx={cx} cy={cy} r="3.4" fill="#bfe6ff" /></g>
      ))}
      <Character u={u} x={86} y={204} look={{ top: u('jacketB'), pants: '#26405e', shoes: '#ffc83d', head: 'helmet', hat: '#ffc83d', gloves: '#ffc83d' }}
        r={[50, -104]} l={[-36, -60]}
        front={<g><rect x="46" y="-114" width="22" height="10" rx="3" fill="#14d34b" {...OL} /><rect x="62" y="-112" width="10" height="5" rx="2" fill={INK} /></g>}
      />
      <g transform="translate(86 204)">{bucket}</g>
    </>
  );
}

/** Qadoqlovchi — fartukda, qo'lida qadoqlangan buyum, yonida to'la javon. */
function HeroPackager({ u }: P) {
  return (
    <>
      <Halo x={92} />
      <g className="ill-rise">
        <path d="M204 52 V202 M300 52 V202" stroke="#d7e6e2" strokeWidth="6" strokeLinecap="round" />
        <path d="M200 104 H304 M200 156 H304" stroke="#d7e6e2" strokeWidth="6" strokeLinecap="round" />
        <Pack u={u} x={210} y={74} s={0.52} c="O" /><Pack u={u} x={254} y={74} s={0.52} c="B" />
        <Pack u={u} x={210} y={126} s={0.52} c="B" /><Pack u={u} x={254} y={126} s={0.52} c="O" />
        <Pack u={u} x={232} y={178} s={0.52} c="O" />
      </g>
      <g className="ill-pop ill-fb">
        <circle cx="296" cy="44" r="13" fill="#14d34b" {...OL} />
        <path d="M290 44 l4 4 l8 -9" stroke="#fff" strokeWidth="3" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      </g>
      <Character u={u} x={92} y={204} look={{ top: '#2bb3a3', apron: '#fff3d6', pants: '#26405e', shoes: '#1d2a3a', head: 'short', hair: '#6b3e22' }}
        l={[-24, -84]} r={[24, -84]}
        front={<Pack u={u} x={-42} y={-100} s={1.05} c="O" />} />
    </>
  );
}

/** Super admin — noutbukda, ko'p korxonani boshqaradi. */
function HeroPlatform({ u }: P) {
  const laptop = (
    <g>
      <rect x="-32" y="-116" width="64" height="40" rx="4" fill="#e7eefc" {...OL} />
      <rect x="-26" y="-110" width="52" height="28" rx="2" fill={u('glass')} />
      <rect x="-40" y="-78" width="80" height="8" rx="3" fill="#c9d4e6" {...OL} />
    </g>
  );
  const shop = (x: number, y: number) => <Shop u={u} x={x} y={y} s={0.42} />;
  return (
    <>
      <Halo x={90} />
      <circle cx="250" cy="52" r="16" fill="#14d34b" {...OL} />
      <path d={DROP} fillRule="evenodd" transform="translate(250 52) scale(.7) translate(-12 -12.4)" fill="#ffffff" />
      <g stroke="#ffffff" strokeWidth="2.5" strokeDasharray="4 5" opacity=".65">
        <path d="M250 68 L200 146 M250 68 L250 146 M250 68 L300 146" />
      </g>
      <g className="ill-drop ill-fb">{shop(176, 150)}</g>
      <g className="ill-drop ill-fb ill-d2">{shop(226, 150)}</g>
      <g className="ill-drop ill-fb ill-d3">{shop(276, 150)}</g>
      <Character u={u} x={90} y={204} look={{ top: '#4f46e5', hood: true, pants: '#26304a', shoes: '#1d2a3a', head: 'short', hair: '#2b2320', glasses: true }}
        l={[-30, -82]} r={[30, -82]} front={laptop} />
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
    case 'companies':
      return <Shop u={u} x={132} y={146} s={0.46} />;
    default:
      return (
        <>
          <Roll u={u} x={58} y={170} s={0.8} c="O" />
          <Roll u={u} x={168} y={174} s={0.7} c="P" />
        </>
      );
  }
}

function render(scene: SceneName, u: P['u'], evening: boolean, domain: EmptyDomain): ReactNode {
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
    case 'customerWashing': return <CustomerWashing u={u} />;
    case 'customerOnWay': return <CustomerOnWay u={u} />;
    case 'empty': return <Empty u={u} />;
    case 'searchEmpty': return <SearchEmpty u={u} domain={domain} />;
    case 'ordersEmpty': return <OrdersEmpty u={u} />;
    case 'requestsEmpty': return <RequestsEmpty u={u} />;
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
    case 'attendanceEmpty': return <AttendanceEmpty u={u} />;
    case 'auditEmpty': return <AuditEmpty u={u} />;
    case 'servicesEmpty': return <ServicesEmpty u={u} />;
    case 'rulesEmpty': return <RulesEmpty u={u} />;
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
}: {
  scene: SceneName;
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
      {render(scene, u, isEvening(), domain)}
    </svg>
  );
}
