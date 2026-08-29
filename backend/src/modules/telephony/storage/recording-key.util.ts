/**
 * Saqlagichdagi kalit: `<company_id>/<call_id>.mp3`.
 *
 * Korxona bo'yicha papkalash ikki narsa uchun: korxona o'chirilganda butun
 * papkani bir yo'la olib tashlash oson, va S3'ga o'tilganda prefiks bo'yicha
 * hayot-sikl qoidalari (lifecycle) qo'yish mumkin bo'ladi.
 */
export function buildRecordingKey(companyId: string, callId: string): string {
  return `${companyId}/${callId}.mp3`;
}
