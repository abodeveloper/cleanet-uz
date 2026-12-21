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

/**
 * Lavozimga qarab sozlanadigan ro'yxatda (davomat chiplari, AI chegarasi)
 * bitta tanlov. `roles` — u yozadigan saqlangan rollar; `mixedJob` — eski
 * sozlama ikki rolga har xil saqlangani uchun alohida chiqqan yarmi.
 */
export type PositionChoice = {
  key: string;
  roles: string[];
  mixedJob?: WorkshopMainJob;
};

/**
 * Rollar ro'yxati → lavozim tanlovlari: yuvuvchi va qadoqlovchi bitta
 * «Tsex xodimi» (egasi 2026-12-21: davomat, AI chegarasi odamga qarab).
 * Saqlangan ma'lumot o'zgarmaydi — ikkala kalit qoladi, muzlatilgan mobil
 * ilova ularni o'qiydi. Eski sozlamada ikkalasi har xil bo'lsa (`same`
 * false), ikki qator «asosiy ishi» bilan chiqadi: birlashtirib ko'rsatish
 * birining qiymatini yashirardi, jim birlashtirish esa rahbar bilmagan
 * holda kimgadir ruxsat berardi yoki olib qo'yardi.
 */
export function positionChoices(
  roles: readonly string[],
  same: (washer: string, packager: string) => boolean,
): PositionChoice[] {
  const out: PositionChoice[] = [];
  const both = roles.includes('washer') && roles.includes('packager');
  for (const role of roles) {
    if (!both || !isWorkshopRole(role)) {
      out.push({ key: role, roles: [role] });
      continue;
    }
    if (out.some((c) => c.key === WORKSHOP_POSITION || c.mixedJob)) continue;
    if (same('washer', 'packager')) {
      out.push({ key: WORKSHOP_POSITION, roles: ['washer', 'packager'] });
    } else {
      out.push({ key: 'washer', roles: ['washer'], mixedJob: 'washer' });
      out.push({ key: 'packager', roles: ['packager'], mixedJob: 'packager' });
    }
  }
  return out;
}

/** Chip bosildi: tanlovning hamma rollari birga yoqiladi yoki o'chadi. */
export function togglePositionChoice(value: readonly string[], choice: PositionChoice): string[] {
  const on = choice.roles.every((r) => value.includes(r));
  return on
    ? value.filter((r) => !choice.roles.includes(r))
    : [...value, ...choice.roles.filter((r) => !value.includes(r))];
}
