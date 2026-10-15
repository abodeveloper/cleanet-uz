import type { OrderRequest } from '../types/order-request.types';

/**
 * «Kelishildi» → buyurtma formasi so'rov ma'lumoti bilan: mijoz (telefon
 * bo'yicha o'zi yuklanadi), yuvish turi va izoh (xizmatlar + mijoz gapi).
 * Buyurtma saqlangach so'rov serverda O'ZI yopiladi va mijozga botda xabar
 * boradi. Izoh matni operator tilida yig'iladi (`notes`).
 */
export function buildOrderRequestOrderHref(
  request: OrderRequest,
  notes: string,
): string {
  const params = new URLSearchParams();
  if (request.customer.id) params.set('customerId', request.customer.id);
  if (request.customer.phoneNumber) params.set('phone', request.customer.phoneNumber);
  if (request.fulfillmentMode) params.set('fulfillmentMode', request.fulfillmentMode);
  if (notes) params.set('notes', notes);
  return `/orders/new?${params.toString()}`;
}
