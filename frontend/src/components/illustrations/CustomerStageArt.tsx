import { useId, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import type { CustomerStageSceneKey } from "./customer-stage-scene";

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

const MINT = "#cdeee0";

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
      <pattern
        id={id("weave")}
        width="6"
        height="6"
        patternUnits="userSpaceOnUse"
        patternTransform="rotate(35)"
      >
        <path d="M0 1.5h6M0 4.5h6" stroke="#000" strokeOpacity=".10" />
        <path d="M1.5 0v6" stroke="#fff" strokeOpacity=".10" />
      </pattern>
      <pattern
        id={id("dust")}
        width="9"
        height="9"
        patternUnits="userSpaceOnUse"
      >
        <circle cx="2" cy="3" r=".9" fill="#5a4a3a" fillOpacity=".35" />
        <circle cx="7" cy="7" r=".7" fill="#5a4a3a" fillOpacity=".3" />
      </pattern>
      <pattern
        id={id("stitch")}
        width="14"
        height="14"
        patternUnits="userSpaceOnUse"
        patternTransform="rotate(45)"
      >
        <path
          d="M0 0h14M0 0v14"
          stroke="#000"
          strokeOpacity=".16"
          strokeWidth="1.2"
          strokeDasharray="2.5 2"
        />
        <rect
          x="1"
          y="1"
          width="12"
          height="12"
          rx="4"
          fill="#fff"
          fillOpacity=".12"
        />
      </pattern>
      <linearGradient
        id={id("pleat")}
        x1="0"
        y1="0"
        x2=".18"
        y2="0"
        spreadMethod="repeat"
      >
        <stop offset="0" stopColor="#fff" stopOpacity=".32" />
        <stop offset=".45" stopColor="#fff" stopOpacity=".05" />
        <stop offset=".75" stopColor="#000" stopOpacity=".12" />
        <stop offset="1" stopColor="#fff" stopOpacity=".32" />
      </linearGradient>
      <linearGradient id={id("roll")} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#fff" stopOpacity=".38" />
        <stop offset=".28" stopColor="#fff" stopOpacity=".05" />
        <stop offset=".7" stopColor="#000" stopOpacity=".12" />
        <stop offset="1" stopColor="#000" stopOpacity=".38" />
      </linearGradient>
      <radialGradient id={id("capR")} cx="42%" cy="40%" r="62%">
        <stop offset="0" stopColor="#fff" stopOpacity=".25" />
        <stop offset="1" stopColor="#000" stopOpacity=".35" />
      </radialGradient>
      <Lin
        id={id("panel")}
        stops={[
          ["0", "#fdfdfd"],
          [".55", "#eef1f3"],
          ["1", "#cfd6db"],
        ]}
      />
      <Lin
        id={id("cabS")}
        stops={[
          ["0", "#fff"],
          [".5", "#f1f3f5"],
          ["1", "#cdd4d9"],
        ]}
      />
      <Lin
        id={id("cabFr")}
        h
        stops={[
          ["0", "#e2e7eb"],
          ["1", "#b3bdc5"],
        ]}
      />
      <linearGradient id={id("glass")} x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor="#3d5566" />
        <stop offset=".55" stopColor="#22323e" />
        <stop offset="1" stopColor="#16222b" />
      </linearGradient>
      <linearGradient id={id("refl")} x1="0" y1="0" x2="1" y2="0">
        <stop offset="0" stopColor="#fff" stopOpacity="0" />
        <stop offset=".5" stopColor="#fff" stopOpacity=".22" />
        <stop offset="1" stopColor="#fff" stopOpacity="0" />
      </linearGradient>
      <Lin
        id={id("green")}
        stops={[
          ["0", "#4fb562"],
          ["1", "#226e33"],
        ]}
      />
      <radialGradient id={id("tire")} cx="50%" cy="50%" r="50%">
        <stop offset=".62" stopColor="#2a2d30" />
        <stop offset=".86" stopColor="#3b3f43" />
        <stop offset="1" stopColor="#1a1c1e" />
      </radialGradient>
      <radialGradient id={id("rim")} cx="38%" cy="34%" r="70%">
        <stop offset="0" stopColor="#f4f6f8" />
        <stop offset=".7" stopColor="#bcc5cc" />
        <stop offset="1" stopColor="#8d979f" />
      </radialGradient>
      <radialGradient id={id("shadow")} cx="50%" cy="50%" r="50%">
        <stop offset="0" stopColor="#2d6b52" stopOpacity=".32" />
        <stop offset=".7" stopColor="#2d6b52" stopOpacity=".1" />
        <stop offset="1" stopColor="#2d6b52" stopOpacity="0" />
      </radialGradient>
      <radialGradient id={id("ao")} cx="50%" cy="50%" r="50%">
        <stop offset="0" stopColor="#14382b" stopOpacity=".45" />
        <stop offset="1" stopColor="#14382b" stopOpacity="0" />
      </radialGradient>
      <radialGradient id={id("bshadow")} cx="50%" cy="50%" r="50%">
        <stop offset="0" stopColor="#14382b" stopOpacity=".25" />
        <stop offset="1" stopColor="#14382b" stopOpacity="0" />
      </radialGradient>
      <radialGradient id={id("face")} cx="40%" cy="38%" r="65%">
        <stop offset="0" stopColor="#e9b893" />
        <stop offset="1" stopColor="#b9805b" />
      </radialGradient>
      <Lin
        id={id("capG")}
        stops={[
          ["0", "#3f9f52"],
          ["1", "#226e33"],
        ]}
      />
      <Lin
        id={id("chrome")}
        stops={[
          ["0", "#9aa3aa"],
          ["1", "#5d666d"],
        ]}
      />
      <radialGradient id={id("lamp")} cx="40%" cy="38%" r="60%">
        <stop offset="0" stopColor="#fff" />
        <stop offset=".6" stopColor="#e8eef2" />
        <stop offset="1" stopColor="#a7b2ba" />
      </radialGradient>
      <linearGradient id={id("plaster")} x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor="#f6efe3" />
        <stop offset="1" stopColor="#ddd0bb" />
      </linearGradient>
      <Lin
        id={id("wood")}
        h
        stops={[
          ["0", "#8b5a3a"],
          [".5", "#a26d48"],
          ["1", "#6f4429"],
        ]}
      />
      <Lin
        id={id("stone")}
        stops={[
          ["0", "#d9d6cf"],
          ["1", "#a9a49a"],
        ]}
      />
      <Lin
        id={id("navy")}
        stops={[
          ["0", "#3a4d63"],
          ["1", "#1f2c3b"],
        ]}
      />
      <Lin
        id={id("floorW")}
        stops={[
          ["0", "#cfa979"],
          ["1", "#a47e4f"],
        ]}
      />
      <Lin
        id={id("floorS")}
        stops={[
          ["0", "#c9d3d8"],
          ["1", "#9eabb3"],
        ]}
      />
      <Lin
        id={id("wallR")}
        stops={[
          ["0", "#f4ede2"],
          ["1", "#e2d6c3"],
        ]}
      />
      <Lin
        id={id("wallS")}
        stops={[
          ["0", "#eef2f4"],
          ["1", "#d4dde2"],
        ]}
      />
      <linearGradient id={id("sky")} x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor="#d9efff" />
        <stop offset="1" stopColor="#9fd0ef" />
      </linearGradient>
      <Lin
        id={id("bucket")}
        h
        stops={[
          ["0", "#7fb8ea"],
          [".5", "#4f8fcc"],
          ["1", "#2c639b"],
        ]}
      />
      <radialGradient id={id("disc")} cx="40%" cy="35%" r="70%">
        <stop offset="0" stopColor="#fff" />
        <stop offset="1" stopColor="#e6ebee" />
      </radialGradient>
    </defs>
  );
}

