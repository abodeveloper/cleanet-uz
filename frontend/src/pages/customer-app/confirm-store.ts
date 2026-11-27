/**
 * Tasdiq oynasi — Kabinetning O'Z pastdan chiqadigan oynasi (brauzerning
 * «app.cleanet.uz says» `confirm` i va Telegram'ning tizim oynasi o'rniga:
 * ular ilova uslubidan tashqari, sarlavhasi domen nomi). Chaqiruv —
 * `confirmAsk` (`shared.tsx`), ko'rsatish — `ConfirmHost` (bitta, ildizda).
 */
export type ConfirmOptions = {
  title: string;
  /** Ixtiyoriy bitta qator — faqat haqiqiy oqibat bo'lsa. */
  text?: string;
  /** Asosiy tugma nomi («Chiqish», «O'chirish»). */
  confirm: string;
  /** Qaytarib bo'lmaydigan amal — qizil tugma. */
  danger?: boolean;
};

type Pending = ConfirmOptions & { resolve: (ok: boolean) => void };

let pending: Pending | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

export function askConfirm(opts: ConfirmOptions): Promise<boolean> {
  pending?.resolve(false);
  return new Promise((resolve) => {
    pending = { ...opts, resolve };
    emit();
  });
}

export function settleConfirm(ok: boolean) {
  const p = pending;
  pending = null;
  emit();
  p?.resolve(ok);
}

export const confirmStore = {
  subscribe(l: () => void) {
    listeners.add(l);
    return () => {
      listeners.delete(l);
    };
  },
  get: () => pending,
};
