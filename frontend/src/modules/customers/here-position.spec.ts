import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { locationBlockOf, phonePlatformOf, pickHerePosition } from './here-position';

const read = (rel: string) => readFileSync(resolve(__dirname, rel), 'utf8');
const door = { lat: 41.3, lng: 69.28 };
// ~70 m sharqda — mashina katta yo'lda qolgan.
const van = { lat: 41.3, lng: 69.28084 };
// ~1,2 km uzoqda — mashina umuman boshqa joyda.
const farVan = { lat: 41.3, lng: 69.2945 };

describe('«Shu yerda turibman» — telefon yoki mashina trackeri', () => {
  it('eshik oldida aniq telefon — telefon (mashina narida turgan bo‘lsa ham)', () => {
    const p = pickHerePosition({ ...door, accuracy: 8 }, van);
    expect(p).toMatchObject({ source: 'phone', poor: false });
  });

  it('bino ichida noaniq telefon, mashina yaqinda — tracker', () => {
    const p = pickHerePosition({ ...door, accuracy: 300 }, van);
    expect(p?.source).toBe('tracker');
  });

  it('mashina telefon doirasidan juda uzoq — telefon, ogohlantirish bilan', () => {
    const p = pickHerePosition({ ...door, accuracy: 120 }, farVan);
    expect(p).toMatchObject({ source: 'phone', poor: true });
  });

  it('trackersiz mashina / mashinasiz haydovchi — faqat telefon', () => {
    expect(pickHerePosition({ ...door, accuracy: 12 }, null)).toMatchObject({
      source: 'phone',
      poor: false,
    });
    expect(pickHerePosition({ ...door, accuracy: 400 }, null)).toMatchObject({
      source: 'phone',
      poor: true,
    });
  });

  it('telefonda joylashuv o‘chiq, tracker bor — tracker; ikkalasi yo‘q — null', () => {
    expect(pickHerePosition(null, van)?.source).toBe('tracker');
    expect(pickHerePosition(null, null)).toBeNull();
  });

  it('joy olinmasa — sababga qarab to‘siq', () => {
    expect(locationBlockOf({ errorCode: 'unavailable', secure: true })).toBe('off');
    expect(locationBlockOf({ errorCode: 'timeout', secure: true })).toBe('off');
    expect(locationBlockOf({ errorCode: 'denied', secure: true })).toBe('denied');
    expect(locationBlockOf({ errorCode: 'denied', secure: false })).toBe('insecure');
    expect(phonePlatformOf('Mozilla/5.0 (Linux; Android 13)')).toBe('android');
    expect(phonePlatformOf('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0)')).toBe('ios');
  });

  it('ekranga ulangan: tracker so‘raladi, joylashuv yoqilsa o‘zi qayta urinadi', () => {
    const picker = read('../../components/customers/CustomerLocationPicker.tsx');
    expect(picker).toContain('pickHerePosition(phone, tracker)');
    expect(picker).toContain("document.addEventListener('visibilitychange', retry)");
    const parts = read('../../pages/tasks/taskCardParts.tsx');
    expect(parts).toContain('driverTrackingApi.vehiclePosition()');
  });
});
