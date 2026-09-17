import {
  buildClickMerchantAuthHeader,
  isClickMerchantFailed,
  isClickMerchantPaid,
} from './click-merchant.client';

describe('click-merchant.client', () => {
  it('Auth digest sha1(timestamp + secret)', () => {
    const { auth, timestamp } = buildClickMerchantAuthHeader({
      merchantUserId: '123',
      secretKey: 'secret',
      timestamp: 1_700_000_000,
    });
    expect(timestamp).toBe(1_700_000_000);
    expect(auth.startsWith('123:')).toBe(true);
    expect(auth.split(':')[1]).toHaveLength(40);
  });

  it('paid / failed status helpers', () => {
    expect(isClickMerchantPaid(2)).toBe(true);
    expect(isClickMerchantPaid(1)).toBe(false);
    expect(isClickMerchantFailed(-1)).toBe(true);
    expect(isClickMerchantFailed(2)).toBe(false);
  });
});
