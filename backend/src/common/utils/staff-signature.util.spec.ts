import { staffSignature } from './staff-signature.util';

describe('javob imzosi', () => {
  const op = { fullName: 'Dilnoza Yusupova', role: 'operator' };
  it('operator — ismi va lavozimi, mijoz tilida', () => {
    expect(staffSignature(op, 'uz-latn')).toBe('Dilnoza Yusupova, operator:');
    expect(staffSignature(op, 'ru')).toBe('Dilnoza Yusupova, оператор:');
    expect(staffSignature(op, 'uz-cyrl')).toBe('Дилноза Юсупова, оператор:');
  });
  it('rahbar va menejer — faqat ismi; ismsiz — imzo yo‘q', () => {
    expect(
      staffSignature({ fullName: 'Abbos', role: 'company_admin' }, 'uz-latn'),
    ).toBe('Abbos:');
    expect(
      staffSignature({ fullName: ' ', role: 'operator' }, 'ru'),
    ).toBeNull();
    expect(staffSignature(null, 'ru')).toBeNull();
  });
});
