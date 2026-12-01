import { describe, expect, it } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';
import {
  catalogForFulfillment,
  catalogUnitPrice,
  filterServicesForFulfillment,
  rateFieldsForScope,
  serviceMatchesFulfillment,
} from './fulfillment-scope';

describe('serviceMatchesFulfillment', () => {
  it('both / bo‘sh — ikkala rejim', () => {
    expect(serviceMatchesFulfillment('both', 'workshop')).toBe(true);
    expect(serviceMatchesFulfillment('both', 'on_site')).toBe(true);
    expect(serviceMatchesFulfillment(undefined, 'on_site')).toBe(true);
  });

  it('faqat o‘z rejimiga', () => {
    expect(serviceMatchesFulfillment('workshop', 'workshop')).toBe(true);
    expect(serviceMatchesFulfillment('workshop', 'on_site')).toBe(false);
    expect(serviceMatchesFulfillment('on_site', 'on_site')).toBe(true);
    expect(serviceMatchesFulfillment('on_site', 'workshop')).toBe(false);
  });
});

describe('filterServicesForFulfillment', () => {
  const catalog = [
    { id: '1', fulfillmentScope: 'workshop' as const },
    { id: '2', fulfillmentScope: 'on_site' as const },
    { id: '3', fulfillmentScope: 'both' as const },
  ];

  it('sex — workshop + both', () => {
    expect(
      filterServicesForFulfillment(catalog, 'workshop').map((s) => s.id),
    ).toEqual(['1', '3']);
  });

  it('joyida — on_site + both', () => {
    expect(
      filterServicesForFulfillment(catalog, 'on_site').map((s) => s.id),
    ).toEqual(['2', '3']);
  });
});

describe('rateFieldsForScope', () => {
  it('on_site — faqat joyida yuvuvchi', () => {
    expect(rateFieldsForScope('on_site')).toEqual({
      washer: false,
      packager: false,
      onSiteWasher: true,
    });
  });

  it('workshop — sex rollari', () => {
    expect(rateFieldsForScope('workshop')).toEqual({
      washer: true,
      packager: true,
      onSiteWasher: false,
    });
  });

  it('both — hammasi', () => {
    expect(rateFieldsForScope('both')).toEqual({
      washer: true,
      packager: true,
      onSiteWasher: true,
    });
  });
});

describe('katalog narxi — tezkor buyurtma (faqat sexda)', () => {
  const svc = {
    fulfillmentScope: 'both' as const,
    pricePerUnit: '15000.00',
    onSitePricePerUnit: '25000.00',
    expressPricePerUnit: '22000.00',
  };

  it('sexdagi tezkor — tezkor narx; joyida — joyida narxi; kiritilmagan — standart', () => {
    expect(catalogUnitPrice(svc, { fulfillmentMode: 'workshop', orderType: 'express' })).toBe('22000.00');
    expect(catalogUnitPrice(svc, { fulfillmentMode: 'workshop', orderType: 'standard' })).toBe('15000.00');
    expect(catalogUnitPrice(svc, { fulfillmentMode: 'on_site', orderType: 'express' })).toBe('25000.00');
    expect(
      catalogUnitPrice({ ...svc, expressPricePerUnit: null }, { fulfillmentMode: 'workshop', orderType: 'express' }),
    ).toBe('15000.00');
  });

  it('kelishuv formasi katalogi tezkor narxni oladi', () => {
    expect(catalogForFulfillment([svc], 'workshop', 'express')[0].pricePerUnit).toBe('22000.00');
    expect(catalogForFulfillment([svc], 'workshop')[0].pricePerUnit).toBe('15000.00');
  });
});

describe('katalog narxi — sexda va joyida har xil', () => {
  const both = {
    fulfillmentScope: 'both' as const,
    pricePerUnit: '15000.00',
    onSitePricePerUnit: '22000.00',
  };

  it('joyida yuvishda joyida narxi, bo‘sh bo‘lsa — sex narxi', () => {
    expect(catalogUnitPrice(both, 'on_site')).toBe('22000.00');
    expect(catalogUnitPrice(both, 'workshop')).toBe('15000.00');
    expect(
      catalogUnitPrice({ ...both, onSitePricePerUnit: null }, 'on_site'),
    ).toBe('15000.00');
  });

  it('catalogForFulfillment filtrlaydi VA o‘sha turning narxini qo‘yadi', () => {
    const workshopOnly = { ...both, fulfillmentScope: 'workshop' as const };
    expect(catalogForFulfillment([both, workshopOnly], 'on_site')).toEqual([
      { ...both, pricePerUnit: '22000.00' },
    ]);
  });

  it('forma/kartalar katalogni xom filtrdan olmaydi', () => {
    // Xom `filterServicesForFulfillment` narxni tanlamaydi — u bilan
    // olingan katalog joyida yuvishda sex narxini ko'rsatardi.
    const roots = [
      path.resolve(__dirname, '../../../pages'),
      path.resolve(__dirname, '../../../../../mobile/app'),
      path.resolve(__dirname, '../../../../../mobile/src'),
    ];
    const offenders: string[] = [];
    const walk = (dir: string) => {
      if (!fs.existsSync(dir)) return;
      for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, e.name);
        if (e.isDirectory()) walk(full);
        else if (/\.tsx?$/.test(e.name) && !e.name.includes('.spec.')) {
          if (fs.readFileSync(full, 'utf8').includes('filterServicesForFulfillment(')) {
            offenders.push(full);
          }
        }
      }
    };
    roots.forEach(walk);
    expect(offenders).toEqual([]);
  });
});
