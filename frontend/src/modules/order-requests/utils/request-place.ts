import { splitFullAddress } from '@/modules/customers/address-details';
import type { OrderRequest } from '../types/order-request.types';

export type RequestPlace = {
  address: string;
  details: string;
  lat: number | undefined;
  lng: number | undefined;
};

/**
 * Mijoz so'rovda ko'rsatgan joy — formaga matni va nuqtasi BIRGA o'tadi.
 * Ilgari forma kartadagi eski manzilni olar, mijoz yozgani faqat tepadagi
 * ma'lumotnomada qolardi va haydovchi eski manzilga borardi (2026-12-25).
 * Matnsiz (faqat nuqta) so'rovda ham kartaning matni qo'yilmaydi: u boshqa
 * joyniki bo'lishi mumkin. Joy aytilmagan bo'lsa — `null`, karta qoladi.
 */
export function requestPlace(
  request: Pick<OrderRequest, 'addressText' | 'location'>,
  pointOnlyText: string,
): RequestPlace | null {
  const text = request.addressText?.trim() ?? '';
  if (!text && !request.location) return null;
  const split = splitFullAddress(text || pointOnlyText);
  return {
    address: split.address,
    details: split.details,
    lat: request.location?.lat,
    lng: request.location?.lng,
  };
}
