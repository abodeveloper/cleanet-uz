import { readFileSync } from 'fs';
import { join } from 'path';
import { describe, expect, it } from 'vitest';
import {
  collectItemPhysicalLocations,
  currentItemPhysicalLocations,
  placeWithArea,
} from './physical-locations';

/**
 * Drift-guard: OMBORDAGI BUYUMNING JOYI YO'QOLMASIN.
 *
 * Buyum omborga qo'yilgach ikki narsa o'zgaradi:
 *  1. u qadoqlash javonidan OLINADI — javon raqami ESKIRADI;
 *  2. uning yangi joyi buyurtma darajasidagi `warehouseLocation` bo'ladi.
 *
 * Ombor joyini umuman ko'rsatmaslik buyumni olib kelishi kerak bo'lgan
 * odamni noto'g'ri javonga yuboradi — «Sexdan berish» navbatida aynan
 * shu bo'lgan edi: faqat QADOQLASH javoni ko'rinardi.
 *
 * Eski javon raqami O'CHIRILMAYDI (buyum qayerlardan o'tgani ko'rinib
 * tursin), lekin u JORIY joy sifatida belgilanmaydi.
 */
describe('ombordagi buyum — joyi to‘g‘ri ko‘rsatiladi', () => {
  const item = {
    rackNumber: 'A2',
    dryingLocation: null,
    intakeLocation: null,
  };
  const codeOf = (entries: { code: string }[]) => entries.map((e) => e.code);
  const currentOf = (entries: { code: string; current: boolean }[]) =>
    entries.filter((e) => e.current).map((e) => e.code);

  it('omborga qo‘yilmaganda qadoqlash javoni JORIY joy', () => {
    const entries = collectItemPhysicalLocations(item, {
      itemStatus: 'ready_for_delivery',
    });
    expect(currentOf(entries)).toEqual(['packaging_rack']);
  });

  it('omborga qo‘yilganda javon KO‘RINADI, lekin joriy emas', () => {
    // Buyum ombor javoniga ko'chgan — eski javonga yuborib bo'lmaydi,
    // lekin u qayerdan kelgani ko'rinib tursin.
    const entries = collectItemPhysicalLocations(item, {
      itemStatus: 'ready_for_delivery',
      orderWarehouseLocation: 'B-14',
    });
    expect(codeOf(entries)).toContain('packaging_rack');
    expect(currentOf(entries)).toEqual([]);
  });

  it('bo‘sh ombor joyi javonni joriylikdan chiqarmaydi', () => {
    for (const value of [null, undefined, '   ']) {
      const entries = collectItemPhysicalLocations(item, {
        itemStatus: 'packaged',
        orderWarehouseLocation: value,
      });
      expect(currentOf(entries)).toEqual(['packaging_rack']);
    }
  });

  it('o‘tgan bosqichlarning joyi YO‘QOLMAYDI', () => {
    // Gilam qadoqlangach sexdagi joy va quritish joyi butunlay
    // yo'qolardi — buyum qayerlardan o'tgani jadvaldan bilinmasdi.
    const entries = collectItemPhysicalLocations(
      { rackNumber: 'A1', dryingLocation: '2-qator', intakeLocation: '3' },
      { itemStatus: 'packaged' },
    );
    expect(codeOf(entries)).toEqual([
      'intake_location',
      'drying_location',
      'packaging_rack',
    ]);
    expect(currentOf(entries)).toEqual(['packaging_rack']);
  });

  it('joriy joy ekranda AJRATIB ko‘rsatiladi', () => {
    const list = readFileSync(
      join(__dirname, '../../../components/orders/PhysicalLocationList.tsx'),
      'utf8',
    );
    // Eskilari so'nik, joriysi belgili — aks holda «hammasi ko'rinadi»
    // degani ro'yxatni o'qib bo'lmaydigan qilib qo'yardi.
    expect(list).toContain('entry.current');
    expect(list).toContain('text-muted-foreground/70');
  });

  it('ish joyi kartasida FAQAT joriy joy chiqadi', () => {
    // Kartada odamning yagona savoli «gilamni qayerdan olaman?».
    // Uchta joy yonma-yon turgani javobni ko'mib tashlardi.
    const entries = currentItemPhysicalLocations(
      { rackNumber: 'A1', dryingLocation: '2-qator', intakeLocation: '3' },
      { itemStatus: 'packaged' },
    );
    expect(codeOf(entries)).toEqual(['packaging_rack']);
  });

  it('kartadagi buyumlar jadvali joriy joy yordamchisini ishlatadi', () => {
    // Xom `collectItemPhysicalLocations` qaytsa kartada yana uchta joy
    // chiqib, buyum hozir qayerdaligi bilinmasdi.
    const parts = readFileSync(
      join(__dirname, '../../../pages/tasks/taskCardParts.tsx'),
      'utf8',
    );
    const summary = parts.slice(
      parts.indexOf('export function ReadyOrderItemsSummary'),
      parts.indexOf('export function TaskCardPricingFooter'),
    );
    expect(summary).toContain('currentItemPhysicalLocations(');
    expect(summary).not.toContain('collectItemPhysicalLocations(');
  });

  it('buyurtma tafsilotida hamma joy qoladi', () => {
    // Tafsilotdagi savol boshqacha: «buyum qayerlardan o'tgan?».
    const detail = readFileSync(
      join(__dirname, '../../../pages/OrderDetailPage.tsx'),
      'utf8',
    );
    expect(detail).toContain('ItemPhysicalLocationList');

    const list = readFileSync(
      join(__dirname, '../../../components/orders/PhysicalLocationList.tsx'),
      'utf8',
    );
    expect(list).toContain('collectItemPhysicalLocations(');
  });

  it('«Sexdan berish» kartasi ombor joyini ko‘rsatadi', () => {
    const card = readFileSync(
      join(__dirname, '../../../pages/tasks/OperatorReadyCard.tsx'),
      'utf8',
    );
    expect(card).toContain('order.warehouseLocation');
    expect(card).toContain('warehouseLocation={order.warehouseLocation}');
  });

  it('reja bosqichida ombor izlari o‘chirilmaydi', () => {
    // Operator vaqtni kelishganda gilam hali javonda turadi. Tozalash
    // faqat buyum jismonan chiqib ketganda.
    const delivery = readFileSync(
      join(
        __dirname,
        '../../../../../backend/src/modules/orders/order-delivery.service.ts',
      ),
      'utf8',
    );
    const assign = delivery.slice(
      delivery.indexOf('async assignDeliveryDriver'),
      delivery.indexOf('const RETRIEVABLE'),
    );
    expect(assign).not.toMatch(/order\.warehouseLocation = null/);

    const workshop = readFileSync(
      join(
        __dirname,
        '../../../../../backend/src/modules/orders/order-workshop.service.ts',
      ),
      'utf8',
    );
    // Tozalash sexdan berishda — va joyning O'ZI eslab qolinadi
    // (buyum qaytsa «oldingi joyga qaytaramizmi?» deb so'raladi).
    expect(workshop).toContain('releasedStorageFields(order)');
  });
});

describe('joy nomi kod yonida', () => {
  it('alohida joy — «Nozik qabuli · C», umumiy joy — faqat kod', () => {
    expect(placeWithArea('C', 'Nozik qabuli')).toBe('Nozik qabuli · C');
    expect(placeWithArea('C', null)).toBe('C');
    expect(placeWithArea(null, 'Nozik qabuli')).toBe('');
    expect(
      currentItemPhysicalLocations(
        { intakeLocation: 'C', intakeAreaName: 'Nozik qabuli' },
        { itemStatus: 'queued' },
      ).map((e) => e.value),
    ).toEqual(['Nozik qabuli · C']);
  });
});
