import type { ReadinessItem, ReadinessKey } from './types';

/**
 * Har band QAYERDA tuzatiladi. Sof fayl (UI import qilmaydi) — mobil ham
 * ishlatadi. Sozlamalar tablari `?tab=` bilan ochiladi (`useUrlTabs`).
 * `focus` — sahifa shu maydonga suriladi va u belgilanadi (`useFocusTarget`):
 * «Korxona» sahifasida turib «Sozlash» bosilsa ekranda hech narsa o'zgarmasdi.
 * `add` / `opening` — kerakli oyna darhol ochiladi (`useUrlAction`).
 */
export const READINESS_HREF: Record<ReadinessKey, string> = {
  // Kassir — xodim: «Xodimlar»da qo'shiladi yoki mavjud xodimga rol beriladi.
  cashier: '/users?add=cashier',
  services: '/services',
  pay_plans: '/users?payStructure=unset',
  service_rates: '/settings?tab=payroll&focus=service_rates',
  drivers: '/users?add=driver',
  profile: '/settings?tab=company&focus=customerPhone',
  opening_balance: '/finance/cashboxes?opening=1',
  // «Korxona → Mijozlar uchun aloqa → Xaritadagi joy» (davomatdagi sex joyi bilan bitta).
  workshop_location: '/settings?tab=company&focus=workshopLocation',
  click: '/settings?tab=company-click',
  customer_bot: '/settings?tab=customer-bot',
};

/** Aloqada telefon bor, manzil yo'q bo'lsa — manzil maydoniga. */
export const readinessHref = (item: ReadinessItem) =>
  item.key === 'profile' && item.missing[0] === 'address'
    ? '/settings?tab=company&focus=address'
    : READINESS_HREF[item.key];
