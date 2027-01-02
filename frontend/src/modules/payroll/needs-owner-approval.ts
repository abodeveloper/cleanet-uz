/**
 * Kassir o'ziga yoki boshqa kassirga pul yozsa — avval rahbar tasdiqlaydi.
 * Qaror serverda (`SelfPayoutService.applies`), bu faqat oynani to'g'ri yozadi.
 */
export function needsOwnerApproval(
  me: { id: string; role: string } | null | undefined,
  worker: { id: string; role?: string | null },
): 'self' | 'cashier' | null {
  if (!me || !worker.id) return null;
  if (worker.id === me.id) return 'self';
  return me.role === 'cashier' && worker.role === 'cashier' ? 'cashier' : null;
}
