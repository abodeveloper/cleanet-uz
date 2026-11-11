/**
 * Xarita nuqtasining MANBASI — nuqta qanchalik ishonchli ekanini shu aytadi.
 *
 * Ish tartibi (foydalanuvchi bilan kelishilgan, 2026-11-11): operator manzilni
 * faqat BOSHIDA, buyurtma olayotganda beradi — u uyni ko'rmagan, qidiruvdan
 * tanlagani ham, xaritada surgani ham TAXMIN. Aniq joyni mijoz eshigida
 * turgan HAYDOVCHI biladi va belgilaydi. Shuning uchun:
 *
 * - `search`   — operator manzil qidiruvidan tanlagan: TAXMINIY;
 * - `map`      — operator xaritada qo'ygan / surgan: TAXMINIY;
 * - `field`    — haydovchi (joyida yuvuvchi) mijoz oldida belgilagan: ANIQ
 *                (kim — `*_unverified_by_id`; tarixiy nom);
 * - `customer` — mijozning o'zi botdan yuborgan: ANIQ;
 * - `visit`    — haydovchi haqiqatan ish qilgan joy (tashrifdan): ANIQ;
 * - `office`   — operator ATAYLAB «aniq joy» deb belgilagan (mijoz
 *                Telegram/WhatsApp'da lokatsiya yubordi, qo'ng'iroqda xaritada
 *                birga aniqlashtirildi, taniqli joy): ANIQ. Hech qachon
 *                avtomatik emas — nuqta surilsa yana taxminiy (`map`).
 * `null` — manbasi yozilmagan eski nuqta: aniq hisoblanadi (ilgarigidek).
 *
 * Haydovchi belgilagan nuqta SHU buyurtmaning tashrif isboti bo'lmaydi
 * (o'zi turgan joyni qo'yib «yetib keldi»ni o'zi isbotlardi) — keyingi
 * buyurtmalarda esa oddiy aniq nuqta (`order-visit.service` → `verifiedPin`).
 */
export const PIN_SOURCES = ['customer', 'map', 'visit', 'search', 'field', 'office'] as const;
export type PinSource = (typeof PIN_SOURCES)[number];

/** Mijoz (web) so'rovda aytishi mumkin bo'lganlari — qolganini server qo'yadi. */
export const CLIENT_PIN_SOURCES = ['search', 'map', 'visit', 'office'] as const;
export type ClientPinSource = (typeof CLIENT_PIN_SOURCES)[number];

export type PinQuality = 'exact' | 'approx';

export function asPinSource(value: unknown): PinSource | null {
  return PIN_SOURCES.includes(value as PinSource) ? (value as PinSource) : null;
}

/** Ofisdan (uyni ko'rmasdan) qo'yilgan nuqtalar — TAXMINIY. */
export const APPROX_PIN_SOURCES: readonly PinSource[] = ['search', 'map'];

export function pinQuality(source: string | null | undefined): PinQuality {
  return APPROX_PIN_SOURCES.includes(source as PinSource) ? 'approx' : 'exact';
}

/**
 * Nuqta tashrif ISBOTI bo'la oladimi: taxminiy — yo'q; haydovchi SHU
 * buyurtmada o'zi belgilagani — yo'q (`placedThisOrder`), keyingisida — ha.
 */
export function isProofPin(
  source: string | null | undefined,
  placedThisOrder: boolean,
): boolean {
  return pinQuality(source) === 'exact' && !placedThisOrder;
}

const same = (a: string | number | null | undefined, b: string | number | null | undefined) =>
  a != null && b != null && Number(a) === Number(b);

/**
 * Ofis xodimi saqlagandan keyingi manba. Nuqta KO'CHGAN bo'lsa — so'rovdagi
 * manba (qidiruv / xarita — taxminiy; tashrifdan — `visit`); aytilmasa
 * `null` (eski mijoz, ilgarigidek). Nuqta JOYIDA bo'lsa manba O'ZGARMAYDI:
 * forma o'zgarmagan nuqtani qayta yuborganda haydovchi yoki mijoz qo'ygan
 * aniq joy «taxminiy»ga tushib qolmasin.
 */
export function staffPinSource(input: {
  prevLat: string | number | null | undefined;
  prevLng: string | number | null | undefined;
  prevSource: string | null | undefined;
  lat: string | number | null | undefined;
  lng: string | number | null | undefined;
  requested?: string | null;
}): PinSource | null {
  if (input.lat == null || input.lng == null) return null;
  if (!pinMoved(input)) {
    const prev = asPinSource(input.prevSource);
    if (input.requested === 'visit') return 'visit';
    // Operator o'z taxminiy nuqtasini ATAYLAB «aniq» deb belgiladi.
    if (input.requested === 'office' && (prev === null || pinQuality(prev) === 'approx')) {
      return 'office';
    }
    // Operator o'z belgisini qaytarib oldi — faqat O'Z belgisi; haydovchi,
    // mijoz va tashrif nuqtasi ofis saqlashida taxminiyga tushmaydi.
    if (prev === 'office' && pinQuality(input.requested) === 'approx' && input.requested) {
      return asPinSource(input.requested);
    }
    return prev;
  }
  return asPinSource(input.requested);
}

/** Nuqta joyida, lekin saqlash manbani o'zgartiradimi (belgi qo'yildi / olindi). */
export function pinDeclarationChanges(
  prevSource: string | null | undefined,
  requested: string | null | undefined,
): boolean {
  const at = { prevLat: 0, prevLng: 0, lat: 0, lng: 0 };
  return (
    requested != null &&
    staffPinSource({ ...at, prevSource, requested }) !== asPinSource(prevSource)
  );
}

export function pinMoved(input: {
  prevLat: string | number | null | undefined;
  prevLng: string | number | null | undefined;
  lat: string | number | null | undefined;
  lng: string | number | null | undefined;
}): boolean {
  return !same(input.prevLat, input.lat) || !same(input.prevLng, input.lng);
}

/**
 * SQL: nuqta isbot bo'la oladi (`isProofPin` bilan BIR qoida — spec
 * solishtiradi). `placedThisOrder` — SQL shart ifodasi.
 */
export function proofPinSql(source: string, placedThisOrder: string): string {
  return `(COALESCE(${source}, '') NOT IN ('search', 'map') AND NOT (${placedThisOrder}))`;
}
