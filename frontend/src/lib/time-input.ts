/** Qo'lda yoziladigan 24 soatlik vaqt («HH:mm») hisoblari. */

/**
 * Yozilayotgan matnni «HH:mm» ga keltiradi. Noto'g'ri raqam qabul qilinmaydi:
 * «9» — darhol «09» (9x soat yo'q), «25» — «2» bo'lib qoladi.
 */
export function typeTime(text: string, previous = ''): string {
  // «9:30» yoki «1:30» — ikki nuqta oldidagi bitta raqam soatning o'zi.
  const raw = text.replace(/^(\d):/, '0$1:').replace(/\D/g, '').slice(0, 4);
  const growing = text.length > previous.length;
  let digits = '';
  for (const digit of raw) {
    const n = Number(digit);
    if (digits.length === 0 && n > 2 && growing) digits = `0${digit}`;
    else if (digits.length === 0 && n > 2) digits = digit;
    else if (digits.length === 1 && Number(digits + digit) > 23) break;
    else if (digits.length === 2 && n > 5) {
      digits += `0${digit}`;
      break;
    } else digits += digit;
    if (digits.length >= 4) break;
  }
  return digits.length > 2 ? `${digits.slice(0, 2)}:${digits.slice(2)}` : digits;
}

export function isFullTime(text: string): boolean {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(text);
}

/** Maydondan chiqilganda: «9» → «09:00», «13:3» → «13:30». */
export function completeTime(text: string): string {
  const digits = text.replace(/\D/g, '');
  if (!digits) return '';
  const hours = digits.slice(0, 2).padStart(2, '0');
  return `${hours}:${digits.slice(2).padEnd(2, '0')}`;
}
