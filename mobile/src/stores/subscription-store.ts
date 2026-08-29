import { create } from 'zustand';

export interface SubscriptionBlock {
  message: string;
  state: string;
  mode: string;
  expiresAt: string | null;
  contacts: Record<string, string | null>;
}

interface SubscriptionBlockState {
  block: SubscriptionBlock | null;
  setBlock: (block: SubscriptionBlock) => void;
  clear: () => void;
}

/**
 * Obuna tugagani uchun rad etilgan yozuv so'rovi (HTTP 402). Oddiy xato
 * toast'i emas — nima bo'lgani va kimga murojaat qilish kerakligini
 * ko'rsatuvchi alohida oyna ochiladi.
 */
export const useSubscriptionBlockStore = create<SubscriptionBlockState>(
  (set) => ({
    block: null,
    setBlock: (block) => set({ block }),
    clear: () => set({ block: null }),
  }),
);
