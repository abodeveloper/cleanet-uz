import { describe, expect, it } from 'vitest';
import {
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
