/**
 * Manzil tafsiloti — bitta matn (`address_details`) ↔ maydonlar. Haydovchi
 * va chek BITTA matnni o'qiydi («6-podyezd, 6-qavat, 145-xonadon · Mo'ljal:
 * Qulay market»), operator esa maydonlarni to'ldiradi. Kabinet yozgan
 * to'liq manzil (`fullAddressText`, « · » bilan) ham shu qoida bilan
 * ajraladi: birinchi qism — ko'cha, qolgani — tafsilot.
 */
export type AddressParts = {
  entrance: string;
  floor: string;
  apartment: string;
  landmark: string;
  /** Tanilmagan matn — yo'qolmasin. */
  rest: string;
};

/** Saqlangan manzil bo'laklari orasidagi belgi — MA'LUMOT, ekranga `addressText` orqali chiqadi. */
export const ADDRESS_SEP = ' · ';

const EMPTY: AddressParts = { entrance: '', floor: '', apartment: '', landmark: '', rest: '' };

export function parseAddressDetails(text: string | null | undefined): AddressParts {
  const out = { ...EMPTY };
  const rest: string[] = [];
  for (const seg of (text ?? '').split(/\s*[·,]\s*/)) {
    const s = seg.trim();
    if (!s) continue;
    let m: RegExpMatchArray | null;
    if ((m = s.match(/^([^\s-]+)\s*-?\s*podyezd$/i))) out.entrance = m[1];
    else if ((m = s.match(/^([^\s-]+)\s*-?\s*qavat$/i))) out.floor = m[1];
    else if ((m = s.match(/^([^\s-]+)\s*-?\s*xonadon$/i))) out.apartment = m[1];
    else if ((m = s.match(/^mo['‘’`ʻ]?ljal\s*:\s*(.+)$/i))) out.landmark = m[1].trim();
    else rest.push(s);
  }
  out.rest = rest.join(', ');
  return out;
}

export function composeAddressDetails(p: AddressParts): string {
  const head = [
    p.entrance.trim() ? `${p.entrance.trim()}-podyezd` : '',
    p.floor.trim() ? `${p.floor.trim()}-qavat` : '',
    p.apartment.trim() ? `${p.apartment.trim()}-xonadon` : '',
    p.rest.trim(),
  ]
    .filter(Boolean)
    .join(', ');
  return [head, p.landmark.trim() ? `Mo‘ljal: ${p.landmark.trim()}` : ''].filter(Boolean).join(' · ');
}

/**
 * Kabinet/bot yozgan to'liq matn: «Uzar ko'chasi, 62 · 6-podyezd, … · Mo'ljal: X».
 * Bo'luvchisiz matn — butunicha ko'cha.
 */
export function splitFullAddress(full: string | null | undefined): { address: string; details: string } {
  const parts = (full ?? '').split(' · ').map((x) => x.trim()).filter(Boolean);
  if (parts.length < 2) return { address: (full ?? '').trim(), details: '' };
  return { address: parts[0], details: parts.slice(1).join(' · ') };
}

/**
 * Ekranga chiqadigan manzil. « · » — SAQLASH belgisi (`splitFullAddress` shunga
 * tayanadi), odamga vergul ko'rsatiladi.
 */
export function addressText(parts: (string | null | undefined)[]): string {
  // Kabinet manzili podyezdni ichida ham olib yuradi, tafsilot maydoni ham —
  // haydovchi «6-podyezd» ni ikki marta o'qimasin.
  const seen = new Set<string>();
  return parts
    .flatMap((p) => (p ?? '').split(/\s*[·,]\s*/))
    .map((p) => p.trim())
    .filter((p) => p && !seen.has(p.toLowerCase()) && seen.add(p.toLowerCase()))
    .join(', ');
}

/** «Uzar ko'chasi, 62, Yangi Choshtepa, Toshkent» → sarlavha + ikkinchi qator. */
export function addressHeadline(address: string): { title: string; sub: string } {
  const parts = address.split(',').map((x) => x.trim()).filter(Boolean);
  if (parts.length <= 1) return { title: address.trim(), sub: '' };
  // «62, Uzar ko'chasi» — raqam boshda bo'lsa ko'cha bilan birga.
  if (/^\d+[a-zA-Z]?$/.test(parts[0]) && parts[1]) {
    return { title: `${parts[1]}, ${parts[0]}`, sub: parts.slice(2).join(', ') };
  }
  return { title: parts.slice(0, 2).join(', '), sub: parts.slice(2).join(', ') };
}

/** OSM plitkasi — nuqta kichik rasm o'rtasida turadi (xarita yuklanmaydi). */
export function osmTileOf(lat: number, lng: number, z = 16) {
  const n = 2 ** z;
  const xf = ((lng + 180) / 360) * n;
  const r = (lat * Math.PI) / 180;
  const yf = ((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * n;
  const x = Math.floor(xf);
  const y = Math.floor(yf);
  return { url: `https://tile.openstreetmap.org/${z}/${x}/${y}.png`, dx: (xf - x) * 256, dy: (yf - y) * 256 };
}
