/**
 * Server `isValidSmsName` bilan bir qoida: 2 belgidan, lotin harfi, raqam,
 * bo'shliq va oddiy belgilar. Bo'sh — yaroqli (korxona nomi ishlatiladi).
 */
export function smsNameOk(raw: string, max = 24): boolean {
  const name = raw.trim().replace(/[\u2018\u2019\u02bb\u02bc]/g, "'");
  if (!name) return true;
  return name.length >= 2 && name.length <= max && /^[A-Za-z0-9][A-Za-z0-9 '.&-]*$/.test(name);
}
