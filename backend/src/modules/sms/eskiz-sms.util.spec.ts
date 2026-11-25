import {
  ESKIZ_GATEWAY_TEST_TEXT,
  passwordResetSmsText,
  toEskizMobilePhone,
  PASSWORD_RESET_SMS_TEMPLATE_SAMPLE,
} from './eskiz-sms.util';

describe('eskiz-sms.util', () => {
  describe('toEskizMobilePhone', () => {
    it('normalizes +998… to digits without plus', () => {
      expect(toEskizMobilePhone('+998901234567')).toBe('998901234567');
    });

    it('accepts already-digit international form', () => {
      expect(toEskizMobilePhone('998901234567')).toBe('998901234567');
    });

    it('prefixes 9-digit local numbers', () => {
      expect(toEskizMobilePhone('901234567')).toBe('998901234567');
    });

    it('rejects garbage', () => {
      expect(toEskizMobilePhone('123')).toBeNull();
      expect(toEskizMobilePhone('')).toBeNull();
    });
  });

  describe('ESKIZ_GATEWAY_TEST_TEXT', () => {
    it('matches Eskiz test-mode Uzbek phrase exactly', () => {
      expect(ESKIZ_GATEWAY_TEST_TEXT).toBe('Bu Eskiz dan test');
    });
  });

  describe('passwordResetSmsText', () => {
    it('matches Eskiz template shape (only code digits vary)', () => {
      const text = passwordResetSmsText('4821');
      expect(text).toBe(
        'Cleanet platformasidagi hisobingiz parolini tiklash uchun kod: 4821. Kodni hech kimga bermang.',
      );
      expect(text.length).toBeLessThanOrEqual(160);
      expect(/[а-яА-ЯёЁўқғҳ]/u.test(text)).toBe(false);
      expect(PASSWORD_RESET_SMS_TEMPLATE_SAMPLE.replace('0000', '4821')).toBe(
        text,
      );
    });
  });
});
