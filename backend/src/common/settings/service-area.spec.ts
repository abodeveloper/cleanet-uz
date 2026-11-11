import {
  distanceKm,
  sanitizeServiceArea,
  serviceAreaCheck,
  serviceAreaSearchBox,
} from './service-area';

const NAVOIY = { lat: 40.1, lng: 65.37 };
const NEAR = { lat: 40.12, lng: 65.4 };
const TASHKENT = { lat: 41.31, lng: 69.28 };

describe('xizmat hududi', () => {
  it('radius kiritilmaguncha hudud yo‘q', () => {
    expect(sanitizeServiceArea(null)).toEqual({ radiusKm: null, outside: 'flag' });
    expect(sanitizeServiceArea({ radiusKm: 0 }).radiusKm).toBeNull();
    expect(sanitizeServiceArea({ radiusKm: '' }).radiusKm).toBeNull();
    expect(serviceAreaCheck(sanitizeServiceArea(null), NAVOIY, TASHKENT)).toBeNull();
  });

  it('radius chegaralanadi, noma’lum rejim — «belgilash»', () => {
    expect(sanitizeServiceArea({ radiusKm: 9999 }).radiusKm).toBe(300);
    expect(sanitizeServiceArea({ radiusKm: 30.4, outside: 'reject' })).toEqual({
      radiusKm: 30,
      outside: 'reject',
    });
    expect(sanitizeServiceArea({ radiusKm: 30, outside: 'x' }).outside).toBe('flag');
  });

  it('masofa to‘g‘ri chiziq bo‘yicha', () => {
    expect(distanceKm(NAVOIY, NAVOIY)).toBe(0);
    const d = distanceKm(NAVOIY, TASHKENT);
    expect(d).toBeGreaterThan(330);
    expect(d).toBeLessThan(380);
  });

  it('ichkarida / tashqarida', () => {
    const area = sanitizeServiceArea({ radiusKm: 30 });
    expect(serviceAreaCheck(area, NAVOIY, NEAR)?.outside).toBe(false);
    const far = serviceAreaCheck(area, NAVOIY, TASHKENT);
    expect(far?.outside).toBe(true);
    expect(far?.distanceKm).toBeGreaterThan(330);
  });

  it('sex nuqtasi yoki tekshiriladigan nuqta bo‘lmasa hukm yo‘q', () => {
    const area = sanitizeServiceArea({ radiusKm: 30 });
    expect(serviceAreaCheck(area, null, NEAR)).toBeNull();
    expect(serviceAreaCheck(area, NAVOIY, null)).toBeNull();
  });

  it('qidiruv to‘rtburchagi hududni zaxira bilan qamraydi', () => {
    const box = serviceAreaSearchBox(NAVOIY, 30);
    expect(box.minLat).toBeLessThan(NAVOIY.lat - 30 / 111);
    expect(box.maxLat).toBeGreaterThan(NAVOIY.lat + 30 / 111);
    expect(box.minLng).toBeLessThan(box.maxLng);
    // Boshqa shahar to‘rtburchakka kirmaydi.
    expect(TASHKENT.lng).toBeGreaterThan(box.maxLng);
  });
});
