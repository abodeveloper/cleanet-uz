/**
 * ODAM yozgan izohni «…» ichiga oladi (web — `NoteText`, mobil — matn).
 * Tizim matnidan ajralsin: kassir yozgan «Smenaga yarim soat kech qoldi»
 * bilan tizimning «1 ta buyurtma yopildi» bir xil ko'rinardi.
 * Bo'sh izoh — bo'sh satr (ro'yxatdan `filter(Boolean)` bilan tushadi).
 */
export function quoteNote(text: string | null | undefined): string {
  const v = text?.trim();
  return v ? `«${v}»` : '';
}
