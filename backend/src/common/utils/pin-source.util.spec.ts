import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  isProofPin,
  pinDeclarationChanges,
  pinMoved,
  pinQuality,
  proofPinSql,
  staffPinSource,
} from './pin-source.util';

describe('nuqta manbasi', () => {
  it('ofisdan qo‘yilgani — taxminiy, joyidagi — aniq', () => {
    expect(pinQuality('search')).toBe('approx');
    // Operator xaritada surgani ham taxmin — u uyni ko‘rmagan.
    expect(pinQuality('map')).toBe('approx');
    for (const s of ['customer', 'visit', 'field', 'office', null, undefined]) {
      expect(pinQuality(s)).toBe('exact');
    }
  });

  it('isbot: taxminiy — yo‘q; haydovchi shu buyurtmada qo‘ygani — yo‘q, keyingisida — ha', () => {
    expect(isProofPin(null, false)).toBe(true);
    expect(isProofPin('customer', false)).toBe(true);
    expect(isProofPin('search', false)).toBe(false);
    expect(isProofPin('map', false)).toBe(false);
    expect(isProofPin('field', true)).toBe(false);
    expect(isProofPin('field', false)).toBe(true);
    expect(isProofPin('office', false)).toBe(true);
  });

  it('SQL sharti isProofPin bilan bir xil qoidani yozadi', () => {
    const sql = proofPinSql('o.src', 'o.self');
    expect(sql).toContain("COALESCE(o.src, '') NOT IN ('search', 'map')");
    expect(sql).toContain('NOT (o.self)');
  });

  describe('ofis saqlashi (staffPinSource)', () => {
    const at = { prevLat: '41.3000000', prevLng: '69.2000000' };

    it('nuqta yo‘q — manba ham yo‘q', () => {
      expect(staffPinSource({ ...at, prevSource: 'map', lat: null, lng: null })).toBeNull();
    });

    it('nuqta joyida — haydovchi yoki mijoz qo‘ygan aniq joy buzilmaydi', () => {
      for (const prev of ['field', 'customer', 'visit']) {
        expect(
          staffPinSource({ ...at, prevSource: prev, lat: 41.3, lng: 69.2, requested: 'map' }),
        ).toBe(prev);
      }
    });

    it('nuqta ko‘chsa — ofis taxmini; tashrifdan saqlangani — visit', () => {
      const moved = { ...at, prevSource: 'field', lat: 41.31, lng: 69.2 };
      expect(staffPinSource({ ...moved, requested: 'map' })).toBe('map');
      expect(staffPinSource({ ...moved, requested: 'search' })).toBe('search');
      expect(staffPinSource({ ...moved, requested: 'visit' })).toBe('visit');
      expect(staffPinSource({ ...moved, requested: 'hack' })).toBeNull();
    });

    it('operator o‘z taxminini ATAYLAB «aniq» qiladi va qaytarib oladi', () => {
      const still = { ...at, lat: 41.3, lng: 69.2 };
      expect(staffPinSource({ ...still, prevSource: 'search', requested: 'office' })).toBe('office');
      expect(staffPinSource({ ...still, prevSource: 'map', requested: 'office' })).toBe('office');
      expect(staffPinSource({ ...still, prevSource: 'office', requested: 'map' })).toBe('map');
      // Boshqalar qo‘ygan aniq joy ofis saqlashida o‘zgarmaydi.
      for (const prev of ['field', 'customer', 'visit']) {
        expect(staffPinSource({ ...still, prevSource: prev, requested: 'office' })).toBe(prev);
      }
      // Surilgan nuqta — yana taxmin, belgi o‘zi qolmaydi.
      expect(
        staffPinSource({ ...at, prevSource: 'office', lat: 41.31, lng: 69.2, requested: 'map' }),
      ).toBe('map');
      expect(pinDeclarationChanges('search', 'office')).toBe(true);
      expect(pinDeclarationChanges('search', 'map')).toBe(false);
      expect(pinDeclarationChanges('customer', 'map')).toBe(false);
    });

    it('pinMoved decimal satr va sonni bir xil ko‘radi', () => {
      expect(pinMoved({ ...at, lat: 41.3, lng: 69.2 })).toBe(false);
      expect(pinMoved({ ...at, lat: 41.3001, lng: 69.2 })).toBe(true);
    });
  });

  describe('nuqta yozadigan yo‘llar manbani ham yozadi', () => {
    const read = (...parts: string[]) =>
      readFileSync(join(__dirname, '..', '..', 'modules', ...parts), 'utf8');

    it('buyurtma nuqtasi', () => {
      const support = read('orders', 'order-support.service.ts');
      expect(support).toContain('order.servicePinSource = isField');
      // Haydovchi taxminiy nuqtani tuzata oladi — eski «allaqachon bor» to‘sig‘i yo‘q.
      expect(support).not.toContain('Xaritada nuqta allaqachon bor');
      expect(read('customers', 'customers.service.ts')).not.toContain(
        'Xaritada nuqta allaqachon bor',
      );
      expect(read('orders', 'orders.service.ts')).toContain(
        'asPinSource(dto.serviceLocationSource)',
      );
    });

    it('mijoz kartasi', () => {
      const svc = read('customers', 'customers.service.ts');
      expect(svc.match(/customer\.locationSource =/g)?.length).toBe(2);
      expect(svc).toContain('asPinSource(dto.locationSource)');
    });

    it('bot: faqat mijozning O‘ZI yuborgani `customer`', () => {
      const lookup = read('telegram-bot', 'telegram-customer-lookup.ts');
      expect(lookup).toContain(
        'if (source === CustomerLocationSource.TELEGRAM_CUSTOMER)',
      );
      expect(lookup).toContain("customer.locationSource = 'field'");
      expect(read('telegram-bot', 'telegram-bot.service.ts')).toContain(
        'fieldActor:',
      );
      expect(read('telegram-bot', 'customer-bot-request.service.ts')).toContain(
        "customer.locationSource = 'customer'",
      );
    });
  });
});
