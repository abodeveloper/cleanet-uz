import { useId, type ReactNode } from 'react';
import { cn } from '@/lib/utils';
import type { CustomerStageSceneKey } from './customer-stage-scene';

/**
 * Mijoz Kabinetidagi bosqich rasmlari — REALISTIK hajmli uslub (2026-11-23,
 * foydalanuvchi bilan kelishilgan: Uzum/Yandex 3D ikonkalari naqshi, oq
 * Chevrolet Labo, to'qima teksturali gilamlar). Avvalgi yassi/multfilm
 * variantlar «bachkana» deb rad etilgan: yulduzcha, tezlik chiziqlari,
 * o'yinchoq uy va katta ko'zli yuz QO'SHILMAYDI.
 *
 * Qaysi rasm — serverdan (`stageScene`, `customerStageScene`): faqat u
 * olib ketish turini va gilam mashinaga olinganini biladi.
 * Harakat — faqat real narsa: g'ildirak, kuzov tebranishi, cho'tka va
 * ko'pik, soat strelkasi; tugagan bosqichda belgi bir marta chiqadi.
 * «Kamroq harakat»da hammasi qimirlamaydi.
 */

const MINT = '#cdeee0';

const CSS = `
@keyframes csa-sus{0%,100%{transform:translateY(0)}25%{transform:translateY(-1.6px)}55%{transform:translateY(.6px)}80%{transform:translateY(-.8px)}}
@keyframes csa-vib{0%,100%{transform:translateY(0)}50%{transform:translateY(-.9px)}}
@keyframes csa-rot{to{transform:rotate(360deg)}}
@keyframes csa-scrub{0%,100%{transform:translateX(0)}50%{transform:translateX(30px)}}
@keyframes csa-foam{0%{opacity:0;transform:scale(.5)}30%{opacity:.95}100%{opacity:0;transform:scale(1.1) translateY(-10px)}}
@keyframes csa-pop{0%{transform:scale(0)}70%{transform:scale(1.08)}100%{transform:scale(1)}}
@keyframes csa-breathe{0%,100%{transform:translateY(0)}50%{transform:translateY(-2px)}}
@keyframes csa-push{0%,100%{transform:translateX(0)}50%{transform:translateX(6px)}}
.csa-sus{animation:csa-sus 1.1s ease-in-out infinite}
.csa-vib{animation:csa-vib .37s ease-in-out infinite}
.csa-rot{transform-box:fill-box;transform-origin:center;animation:csa-rot .55s linear infinite}
.csa-hand{animation:csa-rot 6s linear infinite}
.csa-scrub{animation:csa-scrub 1.6s ease-in-out infinite}
.csa-foam{transform-box:fill-box;transform-origin:center;animation:csa-foam 2.2s ease-out infinite}
.csa-pop{transform-box:fill-box;transform-origin:center;animation:csa-pop .7s ease-out both .3s}
.csa-breathe{animation:csa-breathe 3s ease-in-out infinite}
.csa-push{animation:csa-push 1.8s ease-in-out infinite}
@media (prefers-reduced-motion:reduce){.csa *{animation:none!important}}
`;

type P = { p: string };
const url = (p: string, n: string) => `url(#${p}${n})`;

