/** Eskiz `mobile_phone` — `+` va boshqa belgilarisiz, masalan `998901234567`. */
export function toEskizMobilePhone(phone: string): string | null {
  const digits = phone.replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('998')) return digits;
  if (digits.length === 9) return `998${digits}`;
  return null;
}

/**
 * Test hisobda ruxsat etilgan yagona o‘zbekcha ibora (Eskiz gateway sinovi).
 * OTP matni bu yerda ishlamaydi — faqat ulanishni tekshirish uchun.
 */
export const ESKIZ_GATEWAY_TEST_TEXT = 'Bu Eskiz dan test';

/**
 * Eskiz moderatsiya: resurs + maqsad + kod.
 * «Mening matnlarim» ga AYNAN shu namuna; faqat 4 xona o‘zgaradi.
 */
export const PASSWORD_RESET_SMS_TEMPLATE_SAMPLE = passwordResetSmsText('0000');

/** Parol tiklash SMS (lotin, 1 SMS). Shablon bilan belgi-belgi mos. */
export function passwordResetSmsText(code: string): string {
  return `Cleanet platformasidagi hisobingiz parolini tiklash uchun kod: ${code}. Kodni hech kimga bermang.`;
}

export const ESKIZ_API_BASE = 'https://notify.eskiz.uz';
