import { useMemo } from 'react';
import { useAuthStore } from '@/stores/auth-store';
import { useCompanyAllowedActions } from '@/modules/companies/hooks/useCompanyBranding';
import { managerMay } from '@/lib/role-access';

/**
 * «Menejer huquqlari» — ekrandagi tugmalar uchun. Boshqa rollarda hammasi
 * `true`: bu hook faqat menejerni cheklaydi, ularning huquqi o'z joyida.
 * Haqiqiy to'siq serverda (`@ManagerGate`), bu yerda bajarib bo'lmaydigan
 * tugma ko'rsatilmasin deb.
 */
export function useManagerAccess() {
  const role = useAuthStore((s) => s.user?.role);
  const allowed = useCompanyAllowedActions();
  return useMemo(
    () => ({
      orders: managerMay(role, 'manager_orders', allowed),
      orderCancel: managerMay(role, 'manager_order_cancel', allowed),
      customers: managerMay(role, 'manager_customers', allowed),
      staffPay: managerMay(role, 'manager_staff_pay', allowed),
      // Tushum, qarz va xodim orqali o'tgan summa — sozlama emas, har doim yopiq.
      companyMoney: role !== 'manager',
      attendance: managerMay(role, 'manager_attendance', allowed),
    }),
    [role, allowed],
  );
}
