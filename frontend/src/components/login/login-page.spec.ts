import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getRememberedLogin, saveRememberedLogin } from '@/lib/login-remember';
import { createLoginSchema, createNewPasswordSchema } from './login-schemas';

const t = (key: string) => key;
const src = join(__dirname, '..', '..');

describe('kirish formasi', () => {
  it('xato matni tarjimadan olinadi (tayyor o‘zbekcha satr emas)', () => {
    const result = createLoginSchema(t).safeParse({ phone: '+998', password: '' });
    expect(result.error?.issues.map((i) => i.message)).toEqual([
      'login.form.phoneInvalid',
      'login.form.passwordRequired',
    ]);
  });

  it('yangi parol: qisqasi va mos kelmagani rad etiladi', () => {
    const schema = createNewPasswordSchema(t);
    const messages = (newPassword: string, confirmPassword: string) =>
      schema.safeParse({ newPassword, confirmPassword }).error?.issues.map((i) => i.message);
    expect(messages('12345', '12345')).toEqual(['login.reset.passwordShort']);
    expect(messages('123456', '123457')).toEqual(['login.reset.mismatch']);
    expect(messages('123456', '123456')).toBeUndefined();
  });

  it('xato formaning ichida: kirish oqimida toast yo‘q (telefonda til tugmasini yopardi)', () => {
    const files = [
      join(src, 'pages', 'LoginPage.tsx'),
      ...readdirSync(__dirname)
        .filter((f) => f.endsWith('.tsx'))
        .map((f) => join(__dirname, f)),
    ];
    for (const file of files) expect(readFileSync(file, 'utf8'), file).not.toMatch(/appToast|sonner/);
  });
});

describe('«Raqamimni eslab qol»', () => {
  beforeEach(() => {
    const store = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
      removeItem: (k: string) => void store.delete(k),
    });
  });
  afterEach(() => vi.unstubAllGlobals());

  it('tanlanmagan bo‘lsa yoqiq, o‘chirilgani eslab qolinadi', () => {
    expect(getRememberedLogin()).toEqual({ remember: true, phone: '' });
    saveRememberedLogin(true, '+998901112233');
    expect(getRememberedLogin()).toEqual({ remember: true, phone: '+998901112233' });
    saveRememberedLogin(false, '+998901112233');
    expect(getRememberedLogin()).toEqual({ remember: false, phone: '' });
  });
});