function Lin({
  id,
  stops,
  h,
}: {
  id: string;
  stops: [string, string][];
  h?: boolean;
}) {
  return (
    <linearGradient id={id} x1="0" y1="0" x2={h ? "1" : "0"} y2={h ? "0" : "1"}>
      {stops.map(([o, c]) => (
        <stop key={o} offset={o} stopColor={c} />
      ))}
    </linearGradient>
  );
}

/** Ichki qism — o'z koordinatalarida chiziladi va kerakli joyga joylanadi. */
function Box(props: {
  x: number;
  y: number;
  w: number;
  h: number;
  vb: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <svg
      x={props.x}
      y={props.y}
      width={props.w}
      height={props.h}
      viewBox={props.vb}
      overflow="visible"
      className={props.className}
    >
      {props.children}
    </svg>
  );
}

type RollKind = "red" | "blue" | "beige" | "dusty";
const ROLL: Record<
  RollKind,
  { body: string; line: string; lineOp: string; edge: string; motif?: string }
> = {
  red: {
    body: "#b23a33",
    line: "#e1b25c",
    lineOp: ".75",
    edge: "#6f1f1b",
    motif: "#e1b25c",
  },
  blue: { body: "#2f5f9e", line: "#e8dcc0", lineOp: ".7", edge: "#1b3a63" },
  beige: { body: "#c9b18e", line: "#8f7651", lineOp: ".55", edge: "#8f7651" },
  dusty: { body: "#8e5a52", line: "#b79a6e", lineOp: ".5", edge: "#5a3632" },
};

/** O'ralgan gilam: to'qima, naqsh, o'ram uchi spirali; kir gilamda chang. */
function Roll({
  p,
  kind,
  x,
  y,
  w,
  h,
}: P & { kind: RollKind; x: number; y: number; w: number; h: number }) {
  const r = ROLL[kind];
  return (
    <Box x={x} y={y} w={w} h={h} vb="0 0 180 40">
      <rect x="0" y="3" width="160" height="34" rx="17" fill={r.body} />
      <rect
        x="0"
        y="3"
        width="160"
        height="34"
        rx="17"
        fill={url(p, "weave")}
      />
      <path
        d="M10 11h140M10 29h140"
        stroke={r.line}
        strokeWidth="2.2"
        strokeOpacity={r.lineOp}
      />
      {r.motif ? (
        <path
          d="M44 20l6-5 6 5-6 5zM80 20l6-5 6 5-6 5zM116 20l6-5 6 5-6 5z"
          fill={r.motif}
          fillOpacity=".85"
        />
      ) : null}
      {kind === "dusty" ? (
        <rect
          x="0"
          y="3"
          width="160"
          height="34"
          rx="17"
          fill={url(p, "dust")}
        />
      ) : null}
      <rect x="0" y="3" width="160" height="34" rx="17" fill={url(p, "roll")} />
      <ellipse cx="160" cy="20" rx="10" ry="17" fill={r.body} />
      <ellipse cx="160" cy="20" rx="10" ry="17" fill={url(p, "capR")} />
      <path
        d="M160 6c-7 4-8 24 0 29M160 12c-4 3-5 13 0 17"
        fill="none"
        stroke={r.edge}
        strokeWidth="1.4"
      />
      {kind === "red" ? (
        <path
          d="M170 9h5M171 14h5M171 20h6M171 26h5M170 31h5"
          stroke="#e6d2a6"
          strokeWidth="1.3"
          strokeLinecap="round"
        />
      ) : null}
    </Box>
  );
}

