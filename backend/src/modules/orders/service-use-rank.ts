/** Ko'p ishlatilgan xizmat shu davrdagi buyumlar soniga qarab topiladi. */
export const SERVICE_USE_WINDOW_DAYS = 90;

/**
 * Xizmat tanlash ro'yxati: kompaniyada eng ko'p ishlatilgani tepada, qolgani
 * alifbo bo'yicha. Haydovchi eshik oldida 40+ xizmatni aylantirmasin — avval
 * «Adyol», «Avto chexol» chiqib, asosiy «Gilam yuvish» pastda qolardi.
 *
 * Serverda tartiblanadi: tanlov oynasi to'rt ekranda bitta (haydovchi, sex
 * qabuli, joyida yuvish, buyurtma yaratish) — har birida alohida hisoblash
 * rad etildi. Hali buyum yo'q kompaniyada tartib o'zgarmaydi (alifbo).
 */
export function rankServicesByUse<T extends { id: string; name: string }>(
  services: T[],
  useCounts: Map<string, number>,
): T[] {
  return [...services].sort((a, b) => {
    const diff = (useCounts.get(b.id) ?? 0) - (useCounts.get(a.id) ?? 0);
    return diff !== 0 ? diff : a.name.localeCompare(b.name);
  });
}