function Defs({ p }: P) {
  const id = (n: string) => `${p}${n}`;
  return (
    <defs>
      <pattern id={id('weave')} width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(35)">
        <path d="M0 1.5h6M0 4.5h6" stroke="#000" strokeOpacity=".10" />
        <path d="M1.5 0v6" stroke="#fff" strokeOpacity=".10" />
      </pattern>
      <pattern id={id('dust')} width="9" height="9" patternUnits="userSpaceOnUse">
        <circle cx="2" cy="3" r=".9" fill="#5a4a3a" fillOpacity=".35" />
        <circle cx="7" cy="7" r=".7" fill="#5a4a3a" fillOpacity=".3" />
      </pattern>
      <linearGradient id={id('roll')} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#fff" stopOpacity=".38" />
        <stop offset=".28" stopColor="#fff" stopOpacity=".05" />
        <stop offset=".7" stopColor="#000" stopOpacity=".12" />
        <stop offset="1" stopColor="#000" stopOpacity=".38" />
      </linearGradient>
      <radialGradient id={id('capR')} cx="42%" cy="40%" r="62%">
        <stop offset="0" stopColor="#fff" stopOpacity=".25" />
        <stop offset="1" stopColor="#000" stopOpacity=".35" />
      </radialGradient>
      <Lin id={id('panel')} stops={[['0', '#fdfdfd'], ['.55', '#eef1f3'], ['1', '#cfd6db']]} />
      <Lin id={id('cabS')} stops={[['0', '#fff'], ['.5', '#f1f3f5'], ['1', '#cdd4d9']]} />
      <Lin id={id('cabFr')} h stops={[['0', '#e2e7eb'], ['1', '#b3bdc5']]} />
      <linearGradient id={id('glass')} x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor="#3d5566" />
        <stop offset=".55" stopColor="#22323e" />
        <stop offset="1" stopColor="#16222b" />
      </linearGradient>
      <linearGradient id={id('refl')} x1="0" y1="0" x2="1" y2="0">
        <stop offset="0" stopColor="#fff" stopOpacity="0" />
        <stop offset=".5" stopColor="#fff" stopOpacity=".22" />
        <stop offset="1" stopColor="#fff" stopOpacity="0" />
      </linearGradient>
      <Lin id={id('green')} stops={[['0', '#4fb562'], ['1', '#226e33']]} />
      <radialGradient id={id('tire')} cx="50%" cy="50%" r="50%">
        <stop offset=".62" stopColor="#2a2d30" />
        <stop offset=".86" stopColor="#3b3f43" />
        <stop offset="1" stopColor="#1a1c1e" />
      </radialGradient>
      <radialGradient id={id('rim')} cx="38%" cy="34%" r="70%">
        <stop offset="0" stopColor="#f4f6f8" />
        <stop offset=".7" stopColor="#bcc5cc" />
        <stop offset="1" stopColor="#8d979f" />
      </radialGradient>
      <radialGradient id={id('shadow')} cx="50%" cy="50%" r="50%">
        <stop offset="0" stopColor="#2d6b52" stopOpacity=".32" />
        <stop offset=".7" stopColor="#2d6b52" stopOpacity=".1" />
        <stop offset="1" stopColor="#2d6b52" stopOpacity="0" />
      </radialGradient>
      <radialGradient id={id('ao')} cx="50%" cy="50%" r="50%">
        <stop offset="0" stopColor="#14382b" stopOpacity=".45" />
        <stop offset="1" stopColor="#14382b" stopOpacity="0" />
      </radialGradient>
      <radialGradient id={id('bshadow')} cx="50%" cy="50%" r="50%">
        <stop offset="0" stopColor="#14382b" stopOpacity=".25" />
        <stop offset="1" stopColor="#14382b" stopOpacity="0" />
      </radialGradient>
      <radialGradient id={id('face')} cx="40%" cy="38%" r="65%">
        <stop offset="0" stopColor="#e9b893" />
        <stop offset="1" stopColor="#b9805b" />
      </radialGradient>
      <Lin id={id('capG')} stops={[['0', '#3f9f52'], ['1', '#226e33']]} />
      <Lin id={id('chrome')} stops={[['0', '#9aa3aa'], ['1', '#5d666d']]} />
      <radialGradient id={id('lamp')} cx="40%" cy="38%" r="60%">
        <stop offset="0" stopColor="#fff" />
        <stop offset=".6" stopColor="#e8eef2" />
        <stop offset="1" stopColor="#a7b2ba" />
      </radialGradient>
      <linearGradient id={id('plaster')} x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor="#f6efe3" />
        <stop offset="1" stopColor="#ddd0bb" />
      </linearGradient>
      <Lin id={id('wood')} h stops={[['0', '#8b5a3a'], ['.5', '#a26d48'], ['1', '#6f4429']]} />
      <Lin id={id('stone')} stops={[['0', '#d9d6cf'], ['1', '#a9a49a']]} />
      <Lin id={id('navy')} stops={[['0', '#3a4d63'], ['1', '#1f2c3b']]} />
      <Lin id={id('floorW')} stops={[['0', '#cfa979'], ['1', '#a47e4f']]} />
      <Lin id={id('floorS')} stops={[['0', '#c9d3d8'], ['1', '#9eabb3']]} />
      <Lin id={id('wallR')} stops={[['0', '#f4ede2'], ['1', '#e2d6c3']]} />
      <Lin id={id('wallS')} stops={[['0', '#eef2f4'], ['1', '#d4dde2']]} />
      <linearGradient id={id('sky')} x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor="#d9efff" />
        <stop offset="1" stopColor="#9fd0ef" />
      </linearGradient>
      <Lin id={id('bucket')} h stops={[['0', '#7fb8ea'], ['.5', '#4f8fcc'], ['1', '#2c639b']]} />
      <radialGradient id={id('disc')} cx="40%" cy="35%" r="70%">
        <stop offset="0" stopColor="#fff" />
        <stop offset="1" stopColor="#e6ebee" />
      </radialGradient>
    </defs>
  );
}

