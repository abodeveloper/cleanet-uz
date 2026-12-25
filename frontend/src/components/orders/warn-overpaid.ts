import { appToast } from '@/lib/app-toast';
import { formatMoney } from '@/lib/utils';

/**
 * Buyum chiqqanda server ortiqcha to'lovni hisoblab beradi (`overpaymentAware`),
 * pul esa o'zi qaytmaydi — aytilmasa mijoz puli kassada unutilib qolardi.
 * Ulashilgan hook'da EMAS: mobil toast'ida `warning` yo'q.
 */
export function warnOverpaid(result: unknown) {
  const amount = Number(
    (result as { overpaidAmount?: string | null } | undefined)?.overpaidAmount ?? 0,
  );
  if (amount > 0.01) {
    appToast.warning('toast.orders.overpaid', { amount: formatMoney(amount) });
  }
}
