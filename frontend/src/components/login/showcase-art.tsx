import { BrandMark } from '@/components/common/PlatformLogo';

/** Kirish panelidagi chizmalar (`LoginShowcase`). Hammasi bezak, matn yo'q. */

const RED = '#8e1f2b';
const CREAM = '#f0d9ae';
const TEAL = '#17464a';
const GOLD = '#e9b44c';

const diamond = (x: number, y: number, rx: number, ry: number) =>
  `M${x} ${y - ry}L${x + rx} ${y}L${x} ${y + ry}L${x - rx} ${y}Z`;
const range = (from: number, to: number, step: number) =>
  Array.from({ length: Math.ceil((to - from) / step) }, (_, i) => from + i * step);

/** Hoshiya rombchalari: tepa-past va ikki yon. */
const BORDER = [
  ...range(14, 160, 9.5).flatMap((x) => [diamond(x, 14.5, 3.5, 3.5), diamond(x, 73.5, 3.5, 3.5)]),
  ...range(27.5, 68, 9.5).flatMap((y) => [diamond(15, y, 3.5, 3.5), diamond(155, y, 3.5, 3.5)]),
].join('');

/** O'qiladigan QR emas: kodga o'xshash naqsh, skaner hech narsa topmaydi. */
const LABEL = ['1110111', '1010101', '1110111', '0101010', '1110110', '1010011', '1110101'];

export function CarpetArt() {
  return (
    <svg viewBox="0 0 204 112" className="block w-full">
      <rect width="204" height="112" fill="#f3e6cf" />
      <g transform="translate(17 12)">
        <rect x="3" y="5" width="170" height="88" rx="2" fill="#5c3a1c" opacity=".22" />
        <path
          d={range(2, 88, 4).map((y) => `M-6 ${y}h6M170 ${y}h6`).join('')}
          stroke="#e2cfa8"
          strokeWidth="2"
        />
        <rect width="170" height="88" fill={RED} />
        <rect x="5" y="5" width="160" height="78" fill={CREAM} />
        <rect x="8" y="8" width="154" height="72" fill={TEAL} />
        <path d={BORDER} fill={GOLD} />
        <rect x="22" y="21" width="126" height="46" fill="#a92a35" />
        <path d={diamond(85, 44, 43, 21)} fill={CREAM} />
        <path d={diamond(85, 44, 33, 16)} fill={TEAL} />
        <path d={diamond(85, 44, 21, 10)} fill={GOLD} />
        <path d={diamond(85, 44, 10, 5)} fill={RED} />
        {[30, 140].flatMap((x) =>
          [28, 60].map((y) => <circle key={`${x}-${y}`} cx={x} cy={y} r="3.6" fill={CREAM} />),
        )}
      </g>
      <g transform="translate(150 60) rotate(7)">
        <rect x="1" y="3" width="42" height="42" rx="6" opacity=".25" />
        <rect width="42" height="42" rx="6" fill="#fff" />
        <path
          d={LABEL.flatMap((row, y) =>
            [...row].map((cell, x) => (cell === '1' ? `M${7 + x * 4} ${7 + y * 4}h4v4h-4z` : '')),
          ).join('')}
          fill="#06302e"
        />
      </g>
    </svg>
  );
}