function Lin({ id, stops, h }: { id: string; stops: [string, string][]; h?: boolean }) {
  return (
    <linearGradient id={id} x1="0" y1="0" x2={h ? '1' : '0'} y2={h ? '0' : '1'}>
      {stops.map(([o, c]) => (
        <stop key={o} offset={o} stopColor={c} />
      ))}
    </linearGradient>
  );
}

/** Ichki qism — o'z koordinatalarida chiziladi va kerakli joyga joylanadi. */
function Box(props: { x: number; y: number; w: number; h: number; vb: string; className?: string; children: ReactNode }) {
  return (
    <svg x={props.x} y={props.y} width={props.w} height={props.h} viewBox={props.vb} overflow="visible" className={props.className}>
      {props.children}
    </svg>
  );
}

type RollKind = 'red' | 'blue' | 'beige' | 'dusty';
const ROLL: Record<RollKind, { body: string; line: string; lineOp: string; edge: string; motif?: string }> = {
  red: { body: '#b23a33', line: '#e1b25c', lineOp: '.75', edge: '#6f1f1b', motif: '#e1b25c' },
  blue: { body: '#2f5f9e', line: '#e8dcc0', lineOp: '.7', edge: '#1b3a63' },
  beige: { body: '#c9b18e', line: '#8f7651', lineOp: '.55', edge: '#8f7651' },
  dusty: { body: '#8e5a52', line: '#b79a6e', lineOp: '.5', edge: '#5a3632' },
};

/** O'ralgan gilam: to'qima, naqsh, o'ram uchi spirali; kir gilamda chang. */
function Roll({ p, kind, x, y, w, h }: P & { kind: RollKind; x: number; y: number; w: number; h: number }) {
  const r = ROLL[kind];
  return (
    <Box x={x} y={y} w={w} h={h} vb="0 0 180 40">
      <rect x="0" y="3" width="160" height="34" rx="17" fill={r.body} />
      <rect x="0" y="3" width="160" height="34" rx="17" fill={url(p, 'weave')} />
      <path d="M10 11h140M10 29h140" stroke={r.line} strokeWidth="2.2" strokeOpacity={r.lineOp} />
      {r.motif ? (
        <path d="M44 20l6-5 6 5-6 5zM80 20l6-5 6 5-6 5zM116 20l6-5 6 5-6 5z" fill={r.motif} fillOpacity=".85" />
      ) : null}
      {kind === 'dusty' ? <rect x="0" y="3" width="160" height="34" rx="17" fill={url(p, 'dust')} /> : null}
      <rect x="0" y="3" width="160" height="34" rx="17" fill={url(p, 'roll')} />
      <ellipse cx="160" cy="20" rx="10" ry="17" fill={r.body} />
      <ellipse cx="160" cy="20" rx="10" ry="17" fill={url(p, 'capR')} />
      <path d="M160 6c-7 4-8 24 0 29M160 12c-4 3-5 13 0 17" fill="none" stroke={r.edge} strokeWidth="1.4" />
      {kind === 'red' ? (
        <path d="M170 9h5M171 14h5M171 20h6M171 26h5M170 31h5" stroke="#e6d2a6" strokeWidth="1.3" strokeLinecap="round" />
      ) : null}
    </Box>
  );
}

