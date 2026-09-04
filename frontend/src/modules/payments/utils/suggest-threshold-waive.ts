/** Qoldiqni yumaloq qarzga (10 000 / 1 000) qoldirish uchun izohsiz kechish mumkin bo'lgan qism. */
const ROUND_UNITS = [10_000, 1_000] as const;

/**
 * Haydovchi qo'lda hisoblamasligi uchun: qoldiq ichidagi kichik qism.
 * Masalan 31 280 → 1 280 (qarz 30 000), 123 000 → 3 000 (qarz 120 000).
 * Faqat `autoLimit` (izohsiz kechish chegarasi) ichida bo'lsa qaytariladi.
 */
export function suggestThresholdWaive(
  leftover: number,
  autoLimit: number,
): number {
  if (leftover <= 0.01 || autoLimit <= 0.01) return 0;
  if (leftover <= autoLimit + 0.01) return 0;

  for (const unit of ROUND_UNITS) {
    const small = leftover % unit;
    if (small > 0.01 && small <= autoLimit + 0.01) {
      return Math.round(small * 100) / 100;
    }
  }
  return 0;
}
