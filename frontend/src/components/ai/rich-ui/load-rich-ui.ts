import { loadChunk } from '@/lib/load-chunk';

const load = () => import('./RichUiView');

let ready = false;
let job: Promise<boolean> | null = null;

/** Kutubxona allaqachon yuklangan — blok darhol chiziladi. */
export const isRichUiReady = () => ready;

/**
 * OpenUI kutubxonasi (katta bo'lak) — javob TAYYORLANAYOTGANDA oldindan. Ataylab
 * `loadChunk` siz: u eski varaqda sahifani qayta yuklaydi, hali saqlanmagan
 * javob esa yo'qolardi. Xato eslab qolinmaydi — keyingi safar yana uriniladi.
 */
export function prefetchRichUi(): Promise<boolean> {
  job ??= load().then(
    () => (ready = true),
    () => {
      job = null;
      return false;
    },
  );
  return job;
}

/** Javob saqlangach — odatdagi yo'l: eski varaq yangilanadi, xato ko'rinadi. */
export const loadRichUi = () => loadChunk(load);
