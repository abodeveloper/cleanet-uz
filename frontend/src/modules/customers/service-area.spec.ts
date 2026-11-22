import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  SERVICE_AREA_OUTSIDE_MODES,
  SERVICE_AREA_RADIUS_KM,
  areaKmText,
  readServiceAreaForm,
  serializeServiceAreaForm,
  serviceAreaCheck,
} from './service-area';

const read = (rel: string) => readFileSync(resolve(__dirname, rel), 'utf8');
const AREA = { radiusKm: 30, outside: 'flag' as const, center: { lat: 40.1, lng: 65.37 } };

describe('xizmat hududi', () => {
  it('hudud bo‘lmasa yoki nuqta bo‘lmasa hukm yo‘q', () => {
    expect(serviceAreaCheck(null, 40.1, 65.4)).toBeNull();
    expect(serviceAreaCheck(AREA, undefined, 65.4)).toBeNull();
  });

  it('ichkarida / tashqarida va masofa', () => {
    expect(serviceAreaCheck(AREA, 40.12, 65.4)?.outside).toBe(false);
    const far = serviceAreaCheck(AREA, 41.31, 69.28);
    expect(far?.outside).toBe(true);
    expect(far?.distanceKm).toBeGreaterThan(330);
  });

  it('forma: bo‘sh radius — belgilanmagan', () => {
    expect(serializeServiceAreaForm({ radiusKm: '', outside: 'flag' }).radiusKm).toBeNull();
    expect(serializeServiceAreaForm({ radiusKm: '25', outside: 'reject' })).toEqual({
      radiusKm: 25,
      outside: 'reject',
    });
    expect(readServiceAreaForm({ radiusKm: 25, outside: 'reject' })).toEqual({
      radiusKm: '25',
      outside: 'reject',
    });
    expect(readServiceAreaForm(null)).toEqual({ radiusKm: '', outside: 'flag' });
  });

  it('masofa matni', () => {
    expect(areaKmText(48.3)).toBe('48');
    expect(areaKmText(3.44)).toBe('3,4');
  });

  it('backend bilan bir xil chegaralar va rejimlar', () => {
    const backend = read('../../../../backend/src/common/settings/service-area.ts');
    expect(backend).toContain(
      `{ min: ${SERVICE_AREA_RADIUS_KM.min}, max: ${SERVICE_AREA_RADIUS_KM.max} }`,
    );
    for (const m of SERVICE_AREA_OUTSIDE_MODES) expect(backend).toContain(`'${m}'`);
  });

  it('forma ogohlantiradi, lekin TO‘SMAYDI; so‘rov kartasi belgini ko‘rsatadi', () => {
    const picker = read('../../components/customers/CustomerLocationPicker.tsx');
    expect(picker).toContain('serviceAreaCheck(');
    expect(picker).toContain("t('customers.location.outsideArea'");
    expect(picker).not.toMatch(/outside[^\n]*disabled/);
    // Haydovchi mijoz eshigida — unga hudud ogohlantirishi chiqmaydi.
    expect(picker).toContain('fieldMode ? null : serviceAreaCheck(');
    // Murojaat kartasining «Nima xohlaydi» bo'limi (RequestWantFacts).
    expect(read('../../components/order-requests/RequestLeadFacts.tsx')).toContain(
      'outsideAreaKm',
    );
  });
});
