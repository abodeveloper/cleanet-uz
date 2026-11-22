/**
 * Kabinetning asosiy rangi — korxona tanlagan (`#rrggbb`) yoki standart
 * «suv ko'ki». Tugma va sarlavhada oq matn turadi, shuning uchun juda och
 * rang (sariq, och yashil) o'qilmaydi: kontrast 4.5:1 ga yetguncha
 * to'qlashtiriladi. Qorong'i mavzuda — biroz ochroq tusi (qora fonda
 * to'q ko'k ko'rinmaydi).
 *
 * Web va mobil ulashadi — UI import qilmaydi.
 */
export const DEFAULT_BRAND = '#0b72b9';

type Rgb = [number, number, number];

function parse(hex: string | null | undefined): Rgb | null {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex?.trim() ?? '');
  if (!m) return null;
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function hex([r, g, b]: Rgb): string {
  return `#${[r, g, b].map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('')}`;
}

function channel(v: number): number {
  const c = v / 255;
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

export function luminance(rgb: Rgb): number {
  return 0.2126 * channel(rgb[0]) + 0.7152 * channel(rgb[1]) + 0.0722 * channel(rgb[2]);
}

/** Oq matn bilan kontrast nisbati. */
export function contrastWithWhite(color: string): number {
  const rgb = parse(color);
  if (!rgb) return 21;
  return 1.05 / (luminance(rgb) + 0.05);
}

function mix(a: Rgb, b: Rgb, t: number): Rgb {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

export type BrandTones = {
  /** Tugma, sarlavha foni (oq matn o'qiladi). */
  accent: string;
  /** Qorong'i mavzudagi tugma. */
  accentDark: string;
  /** Rang to'g'ri kelmagani uchun to'qlashtirildimi (sozlamada aytiladi). */
  adjusted: boolean;
};

export function brandTones(color: string | null | undefined): BrandTones {
  const base = parse(color) ?? parse(DEFAULT_BRAND)!;
  let rgb = base;
  let adjusted = false;
  for (let i = 0; i < 20 && 1.05 / (luminance(rgb) + 0.05) < 4.5; i++) {
    rgb = mix(rgb, [0, 0, 0], 0.08);
    adjusted = true;
  }
  // Qorong'ida: oq bilan aralash, lekin oq matn hali o'qilsin (3:1 — katta matn/tugma).
  let dark = mix(rgb, [255, 255, 255], 0.18);
  for (let i = 0; i < 10 && 1.05 / (luminance(dark) + 0.05) < 3.6; i++) {
    dark = mix(dark, rgb, 0.3);
  }
  return { accent: hex(rgb), accentDark: hex(dark), adjusted };
}

/**
 * Logotip qanday — rahbar tanlamagan bo'lsa shaklidan: eni bo'yidan 1,8
 * baravardan ko'p bo'lsa — nomi yozilgan (keng) logotip.
 */
export function logoKindFromSize(width: number, height: number): 'mark' | 'wordmark' {
  if (!width || !height) return 'mark';
  return width / height > 1.8 ? 'wordmark' : 'mark';
}
