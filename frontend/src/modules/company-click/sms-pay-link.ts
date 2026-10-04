/**
 * Click havolasini mijozning O'Z raqamiga SMS bilan yuborish havolasi.
 *
 * Raqam ma'lum bo'lsa haydovchi qabul qiluvchini qidirmasin: SMS ilovasi
 * raqam va matn to'ldirilgan holda ochiladi, faqat «Yuborish» qoladi.
 * Telegram'da bunday yo'l yo'q (`t.me/share` qabul qiluvchini tanlatadi).
 *
 * `?&body=` — iOS (`&body`) va Android (`?body`) ikkalasi o'qiydigan shakl.
 * Fayl UI import qilmaydi — web va mobil ulashadi.
 */
export function buildSmsPayLink(
  phone: string | null | undefined,
  url: string,
): string | null {
  const digits = (phone ?? '').replace(/[^\d+]/g, '');
  if (digits.replace(/\D/g, '').length < 7) return null;
  return `sms:${digits}?&body=${encodeURIComponent(url)}`;
}
