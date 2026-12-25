import { Matches, type ValidationOptions } from 'class-validator';

/**
 * Faqat `/uploads/evidence` qaytargan manzil: `/uploads/<fayl>.<rasm>`.
 *
 * Ilgari chek va nuqson rasmi oddiy matn edi: xodim o'rniga begona sayt
 * manzilini yozsa, rahbar «Chek» havolasini bosib soxta kirish sahifasiga
 * tushardi (`//sayt.uz` ham brauzer uchun begona sayt).
 */
export const UPLOAD_PATH_PATTERN =
  /^\/uploads\/(?:[\w-]+\/)*[\w-]+\.(?:png|jpe?g|webp|svg)$/i;

export function IsUploadPath(options?: ValidationOptions): PropertyDecorator {
  return Matches(UPLOAD_PATH_PATTERN, {
    message: 'Rasm topilmadi — qayta yuklang',
    ...options,
  });
}