function Ribbon({ p, x, y, w, h }: P & { x: number; y: number; w: number; h: number }) {
  return (
    <Box x={x} y={y} w={w} h={h} vb="0 0 30 50">
      <rect x="9" y="4" width="12" height="42" rx="2" fill={url(p, 'green')} />
      <rect x="9" y="4" width="3" height="42" fill="#7fd08d" fillOpacity=".6" />
    </Box>
  );
}

function LaboWheels({ p }: P) {
  const wheel = (cx: number) => (
    <g>
      <circle cx={cx} cy="236" r="27" fill={url(p, 'tire')} />
      <circle cx={cx} cy="236" r="14" fill={url(p, 'rim')} />
      <g className="csa-rot">
        <circle cx={cx} cy="236" r="14" fill="none" />
        <circle cx={cx} cy="228.5" r="2.3" fill="#7a848c" />
        <circle cx={cx + 7.5} cy="236" r="2.3" fill="#7a848c" />
        <circle cx={cx} cy="243.5" r="2.3" fill="#7a848c" />
        <circle cx={cx - 7.5} cy="236" r="2.3" fill="#7a848c" />
      </g>
      <circle cx={cx} cy="236" r="4" fill="#d7dde2" />
    </g>
  );
  return (
    <>
      <ellipse cx="240" cy="262" rx="200" ry="17" fill={url(p, 'shadow')} />
      <ellipse cx="146" cy="258" rx="40" ry="7" fill={url(p, 'ao')} />
      <ellipse cx="350" cy="258" rx="40" ry="7" fill={url(p, 'ao')} />
      {wheel(146)}
      {wheel(350)}
    </>
  );
}

/** Oq Labo: ochiq kuzov, tik kabina, eshikda yashil chiziq, kabinada haydovchi. */
function LaboBody({ p }: P) {
  return (
    <>
      <path d="M78 178h208v46H84a6 6 0 01-6-6z" fill={url(p, 'panel')} />
      <path d="M80 194h204M80 208h204" stroke="#fff" strokeWidth="2" />
      <path d="M80 196h204M80 210h204" stroke="#b9c2c9" strokeWidth="1.6" />
      <rect x="78" y="176" width="210" height="6" rx="3" fill="#f7f8f9" />
      <rect x="78" y="181" width="210" height="1.5" fill="#c4ccd2" />
      <rect x="74" y="172" width="9" height="54" rx="3" fill="#e4e9ec" />
      <rect x="74" y="172" width="2.5" height="54" fill="#fff" />
      <rect x="150" y="186" width="4" height="36" rx="2" fill="#c7cfd5" />
      <rect x="216" y="186" width="4" height="36" rx="2" fill="#c7cfd5" />
      <path d="M292 112c0-9 6-15 15-15h46c10 0 17 5 20 14l16 52 4 12v52h-101z" fill={url(p, 'cabS')} />
      <path d="M373 111l16 52 4 12v52h-9v-52l-3-10-15-50z" fill={url(p, 'cabFr')} />
      <path d="M300 116c0-5 3-8 8-8h43c6 0 10 3 12 9l13 42h-76z" fill={url(p, 'glass')} />
      <path d="M338 108h18l14 51h-12z" fill={url(p, 'refl')} />
      <path d="M300 159h76" stroke="#d6dde2" strokeWidth="2" />
      <path d="M336 108v51" stroke="#cfd6db" strokeWidth="3" />
      <path d="M314 159c0-11 8-18 18-18s18 7 18 18z" fill="#2a7f3b" />
      <circle cx="332" cy="131" r="11" fill={url(p, 'face')} />
      <path d="M320 128c1-8 6-12 12-12s11 4 12 11c-6-2-17-2-24 1z" fill={url(p, 'capG')} />
      <path d="M342 126c5 0 9 1 11 3h-12z" fill="#1f6a30" />
      <path d="M336 133c1.5 1.5 4 1.5 5.5 0" fill="none" stroke="#7b4a30" strokeWidth="1.3" strokeLinecap="round" />
      <circle cx="338.5" cy="129.5" r="1.1" fill="#2d1f17" />
      <path d="M300 116c0-5 3-8 8-8h43c6 0 10 3 12 9l13 42h-76z" fill={url(p, 'refl')} opacity=".35" />
      <path d="M296 166h93l4 9v2H296z" fill="#e8ecef" />
      <rect x="294" y="186" width="96" height="13" fill={url(p, 'green')} />
      <rect x="294" y="186" width="96" height="1.6" fill="#7fd08d" />
      <path d="M336 162v62" stroke="#c4ccd2" strokeWidth="1.6" />
      <rect x="344" y="172" width="16" height="4" rx="2" fill={url(p, 'chrome')} />
      <path d="M378 132l10-3v12l-10 2z" fill="#3b4248" />
      <rect x="376" y="140" width="3" height="16" fill="#6c757c" />
      <circle cx="385" cy="208" r="6.5" fill={url(p, 'lamp')} />
      <circle cx="383.5" cy="206.5" r="2" fill="#fff" />
      <rect x="380" y="198" width="9" height="4" rx="2" fill="#f2a33a" />
      <rect x="286" y="222" width="112" height="10" rx="4" fill={url(p, 'chrome')} />
      <rect x="70" y="222" width="220" height="9" rx="3" fill="#4b5359" />
      <rect x="70" y="214" width="8" height="12" rx="2" fill="#e35d4f" />
      <path d="M112 224a34 34 0 0168 0z" fill="#3a4147" />
      <path d="M316 224a34 34 0 0168 0z" fill="#3a4147" />
    </>
  );
}

