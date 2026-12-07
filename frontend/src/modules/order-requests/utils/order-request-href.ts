import type { OrderRequest } from '../types/order-request.types';

/**
 * «Kelishildi» → buyurtma formasi so'rov bilan: mijoz (telefon bo'yicha o'zi
 * yuklanadi), yuvish turi va `requestId`. So'rov ma'lumoti IZOHGA
 * yozilmaydi — forma uni tepada ma'lumotnoma bo'lib ko'rsatadi. Izoh
 * haydovchi va yuvuvchi kartasida turadi: «Qo'ng'iroqda kelishiladi»
 * kabi eskirgan, allaqachon bajarilgan gap u yerda yolg'on bo'lardi.
 * Buyurtma saqlangach so'rov serverda O'ZI yopiladi.
 */
export function buildOrderRequestOrderHref(request: OrderRequest): string {
  const params = new URLSearchParams();
  if (request.customer.id) params.set('customerId', request.customer.id);
  if (request.customer.phoneNumber) params.set('phone', request.customer.phoneNumber);
  if (request.fulfillmentMode) params.set('fulfillmentMode', request.fulfillmentMode);
  // Joyida yuvishda tur yo'q.
  if (request.orderType && request.fulfillmentMode !== 'on_site') params.set('orderType', request.orderType);
  params.set('requestId', request.id);
  return `/orders/new?${params.toString()}`;
}
