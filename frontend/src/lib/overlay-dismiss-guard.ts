/**
 * Modal ichida ochiladigan qatlamlar (Select, Popover, Dropdown) uchun umumiy
 * himoya registri.
 *
 * **Muammo.** Bu qatlamlar Portal orqali `body` ga chiqadi. Foydalanuvchi
 * ularni yopish uchun bosganda yoki Escape bosganda, o'sha hodisa Dialog uchun
 * ham «tashqi ta'sir» bo'lib ko'rinadi — natijada select yopilishi bilan
 * birga modal ham yopilib ketadi va foydalanuvchi to'ldirgan forma yo'qoladi.
 *
 * **Yechim.** Qatlam ochilganda ro'yxatga qo'shiladi, yopilganda vaqt belgisi
 * qoldiradi. Dialog dismiss qilishdan oldin shu registrdan so'raydi.
 *
 * Ikkita nozik joy ataylab shunday:
 * - Sanoq emas, `Set`: Radix `onOpenChange(true)` ni takror chaqirsa sanoq
 *   nolga qaytmay qolardi va modal butunlay yopilmaydigan bo'lardi.
 * - `requestAnimationFrame` emas, vaqt oynasi: qatlamning yopilishi va
 *   Dialog'ning dismiss ishlovchisi doim bitta kadrda bo'lmaydi. rAF ba'zan
 *   erta ishlab, himoyada teshik qoldirardi. Vaqt oynasi kadrga bog'liq emas
 *   va o'zi tugaydi — qotib qolmaydi.
 */

const openLayers = new Set<symbol>();
let lastCloseAt = 0;

/** Qatlam yopilgandan keyin himoya shuncha ms davom etadi. */
const DISMISS_GRACE_MS = 350;

export function setOverlayLayerOpen(id: symbol, open: boolean): void {
  if (open) {
    openLayers.add(id);
    document.body.dataset.overlayLayerOpen = 'true';
    return;
  }

  if (openLayers.delete(id)) {
    lastCloseAt = Date.now();
  }
  if (openLayers.size === 0) {
    delete document.body.dataset.overlayLayerOpen;
  }
}

/** Eng ustki (oxirgi ochilgan) qatlammi — Escape faqat shuni yopadi. */
export function isTopOverlayLayer(id: symbol): boolean {
  return [...openLayers].pop() === id;
}

/** Modal dismiss qilinmasligi kerakmi. */
export function isOverlayLayerOpen(): boolean {
  return (
    openLayers.size > 0 || Date.now() - lastCloseAt < DISMISS_GRACE_MS
  );
}

/**
 * Radix Root komponentlari uchun `onOpenChange` o'ramasi.
 * Qaytgan `id` ni unmount'da yopish uchun ishlatish shart.
 */
export function createOverlayLayerId(): symbol {
  return Symbol('overlay-layer');
}
