import L from "leaflet";
import { escapeHtml } from "@/components/maps/map-markers";
import { formatPlate } from "@/modules/driver-tracking";
import type {
  Vehicle,
  VehicleMapState,
  VehicleState,
} from "@/modules/driver-tracking";

/** Mashina ranglari haydovchinikiga mos: yashil — yuryapti, sariq — e'tibor, kulrang — turibdi. */
export const VEHICLE_BG: Record<VehicleState, string> = {
  // Trackersiz — oddiy holat, so'nik (diqqat rangi emas).
  noTracker: "bg-slate-400",
  moving: "bg-primary",
  lost: "bg-amber-500",
  offline: "bg-amber-500",
  // Ulanmoqda — birinchi sutkada oddiy holat (diqqat faqat undan keyin).
  none: "bg-sky-500",
  parked: "bg-slate-500",
};

/** Yurayotganda — navigatsiya o'qi (SinoTrack / Google Maps naqshi), uchi yurish tomonga. */
const NAV_ARROW = `<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"><path d="M12 2.5 19.5 20.5 12 16.5 4.5 20.5Z"/></svg>`;
const CAR = `<svg xmlns="http://www.w3.org/2000/svg" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 17h2c.6 0 1-.4 1-1v-3c0-.9-.7-1.7-1.5-1.9C18.7 10.6 16 10 16 10s-1.3-1.4-2.2-2.3c-.5-.4-1.1-.7-1.8-.7H5c-.6 0-1.1.4-1.4.9l-1.4 2.9A3.7 3.7 0 0 0 2 12v4c0 .6.4 1 1 1h2"/><circle cx="7" cy="17" r="2"/><path d="M9 17h6"/><circle cx="17" cy="17" r="2"/></svg>`;

/**
 * Mashina belgisi — holat rangidagi DOIRA. Yurayotganda ichida yo'nalish
 * o'qi aylanadi (belgining o'zi — o'q), turganda mashina ikonkasi. Avval
 * kvadrat ustiga alohida uchburchak yopishtirilardi va u belgidan «osilib»
 * xunuk ko'rinardi (foydalanuvchi ko'rsatgan). Ostida — raqam lavhasi
 * (`formatPlate`, ro'yxatdagi `PlateNumber` bilan bir xil o'qiladi).
 */
export function vehicleIcon(
  vehicle: Vehicle,
  state: VehicleMapState,
  selected: boolean,
  /** Belgi ostidagi qo'shimcha yozuv (masalan «telefon orqali»). */
  note?: string,
  /** Yo'nalish (gradus, 0 — shimol) — faqat yurayotganda. */
  course?: number | null,
  /** Raqam yozuvi — kichik masshtabda yo'q (yonma-yon belgilar ustma-ust tushardi). */
  withLabel = true,
) {
  const size = selected ? 40 : 34;
  const plate = formatPlate(vehicle.plateNumber);
  const label = escapeHtml(plate?.text ?? vehicle.name);
  const glyph =
    course != null
      ? `<span class="flex" style="transform:rotate(${Math.round(course)}deg)">${NAV_ARROW}</span>`
      : CAR;
  return L.divIcon({
    className: "",
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
    html: `<span class="relative flex flex-col items-center">
      <span class="flex items-center justify-center rounded-full border-[3px] border-white text-white shadow-[0_2px_8px_rgba(0,0,0,.35)] ${VEHICLE_BG[state]} ${
        selected ? "ring-4 ring-primary/30" : ""
      }" style="width:${size}px;height:${size}px">${glyph}</span>
      ${
        withLabel
          ? `<span class="mt-1 whitespace-nowrap rounded-[4px] border border-neutral-800 bg-white px-1 py-px font-mono text-[10.5px] font-bold leading-tight tracking-wide text-neutral-900 shadow">${label}${
              note
                ? `<span class="ml-1 font-sans font-medium tracking-normal text-amber-600">· ${escapeHtml(note)}</span>`
                : ""
            }</span>`
          : ""
      }
    </span>`,
  });
}

export type TipTone = "live" | "idle" | "warn" | "waiting" | "off";

