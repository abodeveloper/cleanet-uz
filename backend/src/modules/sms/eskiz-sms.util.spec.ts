import {
  ESKIZ_GATEWAY_TEST_TEXT,
  eskizTemplateState,
  matchEskizTemplate,
  parseEskizTemplates,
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

describe('Eskiz shablon holati', () => {
  it('holat so‘zini taniydi, tanimaganini taxmin qilmaydi', () => {
    expect(eskizTemplateState('moderation')).toBe('moderation');
    expect(eskizTemplateState('inproccess')).toBe('moderation');
    expect(eskizTemplateState('inactive')).toBe('rejected');
    expect(eskizTemplateState('reject')).toBe('rejected');
    expect(eskizTemplateState('service')).toBe('approved');
    expect(eskizTemplateState('active')).toBe('approved');
    expect(eskizTemplateState('xyz')).toBe('unknown');
    expect(eskizTemplateState('')).toBe('unknown');
  });

  it('Eskiz javobini o‘qiydi', () => {
    expect(
      parseEskizTemplates({
        success: true,
        result: [
          { id: 1, template: '', original_text: 'Salom', status: 'moderation' },
        ],
      }),
    ).toEqual([
      { id: 1, template: '', originalText: 'Salom', status: 'moderation' },
    ]);
    expect(parseEskizTemplates({})).toEqual([]);
  });

  it('matni bo‘yicha moslaydi, bo‘shliq farqi hisobga olinmaydi, tasdiqlangani ustun', () => {
    const list = [
      {
        id: 1,
        template: '',
        originalText: 'Kod: 0000.\n\n@a.uz #0000',
        status: 'reject',
      },
      {
        id: 2,
        template: '',
        originalText: 'Kod: 0000. @a.uz  #0000',
        status: 'service',
      },
      { id: 3, template: '', originalText: 'Boshqa', status: 'moderation' },
    ];
    expect(matchEskizTemplate('Kod: 0000.\n\n@a.uz #0000', list)?.id).toBe(2);
    expect(matchEskizTemplate('Yo‘q matn', list)).toBeNull();
  });
});
