import { hasCustomerMapPin } from './customer-map-pin.util';

/**
 * Buyurtma manzili — mijoz kartasidagi asosiy manzildan ALOHIDA.
 * Bir mijoz uy/ish/dachaga alohida buyurtma berishi mumkin; har safar
 * kartani o‘zgartirish boshqa buyurtmalarni chalkashtiradi.
 *
 * `service_*` bo‘sh → mijoz kartasi (eski xatti-harakat).
 * To‘ldirilgan → shu buyurtma uchun amaldagi manzil.
 */

export type OrderServiceAddressFields = {
  serviceAddress: string | null;
  serviceAddressDetails: string | null;
  serviceLocationLat: string | null;
  serviceLocationLng: string | null;
  servicePinSource?: string | null;
  servicePinUnverifiedById?: string | null;
};

export type ServiceAddressCustomerSnapshot = {
  address: string | null;
  addressDetails?: string | null;
  locationLat: string | null;
  locationLng: string | null;
  locationSource?: string | null;
  locationUnverifiedById?: string | null;
};

export type ServiceAddressPatch = {
  address?: string;
  addressDetails?: string;
  locationLat?: number;
  locationLng?: number;
  locationSource?: string | null;
};

export type ResolvedServiceLocation = {
  address: string | null;
  addressDetails: string | null;
  locationLat: string | null;
  locationLng: string | null;
  /** Nuqta manbasi (`pin-source.util.ts`) — nuqta qayerdan olinsa o'shaniki. */
  pinSource: string | null;
  /** Maydon xodimi qo'ygan, hali tasdiqlanmagan. */
  pinUnverified: boolean;
  /** Buyurtmada o‘z manzili bor — haydovchi pinini shu yerga yozish. */
  isOverride: boolean;
};

export function hasOrderServiceAddress(
  order: Partial<OrderServiceAddressFields> | null | undefined,
): boolean {
  if (!order) return false;
  if (hasCustomerMapPin(order.serviceLocationLat, order.serviceLocationLng)) {
    return true;
  }
  return Boolean(order.serviceAddress?.trim());
}

/** Solishtirish uchun: harf, bo'shliq va « · » / «,» farqi manzilni o'zgartirmaydi. */
export function addressKey(...parts: (string | null | undefined)[]): string {
  return parts
    .flatMap((p) => (p ?? '').split(/\s*[·,]\s*/))
    .map((p) => p.toLowerCase().replace(/\s+/g, ' ').trim())
    .filter(Boolean)
    .join(', ');
}

/**
 * Kartadagi nuqta va podyezd shu buyurtmaga ham tegishlimi: buyurtmada o'z
 * matni yo'q yoki u kartadagi manzilning o'zi. Boshqa manzilda kartadan HECH
 * NARSA olinmaydi: ilgari haydovchi «Yunusobod» matnini, xaritada esa
 * kartadagi Sergeli nuqtasini ko'rardi (2026-12-25).
 */
function cardPlaceApplies(
  serviceAddress: string | null | undefined,
  cardAddress: string | null | undefined,
): boolean {
  const own = addressKey(serviceAddress);
  return !own || own === addressKey(cardAddress);
}

/** `cardPlaceApplies` ning SQL aksi — so'rovlar ham shu qoidadan foydalanadi. */
export function cardPlaceAppliesSql(o = 'o', c = 'c'): string {
  const key = (col: string) =>
    `btrim(regexp_replace(regexp_replace(lower(COALESCE(${col}, '')), '\\s*[·,]\\s*', ', ', 'g'), '\\s+', ' ', 'g'), ' ,')`;
  return `(${key(`${o}.service_address`)} = '' OR ${key(`${o}.service_address`)} = ${key(`${c}.address`)})`;
}

/** Buyurtma nuqtasi: o'ziniki, bo'lmasa (manzil bir xil bo'lsa) kartaniki. */
export function orderPinSql(axis: 'lat' | 'lng', o = 'o', c = 'c'): string {
  return `COALESCE(${o}.service_location_${axis}, CASE WHEN ${cardPlaceAppliesSql(o, c)} THEN ${c}.location_${axis} END)`;
}