const TIP_PILL: Record<TipTone, { pill: string; dot: string }> = {
  live: {
    pill: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400",
    dot: "bg-emerald-500",
  },
  idle: { pill: "bg-muted text-foreground/80", dot: "bg-slate-400" },
  warn: {
    pill: "bg-amber-500/10 text-amber-700 dark:text-amber-500",
    dot: "bg-amber-500",
  },
  waiting: {
    pill: "bg-sky-500/10 text-sky-700 dark:text-sky-400",
    dot: "bg-sky-500",
  },
  off: { pill: "bg-muted text-muted-foreground", dot: "bg-slate-300" },
};

/** Lucide ikonkalari (map-pin, user, battery) — tooltip HTML ichida. */
const svg = (path: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${path}</svg>`;
const ICON_PIN = svg(
  '<path d="M20 10c0 4.993-5.539 10.193-7.399 11.799a1 1 0 0 1-1.202 0C9.539 20.193 4 14.993 4 10a8 8 0 0 1 16 0"/><circle cx="12" cy="10" r="3"/>',
);
const ICON_USER = svg(
  '<path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
);
const ICON_BATTERY = svg(
  '<rect width="16" height="10" x="2" y="7" rx="2" ry="2"/><line x1="22" x2="22" y1="11" y2="13"/>',
);

/**
 * Belgi ustiga borilganda — mashina KARTASI (Leaflet'ning oddiy kulrang
 * ramkasi emas, `vehicle-tip` sinfi bilan o'zimiznikiga almashtirilgan):
 * tepada nom va raqam lavhasi, holat rangli nuqtali belgida (jadvaldagi bilan
 * bir xil ohang), pastda ikonkali qatorlar — joy (ko'cha qalin, mahalla
 * kulrang), haydovchi, tracker batareyasi (foizga qarab rangli). Faqat bor
 * ma'lumot chiziladi. Ranglar mavzu tokenlaridan — qorong'i rejimda ham.
 */
export function vehicleTooltipHtml(v: {
  title: string;
  plate: string | null;
  status: string;
  tone: TipTone;
  place: { primary: string; secondary: string | null } | null;
  driver: string | null;
  batteryLevel: number | null;
  batteryLabel: string | null;
}) {
  const tone = TIP_PILL[v.tone];
  const row = (icon: string, body: string, iconCls = "text-muted-foreground") =>
    `<div class="flex items-start gap-2"><span class="mt-px flex shrink-0 ${iconCls}">${icon}</span><div class="min-w-0 flex-1">${body}</div></div>`;
  const rows = [
    v.place
      ? row(
          ICON_PIN,
          `<div class="font-medium text-foreground">${escapeHtml(v.place.primary)}</div>${
            v.place.secondary
              ? `<div class="text-muted-foreground">${escapeHtml(v.place.secondary)}</div>`
              : ""
          }`,
          "text-primary",
        )
      : "",
    v.driver
      ? row(
          ICON_USER,
          `<div class="text-foreground">${escapeHtml(v.driver)}</div>`,
        )
      : "",
    v.batteryLabel && v.batteryLevel != null
      ? row(
          ICON_BATTERY,
          `<div class="text-foreground">${escapeHtml(v.batteryLabel)}</div>`,
          v.batteryLevel < 20
            ? "text-destructive"
            : v.batteryLevel < 50
              ? "text-amber-500"
              : "text-emerald-500",
        )
      : "",
  ].filter(Boolean);
  // Nom va raqam lavhasi — birinchi qatorda; holat belgisi OSTIDA butun enida
  // va bo'linmaydi. Avval belgi lavha bilan bitta ustunda turib siqilar va
  // «Harakatda · 35 / km/soat» bo'lib ikkiga bo'linardi (foydalanuvchi ko'rsatgan).
  return `<div class="w-[264px] text-xs leading-snug">
    <div class="px-3.5 pb-2.5 pt-3">
      <div class="flex items-center gap-2">
        <div class="min-w-0 flex-1 truncate text-[13px] font-semibold text-foreground">${escapeHtml(v.title)}</div>
        ${
          v.plate
            ? `<span class="shrink-0 whitespace-nowrap rounded-[4px] border border-neutral-800 bg-white px-1 py-px font-mono text-[10px] font-bold tracking-wide text-neutral-900">${escapeHtml(v.plate)}</span>`
            : ""
        }
      </div>
      <span class="mt-1.5 inline-flex max-w-full items-center gap-1.5 whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-medium ${tone.pill}"><span class="size-1.5 shrink-0 rounded-full ${tone.dot}"></span><span class="truncate">${escapeHtml(v.status)}</span></span>
    </div>
    ${
      rows.length
        ? `<div class="space-y-2 border-t border-border/70 px-3.5 py-2.5">${rows.join("")}</div>`
        : ""
    }
  </div>`;
}

/**
 * Xaritadagi boshqa belgilarning kartasi (to'xtash, hodisa, A/B, yo'l
 * chizig'i, sex, hudud) — mashina kartasi bilan BIR XIL uslub (`map-tip`):
 * chapda rangli doira (belgining o'zi kabi), o'ngda sarlavha, kulrang
 * qatorlar va ixtiyoriy rangli belgi. Avval oddiy kulrang ramkada bitta
 * uzun «A · B · C» satri edi.
 */
export function mapTipHtml(v: {
  /** Doira ichidagi harf yoki SVG. */
  glyph: string;
  /** Doira rangi (hex). */
  color: string;
  /** Doira ichi oq bo'lsinmi (to'xtash «P» kabi) yoki rangli. */
  outline?: boolean;
  title: string;
  lines?: (string | null | undefined)[];
  badge?: { text: string; color: string } | null;
}) {
  const circle = v.outline
    ? `background:#fff;border:2px solid ${v.color};color:${v.color}`
    : `background:${v.color};color:#fff`;
  const lines = (v.lines ?? []).filter((l): l is string => Boolean(l));
  return `<div class="flex w-max max-w-[260px] items-start gap-2.5 px-3 py-2.5 text-xs leading-snug">
    <span class="flex size-7 shrink-0 items-center justify-center rounded-full text-[11px] font-bold shadow-sm" style="${circle}">${v.glyph}</span>
    <div class="min-w-0 pt-px">
      <div class="text-[13px] font-semibold text-foreground">${escapeHtml(v.title)}</div>
      ${lines.map((l) => `<div class="text-muted-foreground">${escapeHtml(l)}</div>`).join("")}
      ${
        v.badge
          ? `<span class="mt-1.5 inline-flex max-w-full items-center gap-1.5 whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-semibold" style="background:${v.badge.color}1f;color:${v.badge.color}"><span class="size-1.5 shrink-0 rounded-full" style="background:${v.badge.color}"></span>${escapeHtml(v.badge.text)}</span>`
          : ""
      }
    </div>
  </div>`;
}