export type CustomerStageItem = "carpet" | "quilt" | "curtain";

const QUILT = { clean: ["#efe3c8", "#b9d3ea"], dusty: ["#b8ad9a", "#a3a7a8"] };
const CURTAIN = {
  clean: ["#f3eee4", "#d9c7a8"],
  dusty: ["#c9c0b0", "#b5aa98"],
};

/**
 * Taxlangan ko'rpa yoki parda (gilam o'rami o'rniga). Ko'rpa — qalin, qavima
 * choklari bilan; parda — yupqa qatlamlar, burmalari ko'rinadi. Kir — so'nik
 * va chang; `tone` — ikki rangdan biri (bir nechta buyum turlicha ko'rinsin).
 */
function Folded({
  p,
  item,
  dirty,
  tone = 0,
  x,
  y,
  w,
  h,
}: P & {
  item: "quilt" | "curtain";
  dirty?: boolean;
  tone?: 0 | 1;
  x: number;
  y: number;
  w: number;
  h: number;
}) {
  const set = item === "quilt" ? QUILT : CURTAIN;
  const c = (dirty ? set.dusty : set.clean)[tone];
  if (item === "quilt") {
    return (
      <Box x={x} y={y} w={w} h={h} vb="0 0 160 50">
        <rect x="0" y="6" width="160" height="40" rx="14" fill={c} />
        <rect
          x="0"
          y="6"
          width="160"
          height="40"
          rx="14"
          fill={url(p, "stitch")}
        />
        <path
          d="M4 26c40-3 112-3 152 0"
          stroke="#000"
          strokeOpacity=".14"
          strokeWidth="2"
          fill="none"
        />
        <path
          d="M6 27c40-3 112-3 148 0"
          stroke="#fff"
          strokeOpacity=".35"
          strokeWidth="1.5"
          fill="none"
        />
        {dirty ? (
          <rect
            x="0"
            y="6"
            width="160"
            height="40"
            rx="14"
            fill={url(p, "dust")}
          />
        ) : null}
        <rect
          x="0"
          y="6"
          width="160"
          height="40"
          rx="14"
          fill={url(p, "roll")}
        />
        <path
          d="M12 9c40-4 100-4 136 0"
          stroke="#fff"
          strokeOpacity=".5"
          strokeWidth="3"
          strokeLinecap="round"
        />
      </Box>
    );
  }
  // Parda: kir — yumshoq uyum (burmalari bilan), toza — shaffof plyonkali
  // taxlam. Qatlamli «taxta» ko'rinish g'isht/qopga o'xshab ketgan.
  if (dirty) {
    return (
      <Box x={x} y={y} w={w} h={h} vb="0 0 160 50">
        <path
          d="M4 47C8 26 30 12 58 15c18-9 52-9 72 4 16 9 26 18 26 28z"
          fill={c}
        />
        <path
          d="M30 46c4-12 12-22 24-28M70 46c0-14 6-24 18-30M108 46c-2-10 2-20 12-26M22 34c16-4 30-2 44 4"
          fill="none"
          stroke="#000"
          strokeOpacity=".14"
          strokeWidth="2.2"
          strokeLinecap="round"
        />
        <path
          d="M40 20c14-4 30-4 44 0"
          fill="none"
          stroke="#fff"
          strokeOpacity=".4"
          strokeWidth="2"
          strokeLinecap="round"
        />
        <path
          d="M4 47C8 26 30 12 58 15c18-9 52-9 72 4 16 9 26 18 26 28z"
          fill={url(p, "dust")}
        />
      </Box>
    );
  }
  return (
    <Box x={x} y={y} w={w} h={h} vb="0 0 160 50">
      <rect x="2" y="8" width="156" height="38" rx="9" fill={c} />
      <path
        d="M30 10c-6 12 6 22 0 34M64 10c-6 12 6 22 0 34M98 10c-6 12 6 22 0 34M132 10c-6 12 6 22 0 34"
        fill="none"
        stroke="#000"
        strokeOpacity=".09"
        strokeWidth="6"
      />
      <path
        d="M38 10c-6 12 6 22 0 34M72 10c-6 12 6 22 0 34M106 10c-6 12 6 22 0 34M140 10c-6 12 6 22 0 34"
        fill="none"
        stroke="#fff"
        strokeOpacity=".35"
        strokeWidth="3"
      />
      <rect
        x="2"
        y="8"
        width="156"
        height="38"
        rx="9"
        fill="#fff"
        fillOpacity=".16"
        stroke="#fff"
        strokeOpacity=".7"
        strokeWidth="1.5"
      />
      <path d="M18 12l26 0-22 30h-14z" fill="#fff" fillOpacity=".28" />
      <rect
        x="2"
        y="8"
        width="156"
        height="38"
        rx="9"
        fill={url(p, "roll")}
        opacity=".6"
      />
    </Box>
  );
}

