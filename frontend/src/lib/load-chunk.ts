/**
 * `import()` bilan keladigan bo'lak (sahifa, til, pleyer) yuklanmasa nima qilish.
 *
 * Ikki xil sabab bor va javobi har xil:
 * - deploy bo'lgan, ochiq varaq ESKI: kerakli fayl serverda yo'q. Sahifa bir marta
 *   qayta yuklanadi va yangi versiyada davom etadi;
 * - internet uzilgan: qayta yuklash yordam bermaydi (brauzerning xato sahifasi
 *   chiqardi) — `ChunkLoadError` otiladi, ekran sababni va tugmani ko'rsatadi.
 *
 * Javob kodiga qarab bo'lmaydi: Caddy yo'q fayl o'rniga `index.html` ni 200 bilan
 * beradi. Shuning uchun serverdagi `index.html` boshqa dasturga havola
 * qilyaptimi — shu tekshiriladi.
 */
export class ChunkLoadError extends Error {
  constructor(cause: unknown) {
    super('Dastur bo‘lagi yuklanmadi', { cause });
    this.name = 'ChunkLoadError';
  }
}

const RELOADED_KEY = 'cleanet-chunk-reload';
const CHECK_TIMEOUT_MS = 8000;

/** Shu varaqda ishlayotgan versiya — kirish faylining xeshli manzili. */
const runningBuild = () =>
  document.querySelector('script[type="module"][src]')?.getAttribute('src') ?? null;

/** `index.html` matnidan kirish faylining manzili. */
export function entryScriptOf(html: string): string | null {
  const tag = html.match(/<script\b[^>]*\btype="module"[^>]*>/)?.[0];
  return tag?.match(/\bsrc="([^"]+)"/)?.[1] ?? null;
}

/**
 * Qayta yuklash mumkinmi. Har versiyadan faqat BIR marta: ro'yxat saqlanadi,
 * oxirgisi emas — ikki versiya navbatma-navbat kelsa ham aylanib qolmaydi.
 */
export function shouldReload(
  running: string | null,
  served: string | null,
  reloadedFrom: readonly string[],
): running is string {
  return !!running && !!served && served !== running && !reloadedFrom.includes(running);
}

async function reloadIfStale(): Promise<boolean> {
  try {
    const res = await fetch('/', {
      cache: 'no-store',
      signal: AbortSignal.timeout(CHECK_TIMEOUT_MS),
    });
    if (!res.ok) return false;
    const served = entryScriptOf(await res.text());
    const saved: unknown = JSON.parse(sessionStorage.getItem(RELOADED_KEY) ?? '[]');
    const reloadedFrom = Array.isArray(saved) ? (saved as string[]) : [];
    const running = runningBuild();
    if (!shouldReload(running, served, reloadedFrom)) return false;
    // Yozib bo'lmasa (xotira yopiq) qayta yuklanmaydi — aks holda to'xtatadigan narsa yo'q.
    sessionStorage.setItem(RELOADED_KEY, JSON.stringify([...reloadedFrom, running]));
    window.location.reload();
    return true;
  } catch {
    return false;
  }
}

export async function loadChunk<T>(load: () => Promise<T>): Promise<T> {
  try {
    return await load();
  } catch (error) {
    if (error instanceof ChunkLoadError) throw error;
    // Sahifa yangilanyapti — kutish ekrani turaveradi, xato ko'rinib o'tmaydi.
    if (await reloadIfStale()) return new Promise<T>(() => undefined);
    throw new ChunkLoadError(error);
  }
}