export function resolveOrderServiceLocation(
  order: Partial<OrderServiceAddressFields> | null | undefined,
  customer: ServiceAddressCustomerSnapshot | null | undefined,
): ResolvedServiceLocation {
  if (hasOrderServiceAddress(order)) {
    // Matn bor, pin yo‘q — kartadagi pin faqat manzil BIR XIL bo‘lsa
    // (haydovchi pinni kartaga yozgan bo‘lsa, karta «koordinatasiz» deb
    // qolib ketmasin). Saqlash yo‘li baribir buyurtma (`isOverride`).
    const card = cardPlaceApplies(order?.serviceAddress, customer?.address)
      ? customer
      : null;
    const orderHasPin = hasCustomerMapPin(
      order?.serviceLocationLat,
      order?.serviceLocationLng,
    );
    return {
      address:
        order?.serviceAddress?.trim() || customer?.address?.trim() || null,
      addressDetails:
        order?.serviceAddressDetails?.trim() ||
        card?.addressDetails?.trim() ||
        null,
      locationLat: orderHasPin
        ? (order?.serviceLocationLat ?? null)
        : (card?.locationLat ?? null),
      locationLng: orderHasPin
        ? (order?.serviceLocationLng ?? null)
        : (card?.locationLng ?? null),
      pinSource: orderHasPin
        ? (order?.servicePinSource ?? null)
        : (card?.locationSource ?? null),
      pinUnverified: orderHasPin
        ? order?.servicePinUnverifiedById != null
        : card?.locationUnverifiedById != null,
      isOverride: true,
    };
  }
  return {
    address: customer?.address ?? null,
    addressDetails: customer?.addressDetails ?? null,
    locationLat: customer?.locationLat ?? null,
    locationLng: customer?.locationLng ?? null,
    pinSource: customer?.locationSource ?? null,
    pinUnverified: customer?.locationUnverifiedById != null,
    isOverride: false,
  };
}

/**
 * Mavjud mijozda manzil o‘zgarsa — kartani buzmasdan buyurtmaga yozilsinmi?
 * Birinchi marta to‘ldirish / faqat orientir — kartaga.
 */
export function shouldStoreAsOrderServiceAddress(
  customer: ServiceAddressCustomerSnapshot,
  patch: ServiceAddressPatch,
): boolean {
  const hasProfile =
    hasCustomerMapPin(customer.locationLat, customer.locationLng) ||
    Boolean(customer.address?.trim());
  if (!hasProfile) return false;

  const onlyDetails =
    patch.addressDetails !== undefined &&
    patch.address === undefined &&
    patch.locationLat === undefined &&
    patch.locationLng === undefined;
  if (onlyDetails) return false;

  return true;
}

/** Yamoq + profil → buyurtmaga yoziladigan to‘liq snapshot. */
export function buildOrderServiceAddressSnapshot(
  customer: ServiceAddressCustomerSnapshot,
  patch: ServiceAddressPatch,
  /**
   * Formada nuqta turganmi. Yamoq faqat O'ZGARGANINI olib keladi: nuqtasiz
   * kelgan yangi manzilga kartadagi (boshqa joy) nuqta «aniq» bo'lib
   * yopishmasin, faqat matn tuzatilganda esa nuqta qolsin.
   */
  opts: { hasPin?: boolean } = {},
): OrderServiceAddressFields {
  const keepCardPin = patch.address === undefined || opts.hasPin !== false;
  const address =
    patch.address !== undefined
      ? patch.address.trim() || null
      : customer.address;
  const addressDetails =
    patch.addressDetails !== undefined
      ? patch.addressDetails.trim() || null
      : (customer.addressDetails ?? null);
  const lat =
    patch.locationLat !== undefined
      ? patch.locationLat.toString()
      : keepCardPin
        ? customer.locationLat
        : null;
  const lng =
    patch.locationLng !== undefined
      ? patch.locationLng.toString()
      : keepCardPin
        ? customer.locationLng
        : null;
  // Yangi nuqta — so'rovdagi manba; kartadan nusxalangani — kartaniki
  // (taxminiy nuqta buyurtmaga ko'chib «aniq» bo'lib qolmasin).
  const source =
    lat == null || lng == null
      ? null
      : patch.locationLat !== undefined
        ? (patch.locationSource ?? null)
        : (customer.locationSource ?? null);
  return {
    serviceAddress: address,
    serviceAddressDetails: addressDetails,
    serviceLocationLat: lat,
    serviceLocationLng: lng,
    servicePinSource: source,
  };
}

/**
 * Mijoz so'rov yubordi (bot, Kabinet, AI): kartaga nima yoziladi. Kartada matn
 * va nuqta doim BITTA joy: manzili bor kartaga boshqa joy yozilmaydi, u faqat
 * so'rovda va shu buyurtmada qoladi. Ilgari nuqta har so'rovda almashar, matn
 * esa eski qolardi — ekran Sergeli matnini Yunusobod nuqtasi bilan «Aniq joy»
 * deb ko'rsatardi (2026-12-25).
 */
export function cardPlaceFromRequest(
  card: ServiceAddressCustomerSnapshot,
  request: {
    addressText: string | null;
    location: { lat: number; lng: number } | null;
  },
): { address?: string; location?: { lat: number; lng: number } } | null {
  const text = request.addressText?.trim() || null;
  const location = request.location ?? undefined;
  const cardText = card.address?.trim() || null;
  if (cardText) {
    const same =
      !!text &&
      [
        addressKey(cardText),
        addressKey(cardText, card.addressDetails),
      ].includes(addressKey(text));
    return same && location ? { location } : null;
  }
  if (hasCustomerMapPin(card.locationLat, card.locationLng)) {
    // Matnsiz karta: yangi matn faqat o'z nuqtasi bilan keladi.
    return location ? { ...(text ? { address: text } : {}), location } : null;
  }
  if (!text && !location) return null;
  return {
    ...(text ? { address: text } : {}),
    ...(location ? { location } : {}),
  };
}
