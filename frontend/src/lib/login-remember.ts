// Kalitlar ataylab 'smartwash-' bo'lib qoladi — brend nomi o'zgardi, lekin
// kalitni almashtirish eslab qolingan telefonni yo'qotadi (CLAUDE.md).
const REMEMBER_KEY = 'smartwash-login-remember';
const PHONE_KEY = 'smartwash-login-phone';

export function getRememberedLogin(): { remember: boolean; phone: string } {
  try {
    const remember = localStorage.getItem(REMEMBER_KEY) === '1';
    const phone = localStorage.getItem(PHONE_KEY) ?? '';
    return { remember, phone: remember ? phone : '' };
  } catch {
    return { remember: false, phone: '' };
  }
}

export function saveRememberedLogin(remember: boolean, phone: string) {
  try {
    if (remember && phone) {
      localStorage.setItem(REMEMBER_KEY, '1');
      localStorage.setItem(PHONE_KEY, phone);
    } else {
      localStorage.removeItem(REMEMBER_KEY);
      localStorage.removeItem(PHONE_KEY);
    }
  } catch {
    // ignore
  }
}