/** Labo yo'lda; kuzovdagi yuk — `cargo` (kuzov panelidan OLDIN chiziladi). */
function Labo({ p, cargo }: P & { cargo?: ReactNode }) {
  return (
    <>
      <LaboWheels p={p} />
      <g className="csa-sus">
        {cargo ? <g className="csa-vib">{cargo}</g> : null}
        <LaboBody p={p} />
      </g>
    </>
  );
}

/** Uy kirishi — o'yinchoq uy EMAS: devor, panelli eshik, derazalar, zinapoya. */
function Entrance({ p }: P) {
  const win = (x: number) => (
    <>
      <rect x={x} y="96" width="70" height="80" rx="3" fill="#e8dfcf" />
      <rect x={x + 6} y="102" width="58" height="68" fill={url(p, 'sky')} />
      <path d={`M${x + 35} 102v68M${x + 6} 136h58`} stroke="#e8dfcf" strokeWidth="4" />
    </>
  );
  return (
    <>
      <rect x="60" y="30" width="360" height="226" fill={url(p, 'plaster')} />
      <rect x="60" y="30" width="360" height="10" fill="#c9b99f" />
      <rect x="176" y="80" width="128" height="176" rx="3" fill="#cdbfa6" />
      <rect x="186" y="90" width="108" height="166" fill={url(p, 'wood')} />
      {[
        [196, 102, 64],
        [244, 102, 64],
        [196, 176, 66],
        [244, 176, 66],
      ].map(([x, y, h]) => (
        <rect key={`${x}-${y}`} x={x} y={y} width="40" height={h} rx="2" fill="#000" fillOpacity=".12" />
      ))}
      <rect x="276" y="170" width="6" height="16" rx="3" fill={url(p, 'chrome')} />
      {win(82)}
      {win(328)}
      <rect x="150" y="254" width="180" height="14" rx="3" fill={url(p, 'stone')} />
      <rect x="130" y="266" width="220" height="12" rx="3" fill={url(p, 'stone')} />
    </>
  );
}

function Clock({ p, x, y, s }: P & { x: number; y: number; s: number }) {
  return (
    <Box x={x} y={y} w={s} h={s} vb="0 0 80 80">
      <ellipse cx="40" cy="74" rx="24" ry="4" fill={url(p, 'bshadow')} />
      <circle cx="40" cy="38" r="32" fill={url(p, 'disc')} />
      <circle cx="40" cy="38" r="32" fill="none" stroke="#d3dbe0" strokeWidth="2" />
      <path d="M40 11v5M40 60v5M13 38h5M62 38h5" stroke="#9aa6ae" strokeWidth="2.4" strokeLinecap="round" />
      <path d="M40 38l-9 6" stroke="#3a4650" strokeWidth="3.4" strokeLinecap="round" />
      <path className="csa-hand" style={{ transformOrigin: '40px 38px' }} d="M40 38V17" stroke="#2f8a41" strokeWidth="3" strokeLinecap="round" />
      <circle cx="40" cy="38" r="3.5" fill="#2f8a41" />
    </Box>
  );
}

