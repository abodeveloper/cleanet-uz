/** Ijtimoiy tarmoq va aloqa havolalarini qurish */
export function telHref(phone: string): string {
  return `tel:${phone.replace(/\s/g, '')}`;
}

export function telegramHref(handle: string): string {
  return `https://t.me/${handle.replace(/^@/, '')}`;
}

export function mailHref(email: string): string {
  return `mailto:${email}`;
}

export function instagramHref(value: string): string {
  if (/^https?:\/\//i.test(value)) return value;
  return `https://instagram.com/${value.replace(/^@/, '')}`;
}

export function websiteHref(value: string): string {
  if (/^https?:\/\//i.test(value)) return value;
  return `https://${value}`;
}