export function MapArt() {
  return (
    <svg viewBox="0 0 204 112" className="block w-full">
      <rect width="204" height="112" className="fill-[#e8efec] dark:fill-[#2b3433]" />
      <path
        d="M122 112C130 92 150 96 166 84s24-14 38-14v42z"
        className="fill-[#bfe3f2] dark:fill-[#24485a]"
      />
      <rect
        x="126"
        y="6"
        width="58"
        height="34"
        rx="6"
        className="fill-[#c5ebcb] dark:fill-[#24482f]"
      />
      <g className="stroke-white dark:stroke-[#434f4d]" strokeWidth="8" fill="none">
        <path d="M-5 30H210M44-5V118M112-5V118M-5 62 210 50" />
        <path d="M150 62 128 118" strokeWidth="5" />
      </g>
      <path
        d="M44 104V62L112 57V30H168"
        fill="none"
        stroke="#12a845"
        strokeWidth="4.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M168 40c-7-8-10-11-10-16a10 10 0 0 1 20 0c0 5-3 8-10 16z"
        className="fill-[#06302e] dark:fill-white"
      />
      <circle cx="168" cy="24" r="3.8" className="fill-white dark:fill-[#06302e]" />
      <circle cx="82" cy="59" r="17" fill="#fff" />
      <circle cx="82" cy="59" r="14" fill="#12a845" />
      <g
        transform="translate(73 50.5) scale(.75)"
        fill="none"
        stroke="#fff"
        strokeWidth="2.3"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M14 18V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v11a1 1 0 0 0 1 1h2M15 18H9M19 18h2a1 1 0 0 0 1-1v-3.6a1 1 0 0 0-.2-.6l-3.5-4.4a1 1 0 0 0-.8-.4H14" />
        <circle cx="17" cy="18" r="2" />
        <circle cx="7" cy="18" r="2" />
      </g>
    </svg>
  );
}

/** Yuz bilan davomat: ramka ichidagi xodim. */
export function FaceArt({ className }: { className?: string }) {
  const hair = '#3b2621';
  return (
    <svg viewBox="0 0 54 54" className={className}>
      <rect width="54" height="54" rx="12" fill="#d5efe6" />
      <path d="M13 54c0-10 6-15 14-15s14 5 14 15z" fill="#0f8a45" />
      <path d="M15 30c-2-14 4-20 12-20s14 6 12 20c-1 6-3 9-5 10H20c-2-1-4-4-5-10z" fill={hair} />
      <path d="M23 34h8v7c-2 3-6 3-8 0z" fill="#e2a983" />
      <ellipse cx="27" cy="27" rx="8.5" ry="10.5" fill="#f2c19d" />
      <path d="M18 25c2-7 6-8 9-8s8 2 9 8c-4-1-6-3-8-5-2 3-5 5-10 5z" fill={hair} />
      <circle cx="23.7" cy="28" r="1.1" fill={hair} />
      <circle cx="30.3" cy="28" r="1.1" fill={hair} />
      <g fill="none" strokeLinecap="round">
        <path d="M24.5 32.5q2.5 2 5 0" stroke="#b8604a" strokeWidth="1.3" />
        <path
          d="M7 14V9a2 2 0 0 1 2-2h5M40 7h5a2 2 0 0 1 2 2v5M47 40v5a2 2 0 0 1-2 2h-5M14 47H9a2 2 0 0 1-2-2v-5"
          stroke="#12a845"
          strokeWidth="2.5"
        />
      </g>
    </svg>
  );
}

export function ChatArt({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 38 38" className={className}>
      <circle cx="19" cy="19" r="19" fill="#2f9fe3" />
      <path
        d="M28.6 11.3 9.9 18.6c-1.2.5-1.2 1.2-.2 1.500l4.700 1.500 1.800 5.600c.2.7.4.9.9.9.4 0 .6-.2.9-.5l2.300-2.200 4.700 3.500c.9.5 1.5.2 1.7-.8l3.100-14.800c.3-1.300-.5-1.900-1.200-2zM15.700 21.300l9.300-5.900c.4-.3.8-.1.5.2l-7.700 7-.3 3.200z"
        fill="#fff"
      />
    </svg>
  );
}

/** Markazdagi AI: brend tomchisi bor shar. */
export function AiCore({ size }: { size: number }) {
  return (
    <span className="login-core grid size-full place-items-center rounded-full">
      <span
        className="login-core-shine absolute rounded-full"
        style={{ width: size * 0.52, height: size * 0.27, top: size * 0.08, left: size * 0.13 }}
      />
      <span className="relative" style={{ width: size * 0.42, height: size * 0.52 }}>
        <BrandMark className="size-full text-white" />
      </span>
    </span>
  );
}
