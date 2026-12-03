import { customerQrCode, QR_STEP_MS, readCustomerQr } from './customer-qr';

const SECRET = 'sir';
const CO = '77777777-2222-4777-8777-777777777777';
const OTHER_CO = '88888888-2222-4777-8777-777777777777';
const CUST = 'aa841c1c-1111-4111-8111-111111111111';
const T0 = 1_800_000_000_000;

describe('Kabinet bonus QR', () => {
  it('o‘z korxonasida o‘qiladi', () => {
    const { code, expiresAt } = customerQrCode(SECRET, CO, CUST, T0);
    expect(code.startsWith('CLN-C1:')).toBe(true);
    expect(expiresAt.getTime()).toBeGreaterThan(T0);
    expect(readCustomerQr(SECRET, CO, code, T0)).toEqual({
      ok: true,
      customerId: CUST,
    });
  });

  it('keyingi oynada ham o‘tadi (skanerga ulgurish), undan keyin eskiradi', () => {
    const { code } = customerQrCode(SECRET, CO, CUST, T0);
    expect(readCustomerQr(SECRET, CO, code, T0 + QR_STEP_MS).ok).toBe(true);
    expect(readCustomerQr(SECRET, CO, code, T0 + 3 * QR_STEP_MS)).toEqual({
      ok: false,
      reason: 'expired',
    });
  });

  it('boshqa korxona, boshqa sir, o‘zgartirilgan mijoz id — begona', () => {
    const { code } = customerQrCode(SECRET, CO, CUST, T0);
    expect(readCustomerQr(SECRET, OTHER_CO, code, T0).ok).toBe(false);
    expect(readCustomerQr('boshqa', CO, code, T0).ok).toBe(false);
    const forged = code.replace(CUST, '99999999-1111-4111-8111-111111111111');
    expect(readCustomerQr(SECRET, CO, forged, T0)).toEqual({
      ok: false,
      reason: 'foreign',
    });
  });

  it('yorliq kodi yoki tasodifiy QR — begona, xato tashlamaydi', () => {
    for (const raw of ['k7m4qx', 'https://t.me/x', '', 'CLN-C1:a:b:c']) {
      expect(readCustomerQr(SECRET, CO, raw, T0)).toEqual({
        ok: false,
        reason: 'foreign',
      });
    }
  });
});
