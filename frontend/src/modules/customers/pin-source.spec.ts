import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  FORM_PIN_SOURCES,
  PIN_SOURCES,
  formPinSource,
  isApproxPin,
  pinNoteKey,
} from './pin-source';

const read = (rel: string) => readFileSync(resolve(__dirname, rel), 'utf8');

describe('nuqta manbasi', () => {
  it('ofisdan qo‘yilgani (qidiruv ham, xarita ham) — taxminiy', () => {
    expect(isApproxPin('search')).toBe(true);
    // Operator nuqtani xaritada sursa ham uyni ko‘rmagan — taxmin.
    expect(isApproxPin('map')).toBe(true);
    for (const s of ['customer', 'visit', 'field', 'office', null, undefined]) {
      expect(isApproxPin(s)).toBe(false);
    }
  });

  it('karta izohi: taxminiy — ogohlantirish; mijoz yoki haydovchi qo‘ygani — sokin', () => {
    expect(pinNoteKey('search', true)?.tone).toBe('warn');
    expect(pinNoteKey('map', true)?.tone).toBe('warn');
    expect(pinNoteKey('customer', true)?.tone).toBe('muted');
    expect(pinNoteKey('field', true)?.key).toBe('customers.location.pinFromDriver');
    expect(pinNoteKey('office', true)?.key).toBe('customers.location.pinFromOffice');
    expect(pinNoteKey(null, true)).toBeNull();
    expect(pinNoteKey('search', false)).toBeNull();
  });

  it('formaga taxminiy manba qaytadi — aniq manba qayta yuborilmaydi', () => {
    expect(formPinSource('search')).toBe('search');
    expect(formPinSource('map')).toBe('map');
    // Operatorning o‘z «aniq» belgisi formaga qaytadi (qayta ochilganda ko‘rinsin).
    expect(formPinSource('office')).toBe('office');
    expect(formPinSource('customer')).toBeUndefined();
    expect(formPinSource('field')).toBeUndefined();
  });

  it('backend ro‘yxati bilan bir xil', () => {
    const backend = read('../../../../backend/src/common/utils/pin-source.util.ts');
    for (const s of PIN_SOURCES) expect(backend).toContain(`'${s}'`);
    for (const s of FORM_PIN_SOURCES) expect(backend).toContain(`'${s}'`);
  });

  it('surish — doim taxmin; «aniq» faqat operatorning ATAYLAB belgisi; haydovchi ham belgilaydi', () => {
    const search = read('../../components/customers/AddressAutocompleteField.tsx');
    expect(search).toContain("setSource('search')");
    const picker = read('../../components/customers/CustomerLocationPicker.tsx');
    expect(picker).toContain("if (syncAddress) setSource('map')");
    expect(picker).toContain('!fieldMode && isApproxPin(source)');
    expect(picker).toContain("onClick={() => setSource('office')}");
    expect(picker).toContain("onClick={() => setSource('map')}");
    const parts = read('../../pages/tasks/taskCardParts.tsx');
    // Haydovchi oynasi — «Buyurtma ochish» bilan bir xil xarita, «Shu yerda
    // turibman» (telefon + tracker) bilan; unda «taxminiy» izoh chiqmaydi.
    expect(parts).toContain('<DriverPinField');
    expect(parts).toContain('t("tasks.driver.markHere")');
    const driverPin = read('../../components/orders/address/DriverPinField.tsx');
    expect(driverPin).toContain('here={{');
    expect(driverPin).not.toContain('addr.approx');
    expect(read('../../components/orders/address/MapPickDialog.tsx')).toContain('pickHerePosition');
    expect(read('../../pages/tasks/DriverTaskCard.tsx')).toContain(
      'task.customer?.locationApprox === true',
    );
  });

  it('matn tahrirlansa faqat TAXMINIY nuqta tozalanadi — aniq nuqta qoladi', () => {
    const search = read('../../components/customers/AddressAutocompleteField.tsx');
    expect(search).toContain("if (hasPin && source === 'search') {");
    expect(search).not.toMatch(/if \(hasPin\) \{\s*form\.setValue\(\s*latName/);
    expect(search).toContain("t('customers.location.pinKept')");
  });

  it('operator jarayonda botdan joy so‘ramaydi — bu oqim olib tashlangan', () => {
    expect(read('../../pages/CreateOrderPage.tsx')).not.toContain('RequestLocationButton');
    expect(read('../../pages/OrderDetailPage.tsx')).not.toContain('RequestLocationButton');
  });

  it('tashrifdan o‘rganish: nuqta avtomatik emas, operator tasdig‘i bilan «visit» bo‘lib ko‘chadi', () => {
    const line = read('../../components/vehicles/OrderVisitLine.tsx');
    expect(line).toContain('function RelocatePinHint');
    expect(line).toMatch(/RelocatePinHint[\s\S]*<ConfirmDialog[\s\S]*locationSource: "visit"/);
  });

  it('nuqta yuboriladigan yuklamalar manbani ham olib ketadi', () => {
    expect(read('./api/customers.api.ts')).toContain('locationSource');
    expect(read('../follow-ups/api/follow-ups.api.ts')).toContain('locationSource');
    expect(read('../orders/api/orders.api.ts')).toContain('locationSource');
  });

  it('to‘rt tilda matn bor', () => {
    for (const loc of ['uz-latn', 'uz-cyrl', 'ru', 'en']) {
      const text = read(`../../i18n/locales/${loc}.ts`);
      for (const key of ['pinApprox:', 'pinFromCustomer:', 'pinFromDriver:', 'approxHint:', 'markExact:', 'markHere:', 'markExactOffice:', 'pinFromOffice:']) {
        expect(text).toContain(key);
      }
      expect(text).not.toContain('approxConfirm:');
    }
  });
});
