import { loadChunk } from '@/lib/load-chunk';

let chunk: Promise<typeof import('./RichUiView')> | null = null;

/**
 * OpenUI kutubxonasi — katta bo'lak, faqat vizual kutilayotgan javobda. Ma'lumot
 * olinayotganda oldindan chaqiriladi: blok kelganda chizishga tayyor bo'lsin.
 */
export function loadRichUi() {
  chunk ??= loadChunk(() => import('./RichUiView'));
  // Xatoni blok atrofidagi chegara ko'rsatadi (`RichUiSlot`).
  chunk.catch(() => undefined);
  return chunk;
}