/** Tayyor parda — ilgichda osilgan, keng vertikal burmalar, plyonka g'ilofda. */
function CurtainHanger({
  p,
  x,
  y,
  w,
  h,
}: P & { x: number; y: number; w: number; h: number }) {
  const c = CURTAIN.clean[0];
  const hem = "M14 150c8 5 16 5 24 0s16 5 24 0 16 5 24 0 16 5 24 0 16 5 24 0";
  return (
    <Box x={x} y={y} w={w} h={h} vb="0 0 140 170">
      <path
        d="M70 4a8 8 0 018 8c0 5-8 6-8 12"
        fill="none"
        stroke="#7a848c"
        strokeWidth="3"
        strokeLinecap="round"
      />
      <path
        d="M70 24L12 40h116z"
        fill="none"
        stroke="#9aa3aa"
        strokeWidth="4"
        strokeLinejoin="round"
      />
      <path
        d={`M14 40h112v108c-8 5-16 5-24 0s-16 5-24 0-16 5-24 0-16 5-24 0-16 5-24 0z`}
        fill={c}
      />
      <path
        d={`M14 40h112v108c-8 5-16 5-24 0s-16 5-24 0-16 5-24 0-16 5-24 0-16 5-24 0z`}
        fill={url(p, "pleat")}
      />
      <path
        d="M38 44v104M62 44v104M86 44v104M110 44v104"
        stroke="#000"
        strokeOpacity=".07"
        strokeWidth="5"
      />
      <path
        d={hem}
        fill="none"
        stroke="#000"
        strokeOpacity=".08"
        strokeWidth="1.5"
      />
      <path
        d="M8 36h124v122c0 4-3 7-7 7H15c-4 0-7-3-7-7z"
        fill="#fff"
        fillOpacity=".14"
        stroke="#fff"
        strokeOpacity=".75"
        strokeWidth="1.5"
      />
      <path d="M20 44l20 0-12 110h-10z" fill="#fff" fillOpacity=".22" />
    </Box>
  );
}

/** Buyum — gilam o'rami yoki taxlangan ko'rpa/parda; `clean` bo'lsa lentali. */
function Item({
  p,
  item,
  clean,
  tone = 0,
  x,
  y,
  w,
  h,
}: P & {
  item: CustomerStageItem;
  clean: boolean;
  tone?: 0 | 1 | 2;
  x: number;
  y: number;
  w: number;
  h: number;
}) {
  if (item === "carpet") {
    const kind: RollKind = clean
      ? (["red", "blue", "beige"] as const)[tone]
      : "dusty";
    return <Roll p={p} kind={kind} x={x} y={y} w={w} h={h} />;
  }
  return (
    <Folded
      p={p}
      item={item}
      dirty={!clean}
      tone={tone === 1 ? 1 : 0}
      x={x}
      y={y}
      w={w * 0.86}
      h={h * 1.25}
    />
  );
}

/** Polga yoyilgan ko'rpa/parda (yuvish sahnasi). */
function FloorFlat({
  p,
  item,
  shine,
}: P & { item: "quilt" | "curtain"; shine?: boolean }) {
  const c = item === "quilt" ? QUILT.clean[1] : CURTAIN.clean[0];
  return (
    <>
      <path d="M110 226h280l50 56H60z" fill={c} />
      <path
        d="M110 226h280l50 56H60z"
        fill={url(p, item === "quilt" ? "stitch" : "pleat")}
      />
      <path
        d="M110 226h280l50 56H60z"
        fill="none"
        stroke="#000"
        strokeOpacity=".12"
        strokeWidth="3"
      />
      <path
        d="M110 226h280"
        stroke="#fff"
        strokeOpacity={shine ? ".6" : ".4"}
        strokeWidth={shine ? 4 : 3}
      />
    </>
  );
}

function Ribbon({
  p,
  x,
  y,
  w,
  h,
}: P & { x: number; y: number; w: number; h: number }) {
  return (
    <Box x={x} y={y} w={w} h={h} vb="0 0 30 50">
      <rect x="9" y="4" width="12" height="42" rx="2" fill={url(p, "green")} />
      <rect x="9" y="4" width="3" height="42" fill="#7fd08d" fillOpacity=".6" />
    </Box>
  );
}

function LaboWheels({ p }: P) {
  const wheel = (cx: number) => (
    <g>
      <circle cx={cx} cy="236" r="27" fill={url(p, "tire")} />
      <circle cx={cx} cy="236" r="14" fill={url(p, "rim")} />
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
      <ellipse cx="240" cy="262" rx="200" ry="17" fill={url(p, "shadow")} />
      <ellipse cx="146" cy="258" rx="40" ry="7" fill={url(p, "ao")} />
      <ellipse cx="350" cy="258" rx="40" ry="7" fill={url(p, "ao")} />
      {wheel(146)}
      {wheel(350)}
    </>
  );
}