function Check({ p, x, y, s }: P & { x: number; y: number; s: number }) {
  return (
    <Box x={x} y={y} w={s} h={s} vb="0 0 80 80" className="csa-pop">
      <ellipse cx="40" cy="74" rx="24" ry="4" fill={url(p, 'bshadow')} />
      <circle cx="40" cy="38" r="32" fill={url(p, 'green')} />
      <path d="M14 30a28 28 0 0124-20" fill="none" stroke="#9fe0aa" strokeWidth="3" strokeLinecap="round" strokeOpacity=".6" />
      <path d="M26 39l10 10 19-21" fill="none" stroke="#fff" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" />
    </Box>
  );
}

/** Yuvuvchi — odam nisbatida (multfilm boshi emas), yashil kepka va ish kiyimi. */
function Washer({ p }: P) {
  return (
    <Box x={88} y={70} w={128} h={200} vb="0 0 140 220">
      <ellipse cx="66" cy="212" rx="40" ry="6" fill={url(p, 'bshadow')} />
      <path d="M50 132h16l-2 74H50z" fill={url(p, 'navy')} />
      <path d="M70 132h16l2 74H74z" fill={url(p, 'navy')} />
      <rect x="44" y="200" width="24" height="10" rx="5" fill="#2b2b2b" />
      <rect x="72" y="200" width="24" height="10" rx="5" fill="#2b2b2b" />
      <path d="M42 78c0-12 10-20 26-20s28 8 28 20l4 58H40z" fill={url(p, 'green')} />
      <path d="M54 80h28v54H54z" fill="#226e33" fillOpacity=".55" />
      <path d="M58 60l10 10 10-10" fill="none" stroke="#7fd08d" strokeWidth="2" />
      <path d="M44 82c-8 12-10 28-6 40" stroke={url(p, 'green')} strokeWidth="12" strokeLinecap="round" fill="none" />
      <circle cx="38" cy="124" r="6" fill={url(p, 'face')} />
      <path d="M94 82c10 10 18 22 22 34" stroke={url(p, 'green')} strokeWidth="12" strokeLinecap="round" fill="none" />
      <circle cx="117" cy="118" r="6" fill={url(p, 'face')} />
      <rect x="62" y="48" width="12" height="12" fill="#c98f68" />
      <ellipse cx="68" cy="34" rx="15" ry="17" fill={url(p, 'face')} />
      <path d="M53 31c1-12 8-17 15-17s14 5 15 16c-8-3-22-3-30 1z" fill={url(p, 'capG')} />
      <path d="M80 29c6 0 11 1 13 4H80z" fill="#1f6a30" />
      <circle cx="73" cy="34" r="1.4" fill="#2d1f17" />
      <path d="M70 41c2 1.5 5 1.5 7 0" fill="none" stroke="#7b4a30" strokeWidth="1.4" strokeLinecap="round" />
      <ellipse cx="54" cy="35" rx="2.5" ry="4" fill="#c98f68" />
    </Box>
  );
}

/** Polda yotgan gilam (perspektivada). */
function FloorRug({ p, kind, shine }: P & { kind: 'red' | 'blue'; shine?: boolean }) {
  const body = kind === 'red' ? '#b23a33' : '#2f5f9e';
  const line = kind === 'red' ? '#e1b25c' : '#e8dcc0';
  return (
    <>
      <path d="M110 226h280l50 56H60z" fill={body} />
      <path d="M110 226h280l50 56H60z" fill={url(p, 'weave')} />
      <path d="M124 234h252l38 40H86z" fill="none" stroke={line} strokeWidth="3" strokeOpacity=".8" />
      <path d="M250 244l18 9-18 9-18-9z" fill={line} fillOpacity=".85" />
      <path d="M110 226h280" stroke="#fff" strokeOpacity={shine ? '.45' : '.3'} strokeWidth={shine ? 4 : 3} />
    </>
  );
}

