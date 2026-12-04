import { useSyncExternalStore } from 'react';

/**
 * `UnsavedChangesBar` ning ekrandagi o'rni — AI yordamchi tugmasi panelni
 * yopmasligi uchun (komponent faylidan alohida: fast refresh qoidasi).
 */
const listeners = new Set<() => void>();
/** Har panelning tepasi ekran pastidan necha px yuqorida (0 — ekranda yo'q). */
const barTops = new Map<symbol, number>();
let highestTop = 0;

export function publishUnsavedBarTop(id: symbol, top: number | null) {
  if (top === null) barTops.delete(id);
  else barTops.set(id, top);
  const next = Math.max(0, ...barTops.values());
  if (next === highestTop) return;
  highestTop = next;
  listeners.forEach((l) => l());
}

/**
 * Saqlanmagan o'zgarish panelining tepasi ekran pastidan necha px yuqorida
 * (panel yo'q bo'lsa 0). AI tugmasi shunga qarab ko'tariladi: panel
 * `sticky` — qisqa sahifada forma oxirida, uzunida ekran pastida turadi,
 * shuning uchun doimiy masofa yetmaydi.
 */
export function useUnsavedBarTop(): number {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => highestTop,
  );
}
