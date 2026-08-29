/**
 * Rol huquqlari va MENYU — web fayli bilan bitta manba.
 *
 * `frontend/src/lib/role-access.ts` platformadan mustaqil: undagi yagona tashqi
 * bog'lanish `lucide-react` (Metro uni `lucide-react-native` ga o'giradi) va
 * `@/stores/auth-store` (mobil store'ga ishora qiladi). Shuning uchun nusxa
 * ko'chirilmaydi — web'da menyu o'zgarsa mobil ham AYNAN shu o'zgarishni oladi.
 *
 * Shu sababli mobil marshrutlari ham web bilan bir xil yozilgan (`/my-pay`,
 * `/debtors`, `/cash-handover` ...): menyu `to` qiymatlari to'g'ridan-to'g'ri
 * expo-router havolasi bo'lib ishlaydi va AI yordamchining «Ochish» tugmalari
 * ikkala platformada bir xil sahifani ochadi.
 */
export * from '../../../frontend/src/lib/role-access';

import type { UserRole } from '~/stores/auth-store';

/** Faqat mobilda kerak bo'ladigan qo'shimcha tekshiruvlar. */
export function canAccessReports(role: UserRole | undefined): boolean {
  return role === 'company_admin';
}

export function canAccessAudit(role: UserRole | undefined): boolean {
  return role === 'company_admin';
}

export function canAccessMyCash(role: UserRole | undefined): boolean {
  return role === 'driver' || role === 'on_site_washer';
}

export function canAccessItemDetail(role: UserRole | undefined): boolean {
  return role === 'company_admin';
}
