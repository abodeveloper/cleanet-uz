import { useMemo } from 'react';
import { useAuthStore } from '@/stores/auth-store';
import { useWaiverSettings } from '@/modules/companies';

const FIELD_STAFF = new Set(['driver', 'on_site_washer']);

/** Maydondagi xodim limitdan oshsa — butun summa tasdiq kutadi. */
export function waiverNeedsApproval(
  role: string | undefined,
  amount: number,
  autoLimit: number,
): boolean {
  if (!role || !FIELD_STAFF.has(role)) return false;
  return amount > autoLimit + 0.01;
}

export function useWaiverApprovalHint(waiveAmount: number) {
  const role = useAuthStore((s) => s.user?.role);
  const { autoLimit } = useWaiverSettings();
  return useMemo(
    () => waiverNeedsApproval(role, waiveAmount, autoLimit),
    [role, waiveAmount, autoLimit],
  );
}
