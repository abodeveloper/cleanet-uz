/**
 * Joy nomi — OpenStreetMap Nominatim javobidan SinoTrack'dagidek yorliq:
 * «Ko'cha, mahalla, tuman». Sof funksiyalar (test qilinadi).
 *
 * Kesh ~55 m katakda: ko'cha darajasida aniq bo'lsin (100 m katakka ikki
 * ko'cha tushardi), lekin bir joyda turgan mashina har safar so'ramasin —
 * Nominatim siyosati sekundiga 1 so'rov.
 */

/** Katak qadami — 0,0005° (~55 m kenglikda). */
const GRID = 2000;

/** Kesh kaliti — 0,0005° katak (bazada 4 xona kasr). */
export function placeKey(
  lat: number,
  lng: number,
): { latKey: number; lngKey: number } {
  return {
    latKey: Math.round(lat * GRID) / GRID,
    lngKey: Math.round(lng * GRID) / GRID,
  };
}

export interface NominatimAddress {
  road?: string;
  residential?: string;
  neighbourhood?: string;
  quarter?: string;
  hamlet?: string;
  village?: string;
  locality?: string;
  suburb?: string;
  town?: string;
  city?: string;
  city_district?: string;
  county?: string;
  district?: string;
  state?: string;
}

const CYR: Record<string, string> = {
  а: 'a',
  б: 'b',
  в: 'v',
  г: 'g',
  ғ: "g'",
  д: 'd',
  е: 'e',
  ё: 'yo',
  ж: 'j',
  з: 'z',
  и: 'i',
  й: 'y',
  к: 'k',
  қ: 'q',
  л: 'l',
  м: 'm',
  н: 'n',
  о: 'o',
  п: 'p',
  р: 'r',
  с: 's',
  т: 't',
  у: 'u',
  ў: "o'",
  ф: 'f',
  х: 'x',
  ҳ: 'h',
  ц: 'ts',
  ч: 'ch',
  ш: 'sh',
  щ: 'sh',
  ъ: "'",
  ь: '',
  ы: 'i',
  э: 'e',
  ю: 'yu',
  я: 'ya',
};

/**
 * Kirill → lotin (harfma-harf). OSM'da ba'zi nomlarning lotincha nusxasi yo'q
 * va `accept-language=uz` kirillni qaytaradi — ekranda «Навоий Тумани,
 * Navoiy shahri» aralash chiqardi (foydalanuvchi ko'rsatgan).
 */