/** Tooltip sozlamasi — barcha xarita kartalari uchun bitta. */
export const MAP_TIP = {
  direction: "top" as const,
  opacity: 1,
  className: "map-tip",
};

/** To'xtash belgisi — kichik doira, ichida «P». Dvigatel yoniq bo'lsa sariq. */
export function stopIcon(engineOn: boolean) {
  return L.divIcon({
    className: "",
    iconSize: [20, 20],
    iconAnchor: [10, 10],
    html: `<span class="flex size-5 items-center justify-center rounded-full border-2 ${
      engineOn
        ? "border-amber-500 text-amber-600"
        : "border-slate-500 text-slate-600"
    } bg-white text-[10px] font-bold shadow">P</span>`,
  });
}

/** Hodisa belgisi (quvvat uzildi, SOS, tezlik …) — sariq uchburchak. */
export function eventIcon() {
  return L.divIcon({
    className: "",
    iconSize: [22, 22],
    iconAnchor: [11, 11],
    html: `<span class="flex size-[22px] items-center justify-center rounded-full border-2 border-white bg-amber-500 text-[12px] font-bold text-white shadow">!</span>`,
  });
}

/** Yo'l boshi (A, yashil) va oxiri (B, to'q) — yo'nalish ko'rinsin. */
export function routeEndIcon(kind: "start" | "end") {
  return L.divIcon({
    className: "",
    iconSize: [22, 22],
    iconAnchor: [11, 11],
    html: `<span class="flex size-[22px] items-center justify-center rounded-full border-2 border-white ${
      kind === "start" ? "bg-emerald-500" : "bg-slate-800"
    } text-[11px] font-bold text-white shadow">${kind === "start" ? "A" : "B"}</span>`,
  });
}

