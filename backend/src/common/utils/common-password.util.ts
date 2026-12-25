/**
 * Hammaga ma'lum parollar. Bitta raqamga 15 daqiqada 10 ta urinish bor
 * (`LoginAttempts`): tasodifiy parolga bu yetmaydi, `123456` ga esa yetadi.
 * `admin123` — demo (`SeedService`) paroli, kodi ochiq turadi.
 *
 * Rad etildi: katta harf va belgi talab qilish — xodim parolni telefonda
 * teradi, bunday talab uni qog'ozga yozishga majbur qiladi.
 */
const COMMON = new Set([
  'admin123',
  'admin1234',
  'administrator',
  'parol123',
  'parol1234',
  'password',
  'password1',
  'password123',
  'passw0rd',
  'qwerty',
  'qwerty1',
  'qwerty12',
  'qwerty123',
  'qwertyuiop',
  'asdfgh',
  'asdfghjkl',
  'zxcvbn',
  'zxcvbnm',
  'abc123',
  'abcd1234',
  '123qwe',
  'qwe123',
  '1q2w3e',
  '1q2w3e4r',
  'iloveyou',
  'cleanet',
  'cleanet1',
  'cleanet123',
  '112233',
  '11223344',
  '123321',
]);

/** `123456`, `987654`, `1234567890` — qo'shni raqamlar ketma-ketligi. */
function isDigitRun(value: string): boolean {
  if (!/^\d+$/.test(value)) return false;
  return (
    '01234567890123456789'.includes(value) ||
    '98765432109876543210'.includes(value)
  );
}

/** `111111`, `121212`, `123123` — qisqa bo'lakning takrori. */
function isRepeat(value: string): boolean {
  return /^(.{1,3})\1+$/.test(value);
}

export function isCommonPassword(password: string, phone?: string): boolean {
  const value = password.trim().toLowerCase();
  if (COMMON.has(value) || isDigitRun(value) || isRepeat(value)) return true;
  // O'z telefon raqami (to'liq yoki oxiri) — xodimni bilgan har kim topadi.
  const digits = value.replace(/^\+/, '');
  return Boolean(
    phone &&
    /^\d{6,}$/.test(digits) &&
    phone.replace(/\D/g, '').endsWith(digits),
  );
}