/** Oq Labo: ochiq kuzov, tik kabina, eshikda yashil chiziq, kabinada haydovchi. */
function LaboBody({ p }: P) {
  return (
    <>
      <path d="M78 178h208v46H84a6 6 0 01-6-6z" fill={url(p, "panel")} />
      <path d="M80 194h204M80 208h204" stroke="#fff" strokeWidth="2" />
      <path d="M80 196h204M80 210h204" stroke="#b9c2c9" strokeWidth="1.6" />
      <rect x="78" y="176" width="210" height="6" rx="3" fill="#f7f8f9" />
      <rect x="78" y="181" width="210" height="1.5" fill="#c4ccd2" />
      <rect x="74" y="172" width="9" height="54" rx="3" fill="#e4e9ec" />
      <rect x="74" y="172" width="2.5" height="54" fill="#fff" />
      <rect x="150" y="186" width="4" height="36" rx="2" fill="#c7cfd5" />
      <rect x="216" y="186" width="4" height="36" rx="2" fill="#c7cfd5" />
      <path
        d="M292 112c0-9 6-15 15-15h46c10 0 17 5 20 14l16 52 4 12v52h-101z"
        fill={url(p, "cabS")}
      />
      <path
        d="M373 111l16 52 4 12v52h-9v-52l-3-10-15-50z"
        fill={url(p, "cabFr")}
      />
      <path
        d="M300 116c0-5 3-8 8-8h43c6 0 10 3 12 9l13 42h-76z"
        fill={url(p, "glass")}
      />
      <path d="M338 108h18l14 51h-12z" fill={url(p, "refl")} />
      <path d="M300 159h76" stroke="#d6dde2" strokeWidth="2" />
      <path d="M336 108v51" stroke="#cfd6db" strokeWidth="3" />
      <path d="M314 159c0-11 8-18 18-18s18 7 18 18z" fill="#2a7f3b" />
      <circle cx="332" cy="131" r="11" fill={url(p, "face")} />
      <path
        d="M320 128c1-8 6-12 12-12s11 4 12 11c-6-2-17-2-24 1z"
        fill={url(p, "capG")}
      />
      <path d="M342 126c5 0 9 1 11 3h-12z" fill="#1f6a30" />
      <path
        d="M336 133c1.5 1.5 4 1.5 5.5 0"
        fill="none"
        stroke="#7b4a30"
        strokeWidth="1.3"
        strokeLinecap="round"
      />
      <circle cx="338.5" cy="129.5" r="1.1" fill="#2d1f17" />
      <path
        d="M300 116c0-5 3-8 8-8h43c6 0 10 3 12 9l13 42h-76z"
        fill={url(p, "refl")}
        opacity=".35"
      />
      <path d="M296 166h93l4 9v2H296z" fill="#e8ecef" />
      <rect x="294" y="186" width="96" height="13" fill={url(p, "green")} />
      <rect x="294" y="186" width="96" height="1.6" fill="#7fd08d" />
      <path d="M336 162v62" stroke="#c4ccd2" strokeWidth="1.6" />
      <rect
        x="344"
        y="172"
        width="16"
        height="4"
        rx="2"
        fill={url(p, "chrome")}
      />
      <path d="M378 132l10-3v12l-10 2z" fill="#3b4248" />
      <rect x="376" y="140" width="3" height="16" fill="#6c757c" />
      <circle cx="385" cy="208" r="6.5" fill={url(p, "lamp")} />
      <circle cx="383.5" cy="206.5" r="2" fill="#fff" />
      <rect x="380" y="198" width="9" height="4" rx="2" fill="#f2a33a" />
      <rect
        x="286"
        y="222"
        width="112"
        height="10"
        rx="4"
        fill={url(p, "chrome")}
      />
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

/**
 * Bino old tomoni (uy kirishi, sex) — kartada markazda va nafas olib tursin:
 * kichraytirilib, tepada va pastda bir xil bo'sh joy qoldiriladi. Ilgari
 * devor tepadan 30 px da kesilgandek turardi (foydalanuvchi ko'rsatgan).
 */
function Facade({ children }: { children: ReactNode }) {
  return (
    <g transform="translate(240 170) scale(.8) translate(-240 -150)">
      {children}
    </g>
  );
}

/** Uy kirishi — o'yinchoq uy EMAS: devor, panelli eshik, derazalar, zinapoya. */
function Entrance({ p }: P) {
  const win = (x: number) => (
    <>
      <rect x={x} y="96" width="70" height="80" rx="3" fill="#e8dfcf" />
      <rect x={x + 6} y="102" width="58" height="68" fill={url(p, "sky")} />
      <path
        d={`M${x + 35} 102v68M${x + 6} 136h58`}
        stroke="#e8dfcf"
        strokeWidth="4"
      />
    </>
  );
  return (
    <>
      <ellipse cx="240" cy="282" rx="210" ry="12" fill={url(p, "shadow")} />
      <rect x="60" y="30" width="360" height="226" fill={url(p, "plaster")} />
      <rect x="44" y="16" width="392" height="16" rx="4" fill="#b9a988" />
      <rect x="44" y="16" width="392" height="4" rx="2" fill="#d8cbb0" />
      <rect
        x="60"
        y="32"
        width="360"
        height="8"
        fill="#000"
        fillOpacity=".08"
      />
      <rect x="176" y="80" width="128" height="176" rx="3" fill="#cdbfa6" />
      <rect x="186" y="90" width="108" height="166" fill={url(p, "wood")} />
      {[
        [196, 102, 64],
        [244, 102, 64],
        [196, 176, 66],
        [244, 176, 66],
      ].map(([x, y, h]) => (
        <rect
          key={`${x}-${y}`}
          x={x}
          y={y}
          width="40"
          height={h}
          rx="2"
          fill="#000"
          fillOpacity=".12"
        />
      ))}
      <rect
        x="276"
        y="170"
        width="6"
        height="16"
        rx="3"
        fill={url(p, "chrome")}
      />
      {win(82)}
      {win(328)}
      <rect
        x="150"
        y="254"
        width="180"
        height="14"
        rx="3"
        fill={url(p, "stone")}
      />
      <rect
        x="130"
        y="266"
        width="220"
        height="12"
        rx="3"
        fill={url(p, "stone")}
      />
    </>
  );
}

function Clock({ p, x, y, s }: P & { x: number; y: number; s: number }) {
  return (
    <Box x={x} y={y} w={s} h={s} vb="0 0 80 80">
      <ellipse cx="40" cy="74" rx="24" ry="4" fill={url(p, "bshadow")} />
      <circle cx="40" cy="38" r="32" fill={url(p, "disc")} />
      <circle
        cx="40"
        cy="38"
        r="32"
        fill="none"
        stroke="#d3dbe0"
        strokeWidth="2"
      />
      <path
        d="M40 11v5M40 60v5M13 38h5M62 38h5"
        stroke="#9aa6ae"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
      <path
        d="M40 38l-9 6"
        stroke="#3a4650"
        strokeWidth="3.4"
        strokeLinecap="round"
      />
      <path
        className="csa-hand"
        style={{ transformOrigin: "40px 38px" }}
        d="M40 38V17"
        stroke="#2f8a41"
        strokeWidth="3"
        strokeLinecap="round"
      />
      <circle cx="40" cy="38" r="3.5" fill="#2f8a41" />
    </Box>
  );
}

function Check({ p, x, y, s }: P & { x: number; y: number; s: number }) {
  return (
    // Animatsiya ichki `<svg>` ga emas, `<g>` ga: ichki svg'da CSS transform
    // ba'zi brauzerda ishlamaydi va belgi umuman ko'rinmay qolardi.
    <g className="csa-pop">
      <Box x={x} y={y} w={s} h={s} vb="0 0 80 80">
        <ellipse cx="40" cy="74" rx="24" ry="4" fill={url(p, "bshadow")} />
        <circle cx="40" cy="38" r="32" fill={url(p, "green")} />
        <path
          d="M14 30a28 28 0 0124-20"
          fill="none"
          stroke="#9fe0aa"
          strokeWidth="3"
          strokeLinecap="round"
          strokeOpacity=".6"
        />
        <path
          d="M26 39l10 10 19-21"
          fill="none"
          stroke="#fff"
          strokeWidth="7"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </Box>
    </g>
  );
}

/** Yuvuvchi — odam nisbatida (multfilm boshi emas), yashil kepka va ish kiyimi. */
function Washer({ p }: P) {
  return (
    <Box x={88} y={70} w={128} h={200} vb="0 0 140 220">
      <ellipse cx="66" cy="212" rx="40" ry="6" fill={url(p, "bshadow")} />
      <path d="M50 132h16l-2 74H50z" fill={url(p, "navy")} />
      <path d="M70 132h16l2 74H74z" fill={url(p, "navy")} />
      <rect x="44" y="200" width="24" height="10" rx="5" fill="#2b2b2b" />
      <rect x="72" y="200" width="24" height="10" rx="5" fill="#2b2b2b" />
      <path
        d="M42 78c0-12 10-20 26-20s28 8 28 20l4 58H40z"
        fill={url(p, "green")}
      />
      <path d="M54 80h28v54H54z" fill="#226e33" fillOpacity=".55" />
      <path
        d="M58 60l10 10 10-10"
        fill="none"
        stroke="#7fd08d"
        strokeWidth="2"
      />
      <path
        d="M44 82c-8 12-10 28-6 40"
        stroke={url(p, "green")}
        strokeWidth="12"
        strokeLinecap="round"
        fill="none"
      />
      <circle cx="38" cy="124" r="6" fill={url(p, "face")} />
      <path
        d="M94 82c10 10 18 22 22 34"
        stroke={url(p, "green")}
        strokeWidth="12"
        strokeLinecap="round"
        fill="none"
      />
      <circle cx="117" cy="118" r="6" fill={url(p, "face")} />
      <rect x="62" y="48" width="12" height="12" fill="#c98f68" />
      <ellipse cx="68" cy="34" rx="15" ry="17" fill={url(p, "face")} />
      <path
        d="M53 31c1-12 8-17 15-17s14 5 15 16c-8-3-22-3-30 1z"
        fill={url(p, "capG")}
      />
      <path d="M80 29c6 0 11 1 13 4H80z" fill="#1f6a30" />
      <circle cx="73" cy="34" r="1.4" fill="#2d1f17" />
      <path
        d="M70 41c2 1.5 5 1.5 7 0"
        fill="none"
        stroke="#7b4a30"
        strokeWidth="1.4"
        strokeLinecap="round"
      />
      <ellipse cx="54" cy="35" rx="2.5" ry="4" fill="#c98f68" />
    </Box>
  );
}

/** Polda yotgan gilam (perspektivada). */
function FloorRug({
  p,
  kind,
  shine,
}: P & { kind: "red" | "blue"; shine?: boolean }) {
  const body = kind === "red" ? "#b23a33" : "#2f5f9e";
  const line = kind === "red" ? "#e1b25c" : "#e8dcc0";
  return (
    <>
      <path d="M110 226h280l50 56H60z" fill={body} />
      <path d="M110 226h280l50 56H60z" fill={url(p, "weave")} />
      <path
        d="M124 234h252l38 40H86z"
        fill="none"
        stroke={line}
        strokeWidth="3"
        strokeOpacity=".8"
      />
      <path d="M250 244l18 9-18 9-18-9z" fill={line} fillOpacity=".85" />
      <path
        d="M110 226h280"
        stroke="#fff"
        strokeOpacity={shine ? ".45" : ".3"}
        strokeWidth={shine ? 4 : 3}
      />
    </>
  );
}

/** Yuvuvchi uzun dastali cho'tka bilan gilamni yuvadi, ko'pik paydo bo'ladi. */
function Scrubbing({ p }: P) {
  return (
    <>
      <g className="csa-scrub">
        <path
          d="M178 112l40 140"
          stroke="#8b5a3a"
          strokeWidth="6"
          strokeLinecap="round"
        />
        <rect
          x="196"
          y="246"
          width="48"
          height="12"
          rx="5"
          fill={url(p, "green")}
        />
        <g fill="#fff">
          <circle className="csa-foam" cx="206" cy="262" r="6" />
          <circle
            className="csa-foam"
            style={{ animationDelay: ".6s" }}
            cx="226"
            cy="264"
            r="5"
          />
          <circle
            className="csa-foam"
            style={{ animationDelay: "1.2s" }}
            cx="240"
            cy="260"
            r="7"
          />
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
      <rect x="306" y="46" width="118" height="88" fill={url(p, "sky")} />
      <path d="M365 46v88M306 90h118" stroke={frame} strokeWidth="4" />
    </>
  );
}

function Room({ p, children }: P & { children: ReactNode }) {
  return (
    <>
      <rect width="480" height="320" fill={url(p, "wallR")} />
      <RoomWindow p={p} frame="#e6dccb" />
      <rect x="0" y="210" width="480" height="110" fill={url(p, "floorW")} />
      <path d="M0 240h480M0 276h480" stroke="#8d6a3f" strokeOpacity=".25" />
      {children}
    </>
  );
}

/** Eshik oldidagi buyum (kutish va topshirildi). */
function Doorstep({
  p,
  item,
  clean,
}: P & { item: CustomerStageItem; clean: boolean }) {
  return (
    <>
      <ellipse cx="258" cy="262" rx="90" ry="7" fill={url(p, "ao")} />
      {item === "carpet" ? (
        <>
          <Roll
            p={p}
            kind={clean ? "red" : "dusty"}
            x={190}
            y={226}
            w={150}
            h={34}
          />
          {clean ? <Ribbon p={p} x={250} y={222} w={12} h={42} /> : null}
        </>
      ) : (
        <>
          <Folded
            p={p}
            item={item}
            dirty={!clean}
            x={196}
            y={214}
            w={130}
            h={44}
          />
          {clean ? <Ribbon p={p} x={252} y={208} w={14} h={54} /> : null}
        </>
      )}
    </>
  );
}

/** Labo kuzovidagi yuk — uchta buyum (gilam o'rami yoki taxlangan ko'rpa/parda). */
function Cargo({
  p,
  item,
  clean,
}: P & { item: CustomerStageItem; clean: boolean }) {
  if (item === "carpet") {
    return (
      <>
        <Item
          p={p}
          item={item}
          clean={clean}
          tone={2}
          x={96}
          y={146}
          w={160}
          h={40}
        />
        <Item
          p={p}
          item={item}
          clean={clean}
          tone={0}
          x={116}
          y={120}
          w={160}
          h={40}
        />
        {clean ? <Ribbon p={p} x={176} y={118} w={12} h={44} /> : null}
        <Item
          p={p}
          item={item}
          clean={clean}
          tone={1}
          x={150}
          y={154}
          w={140}
          h={35}
        />
        {clean ? <Ribbon p={p} x={212} y={152} w={12} h={40} /> : null}
      </>
    );
  }
  return (
    <>
      <Folded
        p={p}
        item={item}
        dirty={!clean}
        tone={1}
        x={92}
        y={140}
        w={110}
        h={40}
      />
      <Folded
        p={p}
        item={item}
        dirty={!clean}
        tone={0}
        x={170}
        y={140}
        w={110}
        h={40}
      />
      <Folded
        p={p}
        item={item}
        dirty={!clean}
        tone={0}
        x={120}
        y={108}
        w={120}
        h={42}
      />
      {clean ? (
        <>
          <Ribbon p={p} x={170} y={102} w={14} h={50} />
          <Ribbon p={p} x={218} y={136} w={14} h={48} />
        </>
      ) : null}
    </>
  );
}

function Floor({
  p,
  item,
  shine,
}: P & { item: CustomerStageItem; shine?: boolean }) {
  return item === "carpet" ? (
    <FloorRug p={p} kind="blue" shine={shine} />
  ) : (
    <FloorFlat p={p} item={item} shine={shine} />
  );
}

function Scene({
  p,
  scene,
  item,
}: P & { scene: CustomerStageSceneKey; item: CustomerStageItem }) {
  switch (scene) {
    case "pickupWait":
      return (
        <Facade>
          <Entrance p={p} />
          <Doorstep p={p} item={item} clean={false} />
          <Clock p={p} x={352} y={186} s={84} />
        </Facade>
      );
    case "visitWait":
      return (
        <Facade>
          <Entrance p={p} />
          <Clock p={p} x={352} y={186} s={84} />
        </Facade>
      );
    case "dropOffWait":
      return (
        <Facade>
          <ellipse cx="240" cy="282" rx="210" ry="12" fill={url(p, "shadow")} />
          <rect x="70" y="50" width="340" height="206" fill={url(p, "wallS")} />
          <rect x="54" y="36" width="372" height="16" rx="4" fill="#9aa8b0" />
          <rect x="54" y="36" width="372" height="4" rx="2" fill="#c3ced4" />
          <rect
            x="70"
            y="52"
            width="340"
            height="8"
            fill="#000"
            fillOpacity=".08"
          />
          <rect
            x="170"
            y="72"
            width="140"
            height="30"
            rx="6"
            fill={url(p, "green")}
          />
          <path
            d="M240 79c-5 6-7 9-7 12a7 7 0 0014 0c0-3-2-6-7-12z"
            fill="#fff"
          />
          <rect
            x="150"
            y="116"
            width="180"
            height="140"
            rx="3"
            fill="#8e9aa2"
          />
          <rect x="158" y="124" width="164" height="132" fill="#fff4dc" />
          {[124, 136, 148].map((y) => (
            <rect
              key={y}
              x="158"
              y={y}
              width="164"
              height="10"
              fill={url(p, "chrome")}
            />
          ))}
          <rect
            x="90"
            y="120"
            width="44"
            height="60"
            rx="3"
            fill={url(p, "sky")}
          />
          <rect
            x="346"
            y="120"
            width="44"
            height="60"
            rx="3"
            fill={url(p, "sky")}
          />
          <rect
            x="60"
            y="254"
            width="360"
            height="12"
            rx="3"
            fill={url(p, "stone")}
          />
          <ellipse cx="170" cy="282" rx="80" ry="6" fill={url(p, "ao")} />
          <g className="csa-push">
            {item === "carpet" ? (
              <Roll p={p} kind="dusty" x={84} y={248} w={150} h={34} />
            ) : (
              <Folded p={p} item={item} dirty x={92} y={238} w={128} h={44} />
            )}
          </g>
        </Facade>
      );
    case "driverComing":
      return <Labo p={p} />;
    case "pickedUp":
      return <Labo p={p} cargo={<Cargo p={p} item={item} clean={false} />} />;
    case "washing":
      return (
        <>
          <rect width="480" height="320" fill={url(p, "wallS")} />
          <RoomWindow p={p} frame="#dfe6ea" />
          <rect
            x="0"
            y="210"
            width="480"
            height="110"
            fill={url(p, "floorS")}
          />
          {item === "carpet" ? (
            <FloorRug p={p} kind="red" />
          ) : (
            <FloorFlat p={p} item={item} />
          )}
          <Scrubbing p={p} />
        </>
      );
    case "ready":
      return (
        <>
          <ellipse cx="240" cy="244" rx="150" ry="12" fill={url(p, "shadow")} />
          <g className="csa-breathe">
            {item === "carpet" ? (
              <>
                <Roll p={p} kind="red" x={70} y={140} w={340} h={86} />
                <Ribbon p={p} x={186} y={132} w={28} h={102} />
                <Ribbon p={p} x={276} y={132} w={28} h={102} />
              </>
            ) : item === "curtain" ? (
              <CurtainHanger p={p} x={170} y={44} w={140} h={200} />
            ) : (
              <>
                <Folded
                  p={p}
                  item={item}
                  tone={1}
                  x={100}
                  y={168}
                  w={280}
                  h={70}
                />
                <Folded
                  p={p}
                  item={item}
                  tone={0}
                  x={112}
                  y={118}
                  w={256}
                  h={66}
                />
                <Ribbon p={p} x={222} y={110} w={36} h={128} />
              </>
            )}
          </g>
        </>
      );
    case "delivering":
      return <Labo p={p} cargo={<Cargo p={p} item={item} clean />} />;
    case "delivered":
      return (
        <Facade>
          <Entrance p={p} />
          <Doorstep p={p} item={item} clean />
          <Check p={p} x={356} y={182} s={84} />
        </Facade>
      );
    case "washerComing":
      return (
        <Labo
          p={p}
          cargo={
            <>
              <path d="M106 132h44l-5 46h-34z" fill={url(p, "bucket")} />
              <ellipse cx="128" cy="132" rx="22" ry="5" fill="#cfe6fa" />
              <path
                d="M108 132c0-16 40-16 40 0"
                fill="none"
                stroke="#5a646c"
                strokeWidth="2.5"
              />
              <path
                d="M168 100l14 80"
                stroke="#8b5a3a"
                strokeWidth="6"
                strokeLinecap="round"
              />
              <rect
                x="160"
                y="92"
                width="36"
                height="11"
                rx="5"
                fill={url(p, "green")}
                transform="rotate(10 178 97)"
              />
              <rect
                x="204"
                y="140"
                width="64"
                height="40"
                rx="7"
                fill="#e3c27a"
              />
              <rect
                x="204"
                y="140"
                width="64"
                height="40"
                rx="7"
                fill={url(p, "roll")}
              />
              <rect
                x="214"
                y="130"
                width="36"
                height="12"
                rx="4"
                fill="#b98f45"
              />
              <circle cx="252" cy="160" r="7" fill="#6e7a82" />
            </>
          }
        />
      );
    case "onSiteWorking":
      return (
        <Room p={p}>
          <Floor p={p} item={item} />
          <path d="M380 236h40l-5 40h-30z" fill={url(p, "bucket")} />
          <ellipse cx="400" cy="236" rx="20" ry="5" fill="#cfe6fa" />
          <Scrubbing p={p} />
        </Room>
      );
    case "onSiteDone":
      return (
        <Room p={p}>
          <Floor p={p} item={item} shine />
          <Check p={p} x={196} y={84} s={96} />
        </Room>
      );
  }
}

/** Bosqich rasmi; `label` — ekran o'quvchi uchun (bosqich nomi). */
export function CustomerStageArt({
  scene,
  item = "carpet",
  label,
  className,
}: {
  scene: CustomerStageSceneKey;
  /** Asosiy buyum — gilam (standart), ko'rpa yoki parda. */
  item?: CustomerStageItem;
  label?: string;
  className?: string;
}) {
  const p = `csa${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  return (
    <svg
      viewBox="0 0 480 320"
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      className={cn("csa block h-auto w-full rounded-[14px]", className)}
    >
      <style>{CSS}</style>
      <Defs p={p} />
      <rect width="480" height="320" fill={MINT} />
      <Scene p={p} scene={scene} item={item} />
    </svg>
  );
}
