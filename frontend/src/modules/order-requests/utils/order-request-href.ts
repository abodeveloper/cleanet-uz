import type { OrderRequest } from '../types/order-request.types';

/**
 * So'rovdan buyurtma formasiga: mijoz oldindan tanlangan bo'ladi. Buyurtma
 * saqlangach so'rov serverda O'ZI «buyurtma ochildi» bo'ladi va mijozga
 * botda xabar boradi — operator bu sahifaga qaytishi shart emas.
 */
export function buildOrderRequestOrderHref(request: OrderRequest): string {
  const params = new URLSearchParams();
  if (request.customer) {
    params.set('customerId', request.customer.id);
    params.set('phone', request.customer.phoneNumber);
  }
  return `/orders/new?${params.toString()}`;
}
