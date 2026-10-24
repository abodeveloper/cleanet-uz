/**
 * Davlat raqami — O'zbekiston formatlari (web va mobil bir xil o'qisin).
 * Bazada bo'shliqsiz, katta harf bilan saqlanadi (`85A141AA`); ekranda
 * raqam lavhasidagidek bo'linadi:
 * - jismoniy shaxs: `85 A 141 AA` (viloyat · harf · 3 raqam · 2 harf);
 * - yuridik shaxs: `01 123 ABC` (viloyat · 3 raqam · 3 harf).
 * Boshqa shakl (eski, chet el, diplomatik) — o'zgarmasdan, viloyatsiz.
 */
export interface PlateParts {
  /** Viloyat kodi («85») — lavhaning chap qismi; tanilmagan shaklda `null`. */
  region: string | null;
  /** Asosiy qism: «A 141 AA». */
  body: string;
  /** Bitta qatorli matn: «85 A 141 AA». */
  text: string;
}

const PRIVATE = /^(\d{2})([A-Z])(\d{3})([A-Z]{2})$/;
const LEGAL = /^(\d{2})(\d{3})([A-Z]{3})$/;

export function formatPlate(raw: string | null | undefined): PlateParts | null {
  const plate = (raw ?? '').replace(/[\s-]+/g, '').toUpperCase();
  if (!plate) return null;
  const p = PRIVATE.exec(plate);
  if (p) {
    const body = `${p[2]} ${p[3]} ${p[4]}`;
    return { region: p[1], body, text: `${p[1]} ${body}` };
  }
  const l = LEGAL.exec(plate);
  if (l) {
    const body = `${l[2]} ${l[3]}`;
    return { region: l[1], body, text: `${l[1]} ${body}` };
  }
  return { region: null, body: plate, text: plate };
}

/** «Damas · 85 A 141 AA» — matn ichida (sarlavha, ro'yxat, xabar). */
export function vehicleTitle(v: { name: string; plateNumber: string | null }): string {
  const plate = formatPlate(v.plateNumber);
  return plate ? `${v.name} · ${plate.text}` : v.name;
}