/** Yuvuvchi uzun dastali cho'tka bilan gilamni yuvadi, ko'pik paydo bo'ladi. */
function Scrubbing({ p }: P) {
  return (
    <>
      <g className="csa-scrub">
        <path d="M178 112l40 140" stroke="#8b5a3a" strokeWidth="6" strokeLinecap="round" />
        <rect x="196" y="246" width="48" height="12" rx="5" fill={url(p, 'green')} />
        <g fill="#fff">
          <circle className="csa-foam" cx="206" cy="262" r="6" />
          <circle className="csa-foam" style={{ animationDelay: '.6s' }} cx="226" cy="264" r="5" />
          <circle className="csa-foam" style={{ animationDelay: '1.2s' }} cx="240" cy="260" r="7" />
        </g>
      </g>
      <g className="csa-scrub">
        <Washer p={p} />
      </g>
    </>
  );
}

function RoomWindow({ p, frame }: P & { frame: string }) {
  return (
    <>
      <rect x="300" y="40" width="130" height="100" rx="4" fill={frame} />
      <rect x="306" y="46" width="118" height="88" fill={url(p, 'sky')} />
      <path d="M365 46v88M306 90h118" stroke={frame} strokeWidth="4" />
    </>
  );
}

function Room({ p, children }: P & { children: ReactNode }) {
  return (
    <>
      <rect width="480" height="320" fill={url(p, 'wallR')} />
      <RoomWindow p={p} frame="#e6dccb" />
      <rect x="0" y="210" width="480" height="110" fill={url(p, 'floorW')} />
      <path d="M0 240h480M0 276h480" stroke="#8d6a3f" strokeOpacity=".25" />
      {children}
    </>
  );
}

