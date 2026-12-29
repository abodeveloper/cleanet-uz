/**
 * Yozuvda «Tsex», ovozda «sex» (egasi, 2026-12-29). Ovoz modeliga ketadigan
 * matn «sex» bo'ladi, undan qaytgan yozuv esa ekranda va savolda yana «tsex».
 * Server nusxasi (`/speak`): `backend/src/modules/ai-assistant/spoken-uzbek.ts`.
 */
export const sayTsex = (text: string): string =>
  text.replace(/(?<!\p{L})ts(?=ex)/giu, (m) => (m[0] === 'T' ? 'S' : 's'));

export const writeTsex = (text: string): string =>
  text.replace(/(?<!\p{L})s(?=ex)/giu, (m) => (m === 'S' ? 'Ts' : 'ts'));
