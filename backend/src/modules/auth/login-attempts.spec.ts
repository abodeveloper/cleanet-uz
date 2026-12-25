import {
  LOGIN_MAX_FAILURES,
  LOGIN_WINDOW_MS,
  LoginAttempts,
} from './login-attempts';

const PHONE = '+998900000001';

describe('Kirish urinishlari chegarasi (telefon bo‘yicha)', () => {
  it('chegaradan keyin rad etadi, boshqa raqamga tegmaydi, oyna tugasa ochiladi', () => {
    const a = new LoginAttempts();
    for (let i = 0; i < LOGIN_MAX_FAILURES; i += 1) {
      expect(a.take(PHONE, 0)).toBe(true);
    }
    expect(a.take(PHONE, 1)).toBe(false);
    expect(a.take('+998900000002', 1)).toBe(true);
    expect(a.take(PHONE, LOGIN_WINDOW_MS)).toBe(true);
  });

  it('to‘g‘ri parol faqat o‘z urinishini qaytaradi — hisobni nollamaydi', () => {
    const a = new LoginAttempts();
    for (let i = 0; i < LOGIN_MAX_FAILURES; i += 1) a.take(PHONE, 0);
    a.giveBack(PHONE);
    expect(a.take(PHONE, 1)).toBe(true);
    expect(a.take(PHONE, 1)).toBe(false);
  });
});
