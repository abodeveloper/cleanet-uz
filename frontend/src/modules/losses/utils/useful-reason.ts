/**
 * Yo'qotish sababi — faqat HAQIQIY matn.
 *
 * «Bu haqida hech qanday ma'lumot yo'q» kabi joy tutuvchi sabab emas:
 * uni katta quti qilib ko'rsatish odamni chalg'itadi.
 */
export function usefulLossReason(reason?: string | null): string | null {
  const value = reason?.trim();
  if (!value) return null;
  const compact = value.toLocaleLowerCase('uz').replace(/\s+/g, ' ');
  if (
    compact.includes('hech qanday ma') ||
    compact === 'n/a' ||
    compact === '-' ||
    compact === '—' ||
    compact === 'yo‘q' ||
    compact === "yo'q"
  ) {
    return null;
  }
  return value;
}
