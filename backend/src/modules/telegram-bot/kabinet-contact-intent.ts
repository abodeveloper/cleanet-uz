/**
 * «Kabinetda raqamni ulashish» belgisi.
 *
 * Mini App'dagi `requestContact()` raqamni botga ODDIY kontakt xabari bo'lib
 * yuboradi — botdagi «Raqamni ulashish» tugmasidan farqi yo'q. Farq faqat
 * keyingi qadamda: mijoz Kabinetda turibdi, unga chatda «ismingizni yozing»
 * oqimi emas, darhol ulangan hisob kerak. Shuning uchun Kabinet so'rashdan
 * OLDIN shu belgini qo'yadi (`session` → `expectContact`), bot esa kontakt
 * kelganda uni BIR MARTA iste'mol qiladi.
 *
 * Xotirada, chunki umri 3 daqiqa va backend bitta jarayon: server qayta
 * ishga tushsa belgi yo'qoladi va kontakt eski yo'ldan o'tadi (chatda) —
 * hech narsa buzilmaydi. Bot sessiyasiga ATAYLAB yozilmaydi: u chatdagi
 * ochiq buyurtma qoralamasini bosib ketardi.
 */
export const KABINET_CONTACT_TTL_MS = 3 * 60_000;

const intents = new Map<string, number>();

const key = (companyId: string, chatId: string) => `${companyId}:${chatId}`;

export function markKabinetContactIntent(
  companyId: string,
  chatId: string,
  now = Date.now(),
): void {
  for (const [k, until] of intents) if (until <= now) intents.delete(k);
  intents.set(key(companyId, chatId), now + KABINET_CONTACT_TTL_MS);
}

/** Belgi bor va muddati o'tmagan bo'lsa — `true` va belgi o'chadi. */
export function consumeKabinetContactIntent(
  companyId: string,
  chatId: string,
  now = Date.now(),
): boolean {
  const k = key(companyId, chatId);
  const until = intents.get(k);
  intents.delete(k);
  return until !== undefined && until > now;
}

/**
 * «Asosiy raqamni almashtirish» belgisi — ULANGAN mijoz Kabinetda tugmani
 * bosdi. Kelgan kontakt ulash uchun emas, raqamni almashtirish uchun.
 */
const phoneChanges = new Map<string, number>();

export function markKabinetPhoneChangeIntent(
  companyId: string,
  chatId: string,
  now = Date.now(),
): void {
  for (const [k, until] of phoneChanges) if (until <= now) phoneChanges.delete(k);
  phoneChanges.set(key(companyId, chatId), now + KABINET_CONTACT_TTL_MS);
}

export function consumeKabinetPhoneChangeIntent(
  companyId: string,
  chatId: string,
  now = Date.now(),
): boolean {
  const k = key(companyId, chatId);
  const until = phoneChanges.get(k);
  phoneChanges.delete(k);
  return until !== undefined && until > now;
}
