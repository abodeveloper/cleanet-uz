import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { OrderRequest } from '../types/order-request.types';
import { buildOrderRequestOrderHref } from './order-request-href';

/**
 * Bot so'rovi buyurtma IZOHIGA yozilmaydi.
 *
 * Ilgari «Kelishildi» buyurtma izohini «Botdan so'rov · Xizmat: Gilam ·
 * Olib ketish: Qo'ng'iroqda kelishiladi · Mijoz izohi: Menga telefon
 * qiling» bilan to'ldirardi. Izoh haydovchi va yuvuvchi kartasida turadi —
 * qo'ng'iroq allaqachon bo'lgan, ya'ni u yerda eskirgan, bajarilgan gap
 * qolardi (foydalanuvchi ko'rsatgan). Endi so'rov formada ma'lumotnoma,
 * mijoz izohi faqat operator ATAYLAB qo'shsa izohga o'tadi.
 */
const request = {
  id: 'req-1',
  fulfillmentMode: 'workshop',
  services: [{ id: 's', name: 'Gilam' }],
  preferredWhen: 'agree',
  comment: 'Menga telefon qiling',
  customer: { id: 'cust-1', phoneNumber: '+998901112233' },
} as unknown as OrderRequest;

describe('Bot so‘rovidan buyurtma ochish', () => {
  it('havola so‘rovni ID bilan olib boradi, izoh matnisiz', () => {
    const url = new URL(buildOrderRequestOrderHref(request), 'http://x');
    expect(url.searchParams.get('requestId')).toBe('req-1');
    expect(url.searchParams.get('customerId')).toBe('cust-1');
    expect(url.searchParams.get('fulfillmentMode')).toBe('workshop');
    expect(url.searchParams.has('notes')).toBe(false);
  });

  it('mijoz tanlagan tezkor buyurtma formasiga o‘tadi, joyida yuvishda — yo‘q', () => {
    const type = (r: Partial<OrderRequest>) =>
      new URL(buildOrderRequestOrderHref({ ...request, ...r }), 'http://x').searchParams.get('orderType');
    expect(type({ orderType: 'express' })).toBe('express');
    expect(type({ orderType: 'express', fulfillmentMode: 'on_site' })).toBeNull();
    expect(type({})).toBeNull();
  });

  it('buyurtma formasi izohni URL dan to‘ldirmaydi', () => {
    const src = readFileSync(
      resolve(__dirname, '../../../pages/CreateOrderPage.tsx'),
      'utf8',
    );
    expect(src).not.toMatch(/searchParams\.get\(["']notes["']\)/);
    expect(src).toContain('<OrderRequestReference');
  });

  it('«Botdan so‘rovlar» izoh yig‘maydi', () => {
    const src = readFileSync(
      resolve(__dirname, '../../../components/order-requests/request-parts.tsx'),
      'utf8',
    );
    expect(src).not.toMatch(/function orderNotes/);
    // Instagram murojaatida havola raqam ulangan nusxadan quriladi.
    expect(src).toMatch(/buildOrderRequestOrderHref\((request|target)\)/);
  });
});
