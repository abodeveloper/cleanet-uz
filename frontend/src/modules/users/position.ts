/**
 * Lavozim (odamning o'rni) va ish (u qilgan narsa) — ikki xil savol.
 *
 * Egasi 2026-12-21: «Yuvuvchi» va «Qadoqlovchi» bitta «Tsex xodimi»; kim
 * nima qilishi bo'lim sahifasidagi ishlardan (`workshop_jobs`). Hozircha
 * faqat ko'rinishda: bazadagi rol (`washer` / `packager`) qoladi — muzlatilgan
 * mobil ilova va ~800 joy shu rolni o'qiydi. Saqlangan rol endi «asosiy
 * ishi» ma'nosida: ruxsat berilmagan (NULL) odam shu ishni hamma bo'limda
 * qiladi.
 *
 * Shuning uchun «Yuvuvchi» / «Qadoqlovchi» so'zlari ish tarixida qoladi
 * («Yuvuvchi Sardor yuvdi»): u yerda gap ish haqida. Lavozim chiqadigan
 * joylar (ro'yxat, profil, menyu) `positionKey` dan foydalanadi.
 *
 * Rad etilgan: yangi `workshop_worker` rol — mobil ilova noma'lum rolda
 * ishlamay qoladi; rollarni umuman qayta nomlash — ish tarixi «kim yuvdi,
 * kim qadoqladi» ni ajrata olmay qolardi.
 */
export const WORKSHOP_POSITION = 'workshop';

export type WorkshopMainJob = 'washer' | 'packager';

export function isWorkshopRole(role: string | null | undefined): role is WorkshopMainJob {
  return role === 'washer' || role === 'packager';
}

/** Lavozim kaliti: `washer` / `packager` → `workshop`, qolganlari o'zi. */
export function positionKey(role: string): string {
  return isWorkshopRole(role) ? WORKSHOP_POSITION : role;
}

/** Lavozim tanlovi tartibi — xodim formasi va ro'yxat chiplari bir xil. */
export const POSITION_ORDER = [
  'operator',
  'manager',
  'cashier',
  'driver',
  'on_site_washer',
  WORKSHOP_POSITION,
  'company_admin',
] as const;

/**
 * Formadagi «Tsex xodimi» tanlovi → saqlanadigan rol. Avval tsex xodimi
 * bo'lgan odamning asosiy ishi saqlanadi: tanlov rolni o'zgartirmasin
 * (rol o'zgarsa bo'limlardagi ishlari o'chadi).
 */
export function roleFromPosition(position: string, current: string): string {
  if (position !== WORKSHOP_POSITION) return position;
  return isWorkshopRole(current) ? current : 'washer';
}

/** Rol bo'yicha sonlar → lavozim bo'yicha (tsexdagi ikki rol qo'shiladi). */
export function countsByPosition(counts: Record<string, number> | undefined): Record<string, number> {
  const out: Record<string, number> = {};
  for (const [role, n] of Object.entries(counts ?? {})) {
    const key = positionKey(role);
    out[key] = (out[key] ?? 0) + n;
  }
  return out;
}
