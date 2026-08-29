import { phoneMatchKey } from './phone-match.util';

describe('phoneMatchKey', () => {
  it('turli formatdagi bir xil raqam bir xil kalit beradi', () => {
    const expected = '901234567';
    expect(phoneMatchKey('998901234567')).toBe(expected);
    expect(phoneMatchKey('+998901234567')).toBe(expected);
    expect(phoneMatchKey('+998 90 123-45-67')).toBe(expected);
    expect(phoneMatchKey('901234567')).toBe(expected);
  });

  it("qisqa yoki bo'sh raqamda null", () => {
    expect(phoneMatchKey('12345')).toBeNull();
    expect(phoneMatchKey('')).toBeNull();
    expect(phoneMatchKey(null)).toBeNull();
    expect(phoneMatchKey(undefined)).toBeNull();
  });

  it('ichki raqamni mijoz raqami deb hisoblamaydi', () => {
    expect(phoneMatchKey('101')).toBeNull();
  });
});
