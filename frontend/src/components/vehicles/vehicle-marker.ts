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
      <span class="mt-1 whitespace-nowrap rounded-[4px] border border-neutral-800 bg-white px-1 py-px font-mono text-[10.5px] font-bold leading-tight tracking-wide text-neutral-900 shadow">${label}${
        note
          ? `<span class="ml-1 font-sans font-medium tracking-normal text-amber-600">· ${escapeHtml(note)}</span>`
          : ""
      }</span>
    </span>`,
  });
}

/**
 * Belgi ustiga borilganda — mashina haqida qisqa karta: nomi va raqami,
 * holat (tezlik / qancha turibdi), joy nomi, haydovchi, tracker batareyasi.
 * Faqat bor ma'lumot chiziladi.
 */
export function vehicleTooltipHtml(lines: {
  title: string;
  plate: string | null;
  status: string;
  place: string | null;
  driver: string | null;
  battery: string | null;
}) {
  // Leaflet tooltip har mavzuda OQ — mavzu tokenlari (qorong'ida och matn) bu yerda ko'rinmasdi.
  const row = (text: string | null, cls = "text-neutral-500") =>
    text ? `<div class="${cls}">${escapeHtml(text)}</div>` : "";
  return `<div class="min-w-[180px] space-y-0.5 text-xs leading-snug">
    <div class="flex items-center gap-1.5 text-[13px] font-semibold text-neutral-900">${escapeHtml(lines.title)}${
      lines.plate
        ? `<span class="rounded-[3px] border border-neutral-800 bg-white px-1 font-mono text-[10px] font-bold text-neutral-900">${escapeHtml(lines.plate)}</span>`
        : ""
    }</div>
    ${row(lines.status, "font-medium text-neutral-800")}
    ${lines.place ? `<div class="text-neutral-500">📍 ${escapeHtml(lines.place)}</div>` : ""}
    ${row(lines.driver)}
    ${row(lines.battery)}
  </div>`;
}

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