/** Qayta o'ynatishdagi joriy nuqta — to'q yashil doira, yo'nalish o'qi bilan. */
export function playheadIcon(course: number | null) {
  return L.divIcon({
    className: "",
    iconSize: [26, 26],
    iconAnchor: [13, 13],
    html: `<span class="flex size-[26px] items-center justify-center rounded-full border-[3px] border-white bg-emerald-700 text-white shadow-lg">${
      course != null
        ? `<span class="flex" style="transform:rotate(${Math.round(course)}deg)">${NAV_ARROW.replace(/"18"/g, '"13"')}</span>`
        : ""
    }</span>`,
  });
}

/** Yo'nalish strelkasi — chiziq ustidagi kichik oq uchburchak, yurish tomonga. */
export function routeArrowIcon(bearing: number) {
  return L.divIcon({
    className: "",
    iconSize: [14, 14],
    iconAnchor: [7, 7],
    html: `<span class="flex size-[14px] items-center justify-center" style="transform:rotate(${Math.round(
      bearing,
    )}deg)"><svg width="12" height="12" viewBox="0 0 12 12"><path d="M6 1.5 10.5 10 6 7.6 1.5 10Z" fill="#fff" stroke="rgba(15,23,42,.55)" stroke-width="1" stroke-linejoin="round"/></svg></span>`,
  });
}

/** Tooltip ohangi → doira rangi (telefondagi haydovchi belgisi). */
const PERSON_BG: Record<TipTone, string> = {
  live: "bg-emerald-500",
  idle: "bg-slate-400",
  warn: "bg-amber-500",
  waiting: "bg-sky-500",
  off: "bg-slate-300",
};

/**
 * Telefondan kuzatiladigan haydovchi (mashinasiz) — bosh harflar doirasi,
 * ostida ismi. Mashina belgisidan shakli bilan ajraladi (avatar ↔ mashina).
 */
export function personIcon(
  initials: string,
  name: string,
  tone: TipTone,
  selected: boolean,
  withLabel = true,
) {
  const size = selected ? 38 : 32;
  return L.divIcon({
    className: "",
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
    html: `<span class="flex w-full flex-col items-center">
      <span class="flex items-center justify-center rounded-full border-[3px] border-white text-[11px] font-bold text-white shadow-[0_2px_8px_rgba(0,0,0,.35)] ${PERSON_BG[tone]} ${
        selected ? "ring-4 ring-primary/30" : ""
      }" style="width:${size}px;height:${size}px">${escapeHtml(initials)}</span>
      ${
        withLabel
          ? `<span class="mt-1 whitespace-nowrap rounded-md bg-card/95 px-1.5 py-px text-[11px] font-semibold text-foreground shadow">${escapeHtml(name)}</span>`
          : ""
      }
    </span>`,
  });
}

/**
 * Buyurtma belgisi (mijoz joyi) — yorliq + pastida uch:
 * ops: tayinlangan ko‘k / navbat sariq; haydovchi: olish ko‘k / berish yashil;
 * shoshilinch — qizil.
 */
export function orderPinIcon(
  label: string,
  kind: "assigned" | "pool" | "pickup" | "delivery",
  urgent: boolean,
  selected: boolean,
) {
  const bg = urgent
    ? "#dc2626"
    : kind === "pool"
      ? "#f59e0b"
      : kind === "pickup"
        ? "#0ea5e9"
        : kind === "delivery"
          ? "#14d34b"
          : "#0284c7";
  return L.divIcon({
    className: "",
    iconSize: [72, 30],
    iconAnchor: [36, 30],
    html: `<span class="flex flex-col items-center">
      <span class="whitespace-nowrap rounded-lg border-2 border-white px-1.5 py-0.5 text-[11px] font-bold text-white shadow-md ${
        selected ? "ring-4 ring-primary/30" : ""
      }" style="background:${bg}">${escapeHtml(label)}</span>
      <span class="-mt-px block size-0 border-x-[5px] border-t-[6px] border-x-transparent" style="border-top-color:${bg}"></span>
    </span>`,
  });
}

/** Chiziq o'rtasidagi yorliq — «3,9 km · 7 daq». */
export function linkLabelIcon(text: string, kind: "assigned" | "suggest") {
  return L.divIcon({
    className: "",
    iconSize: [0, 0],
    html: `<span class="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 whitespace-nowrap rounded-full border px-2 py-0.5 text-[11px] font-semibold shadow-sm ${
      kind === "assigned"
        ? "border-sky-200 bg-white text-sky-700"
        : "border-emerald-200 bg-white text-emerald-700"
    }">${escapeHtml(text)}</span>`,
  });
}
