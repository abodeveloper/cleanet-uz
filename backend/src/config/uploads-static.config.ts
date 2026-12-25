import type { ServerResponse } from 'http';

/**
 * `/uploads` xodim ilovasi bilan BITTA domenda ochiladi, kirish tokeni ham
 * shu domenning `localStorage` ida. SVG ichida skript bo'lishi mumkin — fayl
 * havoladan ochilsa u tokenni o'qiy olardi. `sandbox` faylni begona domen
 * qiladi va skriptni to'xtatadi; oldin yuklangan fayllarga ham ta'sir qiladi.
 *
 * SVG logoni PNG ga aylantirish rad etildi: serverda korxona shrifti yo'q,
 * yozuvli logo buzilardi. `<img>` da ko'rinish o'zgarmaydi.
 */
export const UPLOADS_CSP =
  "default-src 'none'; style-src 'unsafe-inline'; img-src data:; sandbox";

export function setUploadHeaders(res: ServerResponse): void {
  res.setHeader('Content-Security-Policy', UPLOADS_CSP);
  res.setHeader('X-Content-Type-Options', 'nosniff');
}