export function toLatin(text: string): string {
  if (!/[\u0400-\u04FF]/.test(text)) return text;
  return [...text]
    .map((ch, i, all) => {
      const low = ch.toLowerCase();
      const prev = all[i - 1];
      // So'z boshidagi «е» — «ye» (Ер → Yer).
      const lat =
        low === 'е' && (!prev || /[\s\-«"(]/.test(prev)) ? 'ye' : CYR[low];
      if (lat === undefined) return ch;
      return ch === low ? lat : lat.charAt(0).toUpperCase() + lat.slice(1);
    })
    .join('');
}

/**
 * Joy nomini sof o‘zbek lotiniga: avval kirill→lotin, keyin ruscha
 * atamalarni o‘zbekchasiga («ulitsa» → «ko‘cha», «rayon» → «tumani»).
 * Faqat transliteratsiya emas — foydalanuvchi «ulitsa» ko‘rmasin.
 */
export function toUzbekPlaceName(text: string): string {
  let s = toLatin(text).trim();
  if (!s) return s;

  // «… mahallasi. Xuja … axoli punkti» — nuqtadan keyingi shovqin.
  s = s.split(/\.\s+/)[0].trim();
  s = s.replace(/\bA[xh]oli\s+punkti\b/gi, '');

  // «Chilanzarskiy» → «Chilanzar» (sifatdosh oxiri — atamadan OLDIN).
  s = s.replace(/([A-Za-z'ʻʼ]+?)sk(?:iy|aya|oye|iy)\b/gi, '$1');

  // OSM: «ulitsa X» YOKI «X ulitsa» — ikkalasi ham uchraydi.
  s = s.replace(/\bulitsa\s+([^,]+)/gi, (_, n: string) => `${n.trim()} ko'chasi`);
  s = s.replace(/\b([^,]+?)\s+ulitsa\b/gi, (_, n: string) => `${n.trim()} ko'chasi`);
  s = s.replace(/\bprospekt\s+([^,]+)/gi, (_, n: string) => `${n.trim()} shoh ko'chasi`);
  s = s.replace(/\b([^,]+?)\s+prospekt\b/gi, (_, n: string) => `${n.trim()} shoh ko'chasi`);
  s = s.replace(
    /\b(maxallya|maxalla|makhalla|mahallya|mahalla)\s+([^,]+)/gi,
    (_m, _t, n: string) => `${n.trim()} mahallasi`,
  );
  s = s.replace(
    /\b([^,]+?)\s+(maxallya|maxalla|makhalla|mahallya)\b/gi,
    (_m, n: string) => `${n.trim()} mahallasi`,
  );
  s = s.replace(/\bpereulok\s+([^,]+)/gi, (_, n: string) => `${n.trim()} tor ko'chasi`);
  s = s.replace(/\b([^,]+?)\s+pereulok\b/gi, (_, n: string) => `${n.trim()} tor ko'chasi`);
  s = s.replace(/\bshosse\s+([^,]+)/gi, (_, n: string) => `${n.trim()} yo'li`);
  s = s.replace(/\b([^,]+?)\s+shosse\b/gi, (_, n: string) => `${n.trim()} yo'li`);
  s = s.replace(/\b([^,]+?)\s+rayon\b/gi, (_, n: string) => `${n.trim()} tumani`);
  s = s.replace(/\b([^,]+?)\s+district\b/gi, (_, n: string) => `${n.trim()} tumani`);
  s = s.replace(/\b([^,]+?)\s+gorod\b/gi, (_, n: string) => `${n.trim()} shahri`);
  s = s.replace(/\b([^,]+?)\s+oblast\b/gi, (_, n: string) => `${n.trim()} viloyati`);

  // Qolib ketgan yakka atamalar
  s = s.replace(/\bulitsa\b/gi, "ko'cha");
  s = s.replace(/\bprospekt\b/gi, "shoh ko'chasi");
  s = s.replace(/\bpereulok\b/gi, "tor ko'cha");
  s = s.replace(/\bshosse\b/gi, "yo'l");
  s = s.replace(/\brayon\b/gi, 'tumani');
  s = s.replace(/\bdistrict\b/gi, 'tumani');
  s = s.replace(/\bgorod\b/gi, 'shahri');
  s = s.replace(/\boblast\b/gi, 'viloyati');
  s = s.replace(/\bkvartal\b/gi, 'mavze');
  s = s.replace(/\bdom\b/gi, 'uy');
  s = s.replace(/\bTumani\b/g, 'tumani');

  return s
    .replace(/\s{2,}/g, ' ')
    .replace(/\s*,\s*/g, ', ')
    .replace(/,\s*,+/g, ',')
    .replace(/^,\s*|,\s*$/g, '')
    .trim();
}

/** «Arg'un mahallasi. Xuja Hayron axoli punkti» → «Arg'un mahallasi»; «Tumani» → «tumani». */
function clean(s: string | undefined): string | null {
  if (!s) return null;
  const first = toUzbekPlaceName(s);
  return first || null;
}

/**
 * Ikki aniqlikdagi javobni birlashtiradi. Nominatim ko'chani eng yaqin
 * OBYEKTdan oladi va u ba'zan nomsiz: `zoom=18` (bino) Chilonzorda ko'chasiz
 * uyga tushadi, `zoom=17` (ko'cha) mahalla ichida nomsiz tor ko'chaga —
 * ikkalasi bir-birini to'ldiradi. Aniq (18) ustun, ko'cha yo'q bo'lsa 17.
 */
export function mergeAddresses(
  fine: NominatimAddress | null | undefined,
  coarse: NominatimAddress | null | undefined,
): NominatimAddress | null {
  if (!fine && !coarse) return null;
  return { ...coarse, ...fine, road: fine?.road ?? coarse?.road };
}

/**
 * «Orzu ko'chasi, Xoncharbog' mahallasi, Navoiy shahri» — ko'cha, mahalla
 * (qishloq) va SHAHAR; shahar bo'lmasa (qishloq) — tuman. Ko'pi bilan uch
 * qism, takrorsiz. Hech narsa topilmasa `null` (taxmin yozilmaydi).
 */
export function shortPlaceName(
  a: NominatimAddress | null | undefined,
): string | null {
  if (!a) return null;
  const road = clean(a.road);
  const local = clean(
    a.residential ??
      a.neighbourhood ??
      a.quarter ??
      a.village ??
      a.hamlet ??
      a.suburb ??
      a.locality,
  );
  const district = clean(a.county ?? a.district ?? a.city_district);
  const city = clean(a.city ?? a.town);
  const parts = [road, local, city ?? district, district]
    .filter((p): p is string => Boolean(p))
    .filter((p, i, all) => all.indexOf(p) === i)
    .slice(0, 3);
  return parts.length ? parts.join(', ') : clean(a.state);
}
