import { create } from 'zustand';
import type {
  SubscriptionAccessMode,
  SubscriptionState,
  SubscriptionSupportContacts,
} from '@/modules/subscription';

/** Server 402 bilan to'xtatgan so'rov haqidagi ma'lumot. */
export interface SubscriptionBlockInfo {
  message: string;
  state: SubscriptionState;
  mode: SubscriptionAccessMode;
  expiresAt: string | null;
  contacts: SubscriptionSupportContacts;
}

interface SubscriptionBlockState {
  /** Oxirgi 402 — modal shu bo'lsa ko'rinadi. */
  block: SubscriptionBlockInfo | null;
  setBlock: (info: SubscriptionBlockInfo) => void;
  clearBlock: () => void;
}

/**
 * Obuna tufayli rad etilgan yozuv so'rovini ko'rsatish uchun.
 *
 * Oddiy toast yetarli emas: foydalanuvchi «nega ishlamadi» degan savolga
 * javob va kimga qo'ng'iroq qilishini bilishi kerak.
 */
export const useSubscriptionBlockStore = create<SubscriptionBlockState>(
  (set) => ({
    block: null,
    setBlock: (info) => set({ block: info }),
    clearBlock: () => set({ block: null }),
  }),
);
