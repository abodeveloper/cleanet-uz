import { create } from 'zustand';

export interface PickedLocation {
  lat: number;
  lng: number;
}

interface LocationPickerState {
  /** Xarita ekrani ochilishidagi boshlang'ich holat. */
  address: string;
  initial: PickedLocation | null;
  /** Tanlov qaytariladigan joy — ekran `router.back()` dan oldin chaqiradi. */
  onPick: ((coords: PickedLocation) => void) | null;
  request: (input: {
    address: string;
    initial: PickedLocation | null;
    onPick: (coords: PickedLocation) => void;
  }) => void;
  clear: () => void;
}

/**
 * Xarita ekrani alohida marshrut (`/customers/pick-location`), shuning uchun
 * natija store orqali qaytadi: marshrut parametrlari faqat matn tashiy oladi
 * va qaytish yo'lini bilmaydi.
 */
export const useLocationPickerStore = create<LocationPickerState>((set) => ({
  address: '',
  initial: null,
  onPick: null,
  request: ({ address, initial, onPick }) => set({ address, initial, onPick }),
  clear: () => set({ address: '', initial: null, onPick: null }),
}));