function Scene({ p, scene }: P & { scene: CustomerStageSceneKey }) {
  switch (scene) {
    case 'pickupWait':
      return (
        <>
          <Entrance p={p} />
          <ellipse cx="258" cy="262" rx="90" ry="7" fill={url(p, 'ao')} />
          <Roll p={p} kind="dusty" x={190} y={226} w={150} h={34} />
          <Clock p={p} x={352} y={186} s={84} />
        </>
      );
    case 'visitWait':
      return (
        <>
          <Entrance p={p} />
          <Clock p={p} x={352} y={186} s={84} />
        </>
      );
    case 'dropOffWait':
      return (
        <>
          <rect x="70" y="50" width="340" height="206" fill={url(p, 'wallS')} />
          <rect x="70" y="50" width="340" height="12" fill="#b9c4cb" />
          <rect x="170" y="72" width="140" height="30" rx="6" fill={url(p, 'green')} />
          <path d="M240 79c-5 6-7 9-7 12a7 7 0 0014 0c0-3-2-6-7-12z" fill="#fff" />
          <rect x="150" y="116" width="180" height="140" rx="3" fill="#8e9aa2" />
          <rect x="158" y="124" width="164" height="132" fill="#fff4dc" />
          {[124, 136, 148].map((y) => (
            <rect key={y} x="158" y={y} width="164" height="10" fill={url(p, 'chrome')} />
          ))}
          <rect x="90" y="120" width="44" height="60" rx="3" fill={url(p, 'sky')} />
          <rect x="346" y="120" width="44" height="60" rx="3" fill={url(p, 'sky')} />
          <rect x="60" y="254" width="360" height="12" rx="3" fill={url(p, 'stone')} />
          <ellipse cx="170" cy="282" rx="80" ry="6" fill={url(p, 'ao')} />
          <g className="csa-push">
            <Roll p={p} kind="dusty" x={84} y={248} w={150} h={34} />
          </g>
        </>
      );
    case 'driverComing':
      return <Labo p={p} />;
    case 'pickedUp':
      return (
        <Labo
          p={p}
          cargo={
            <>
              <Roll p={p} kind="dusty" x={96} y={146} w={160} h={40} />
              <Roll p={p} kind="dusty" x={116} y={120} w={160} h={40} />
              <Roll p={p} kind="dusty" x={150} y={154} w={140} h={35} />
            </>
          }
        />
      );
    case 'washing':
      return (
        <>
          <rect width="480" height="320" fill={url(p, 'wallS')} />
          <RoomWindow p={p} frame="#dfe6ea" />
          <rect x="0" y="210" width="480" height="110" fill={url(p, 'floorS')} />
          <FloorRug p={p} kind="red" />
          <Scrubbing p={p} />
        </>
      );
    case 'ready':
      return (
        <>
          <ellipse cx="240" cy="244" rx="150" ry="12" fill={url(p, 'shadow')} />
          <g className="csa-breathe">
            <Roll p={p} kind="red" x={70} y={140} w={340} h={86} />
            <Ribbon p={p} x={186} y={132} w={28} h={102} />
            <Ribbon p={p} x={276} y={132} w={28} h={102} />
          </g>
        </>
      );
    case 'delivering':
      return (
        <Labo
          p={p}
          cargo={
            <>
              <Roll p={p} kind="beige" x={96} y={146} w={160} h={40} />
              <Roll p={p} kind="red" x={116} y={120} w={160} h={40} />
              <Ribbon p={p} x={176} y={118} w={12} h={44} />
              <Roll p={p} kind="blue" x={150} y={154} w={140} h={35} />
              <Ribbon p={p} x={212} y={152} w={12} h={40} />
            </>
          }
        />
      );
    case 'delivered':
      return (
        <>
          <Entrance p={p} />
          <ellipse cx="258" cy="262" rx="90" ry="7" fill={url(p, 'ao')} />
          <Roll p={p} kind="red" x={190} y={226} w={150} h={34} />
          <Ribbon p={p} x={250} y={222} w={12} h={42} />
          <Check p={p} x={356} y={182} s={84} />
        </>
      );
    case 'washerComing':
      return (
        <Labo
          p={p}
          cargo={
            <>
              <path d="M106 132h44l-5 46h-34z" fill={url(p, 'bucket')} />
              <ellipse cx="128" cy="132" rx="22" ry="5" fill="#cfe6fa" />
              <path d="M108 132c0-16 40-16 40 0" fill="none" stroke="#5a646c" strokeWidth="2.5" />
              <path d="M168 100l14 80" stroke="#8b5a3a" strokeWidth="6" strokeLinecap="round" />
              <rect x="160" y="92" width="36" height="11" rx="5" fill={url(p, 'green')} transform="rotate(10 178 97)" />
              <rect x="204" y="140" width="64" height="40" rx="7" fill="#e3c27a" />
              <rect x="204" y="140" width="64" height="40" rx="7" fill={url(p, 'roll')} />
              <rect x="214" y="130" width="36" height="12" rx="4" fill="#b98f45" />
              <circle cx="252" cy="160" r="7" fill="#6e7a82" />
            </>
          }
        />
      );
    case 'onSiteWorking':
      return (
        <Room p={p}>
          <FloorRug p={p} kind="blue" />
          <path d="M380 236h40l-5 40h-30z" fill={url(p, 'bucket')} />
          <ellipse cx="400" cy="236" rx="20" ry="5" fill="#cfe6fa" />
          <Scrubbing p={p} />
        </Room>
      );
    case 'onSiteDone':
      return (
        <Room p={p}>
          <FloorRug p={p} kind="blue" shine />
          <Check p={p} x={196} y={84} s={96} />
        </Room>
      );
  }
}

/** Bosqich rasmi; `label` — ekran o'quvchi uchun (bosqich nomi). */
export function CustomerStageArt({
  scene,
  label,
  className,
}: {
  scene: CustomerStageSceneKey;
  label?: string;
  className?: string;
}) {
  const p = `csa${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  return (
    <svg
      viewBox="0 0 480 320"
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      className={cn('csa block h-auto w-full rounded-[14px]', className)}
    >
      <style>{CSS}</style>
      <Defs p={p} />
      <rect width="480" height="320" fill={MINT} />
      <Scene p={p} scene={scene} />
    </svg>
  );
}
