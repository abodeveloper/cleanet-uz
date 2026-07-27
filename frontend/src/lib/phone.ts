export const UZ_PHONE_PREFIX = '+998';
const UZ_PHONE_DIGITS_LENGTH = 9;

export function extractUzPhoneDigits(value: string): string {
  const digits = value.replace(/\D/g, '');

  if (digits.startsWith('998')) {
    return digits.slice(3, 3 + UZ_PHONE_DIGITS_LENGTH);
  }

  if (digits.startsWith('8') && digits.length <= 10) {
    return digits.slice(1, 1 + UZ_PHONE_DIGITS_LENGTH);
  }

  return digits.slice(0, UZ_PHONE_DIGITS_LENGTH);
}

export function normalizePhone(value: string): string {
  const local = extractUzPhoneDigits(value);
  if (!local.length) return '';
  return `${UZ_PHONE_PREFIX}${local}`;
}

export function formatPhoneDisplay(value: string): string {
  const digits = extractUzPhoneDigits(value);
  if (!digits.length) return '';

  let formatted = UZ_PHONE_PREFIX;

  if (digits.length > 0) {
    formatted += ` ${digits.slice(0, 2)}`;
  }
  if (digits.length > 2) {
    formatted += ` ${digits.slice(2, 5)}`;
  }
  if (digits.length > 5) {
    formatted += ` ${digits.slice(5, 7)}`;
  }
  if (digits.length > 7) {
    formatted += ` ${digits.slice(7, 9)}`;
  }

  return formatted;
}

export function formatPhoneOrDash(value: string | null | undefined): string {
  if (!value) return '—';
  return formatPhoneDisplay(value) || value;
}

export function toTelHref(phone: string | null | undefined): string | null {
  if (!phone) return null;
  const normalized = normalizePhone(phone);
  return normalized ? `tel:${normalized}` : null;
}
