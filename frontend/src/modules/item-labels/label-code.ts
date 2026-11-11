/**
 * Yorliq kodining shakli — backend `item-label-rules.ts` bilan BIR XIL (guard
 * solishtiradi). Kamera begona QR'ni (havola, Wi-Fi, mahsulot kodi) serverga
 * yubormay darhol aytadi: «Bu QR kod Cleanet yorlig'i emas».
 */
export const LABEL_CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const LABEL_CODE_LENGTH = 6;

export function isLabelCode(raw: string): boolean {
  const code = raw.toUpperCase().replace(/[\s-]/g, '');
  return (
    code.length === LABEL_CODE_LENGTH && [...code].every((c) => LABEL_CODE_ALPHABET.includes(c))
  );
}
