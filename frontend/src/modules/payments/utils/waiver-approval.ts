/**
 * Maydondagi / sex stolida to‘lov oladigan xodimlar.
 * Limitdan ortiq kechish — kassir/rahbar tasdig‘i; rad → jarima.
 * Backend `FIELD_STAFF_ROLES` bilan sinxron.
 */
const FIELD_STAFF = new Set([
  'driver',
  'on_site_washer',
  'washer',
  'packager',
]);

export function isFieldStaffRole(role: string | undefined): boolean {
  return !!role && FIELD_STAFF.has(role);
}

/** Maydondagi xodim limitdan oshsa — butun summa tasdiq kutadi. */
export function waiverNeedsApproval(
  role: string | undefined,
  amount: number,
  autoLimit: number,
): boolean {
  if (!isFieldStaffRole(role)) return false;
  return amount > autoLimit + 0.01;
}
