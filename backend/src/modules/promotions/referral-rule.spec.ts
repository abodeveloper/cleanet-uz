import {
  firstName,
  newReferralCode,
  referralCodeFromStart,
} from './referral-rule';

describe('Do‘st tavsiyasi — havola', () => {
  it('kod adashtiradigan belgilarsiz, 6 belgi', () => {
    for (let i = 0; i < 200; i++) {
      expect(newReferralCode()).toMatch(/^[A-HJ-NP-Z2-9]{6}$/);
    }
  });
  it('`/start r_<kod>` o‘qiladi; reklama va boshqa havolalar emas', () => {
    expect(referralCodeFromStart('/start r_a7k3qx')).toBe('A7K3QX');
    expect(referralCodeFromStart('/start c_bahor')).toBeNull();
    expect(referralCodeFromStart('/start wl_abc')).toBeNull();
    expect(referralCodeFromStart('/start')).toBeNull();
    expect(referralCodeFromStart('/start r_<script>')).toBeNull();
  });
  it('do‘stga faqat ism aytiladi', () => {
    expect(firstName('Ali Valiyev')).toBe('Ali');
    expect(firstName('  ')).toBe('');
    expect(firstName(null)).toBe('');
  });
});
