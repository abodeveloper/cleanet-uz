/**
 * Eski bot so'rovi izohini maydonlarga ajratish
 * (`1792680000000-OrderRequestsLegacyNotes` ishlatadi).
 *
 * Migratsiya faylining ICHIDA emas: TypeORM u yerdagi har bir eksport
 * qilingan funksiyani migratsiya deb hisoblaydi. Fayl nomi raqam bilan
 * boshlanmagani uchun migratsiya glob'iga (`[0-9]*-*`) tushmaydi.
 */
export const LEGACY_PREFIX = 'Telegram botdan buyurtma so';

export type ParsedLegacyNotes = {
  fulfillmentMode: 'workshop' | 'on_site' | null;
  services: string[];
  preferredWhen: 'today' | 'tomorrow' | 'agree';
  addressText: string | null;
  locationSent: boolean;
  comment: string | null;
};

export function parseLegacyRequestNotes(
  notes: string,
): ParsedLegacyNotes | null {
  if (!notes.startsWith(LEGACY_PREFIX)) return null;
  const out: ParsedLegacyNotes = {
    fulfillmentMode: null,
    services: [],
    preferredWhen: 'agree',
    addressText: null,
    locationSent: false,
    comment: null,
  };
  const parts = notes.split(' · ').slice(1);
  // «Izoh» oxirida turadi va ichida « · » bo'lishi mumkin — qolgan hammasi.
  const izohAt = parts.findIndex((p) => p.startsWith('Izoh: '));
  const fields = izohAt >= 0 ? parts.slice(0, izohAt) : parts;
  if (izohAt >= 0) {
    out.comment =
      parts.slice(izohAt).join(' · ').slice('Izoh: '.length).trim() || null;
  }
  for (const part of fields) {
    const i = part.indexOf(': ');
    if (i < 0) continue;
    const key = part.slice(0, i).trim();
    const value = part.slice(i + 2).trim();
    if (key === 'Bajarish') {
      out.fulfillmentMode = value.startsWith('joyida')
        ? 'on_site'
        : value.startsWith('sexda')
          ? 'workshop'
          : null;
    } else if (key === 'Xizmatlar') {
      out.services =
        value === 'mijoz bilmaydi'
          ? []
          : value
              .split(',')
              .map((s) => s.trim())
              .filter(Boolean);
    } else if (key === 'Qulay vaqt') {
      out.preferredWhen =
        value === 'Bugun' ? 'today' : value === 'Ertaga' ? 'tomorrow' : 'agree';
    } else if (key === 'Manzil') {
      if (value === 'lokatsiya yuborilgan') out.locationSent = true;
      else out.addressText = value || null;
    }
  }
  return out;
}
