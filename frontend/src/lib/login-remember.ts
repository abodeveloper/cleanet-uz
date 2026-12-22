const REMEMBER_KEY = 'cleanet-login-remember';
const PHONE_KEY = 'cleanet-login-phone';

export function getRememberedLogin(): { remember: boolean; phone: string } {
  try {
    // Hali tanlanmagan bo'lsa — yoqiq: xodim har safar o'sha raqam bilan kiradi.
    const remember = localStorage.getItem(REMEMBER_KEY) !== '0';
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
      localStorage.setItem(REMEMBER_KEY, '0');
      localStorage.removeItem(PHONE_KEY);
    }
  } catch {
    // ignore
  }
}
