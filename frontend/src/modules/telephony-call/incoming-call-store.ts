import { create } from 'zustand';
import type { IncomingCallEvent } from './incoming-call';

/** Oxirgi kiruvchi qo'ng'iroq hodisasi (SSE → karta). Saqlanmaydi. */
interface IncomingCallState {
  event: IncomingCallEvent | null;
  push: (event: IncomingCallEvent) => void;
  dismiss: (callId: string) => void;
}

export const useIncomingCallStore = create<IncomingCallState>()((set) => ({
  event: null,
  push: (event) => set({ event }),
  dismiss: (callId) =>
    set((s) => (s.event?.callId === callId ? { event: null } : s)),
}));
