import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { AssistantActionCard } from '@/modules/ai-assistant/actions';
import type { AssistantChart } from '@/modules/ai-assistant/api';
import type { AskErrorView } from '@/modules/ai-assistant/ask-error';
import type { AssistantStageKey } from '@/modules/ai-assistant/ask-stages';

export type AssistantChatMessage = {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  /** Xato xabari — keyingi so‘rov tarixiga qo‘shilmaydi. */
  isError?: boolean;
  links?: Array<{
    href: string;
    label: string;
    kind: 'order' | 'customer' | 'page';
  }>;
  /** AI taklif qilgan amallar (tasdiq kartasi) va ularning holati. */
  actions?: AssistantActionCard[];
  /** Javob ostidagi taklif savollar (bosilsa yuboriladi). */
  suggestions?: string[];
  /** Javob ostidagi grafiklar (tool ma'lumotidan). */
  charts?: AssistantChart[];
  /** Server jurnal yozuvi — 👍/👎 shunga yuboriladi. */
  logId?: string;
  /** Xodim bahosi. */
  feedback?: 1 | -1;
  /** Xato turi (`isError` bilan) — sarlavha, izoh va «Qayta urinish». */
  error?: AskErrorView;
  /** Xato bo'lgan savol — «Qayta urinish» shuni yana yuboradi. */
  retryText?: string;
  /** Foydalanuvchi javobni to'xtatdi — ko'rsatilgan qismi saqlangan. */
  stopped?: boolean;
  /** Javob qanday tayyorlangani: o'tilgan bosqichlar va vaqt (ms). */
  meta?: { stages: AssistantStageKey[]; ms: number };
};

export type AssistantThread = {
  id: string;
  ownerKey: string;
  updatedAt: number;
  messages: AssistantChatMessage[];
};

const THREAD_TTL_MS = 24 * 60 * 60 * 1000;
const MAX_MESSAGES = 40;
const MAX_THREADS = 10;

type AssistantUiState = {
  open: boolean;
  /**
   * Kompyuterda kengaytirilgan panel (o'ngda to'liq balandlik). Tahlil
   * javoblari uzun — tor oynada o'qilmasdi. Tanlov eslab qolinadi.
   */
  expanded: boolean;
  toggleExpanded: () => void;
  draftMessage: string | null;
  draftTick: number;
  ownerKey: string | null;
  threads: AssistantThread[];
  activeId: string | null;
  openChat: (draft?: string) => void;
  closeChat: () => void;
  consumeDraft: () => string | null;
  hydrateForUser: (userId: string, companyId: string | null | undefined) => void;
  appendMessage: (message: Omit<AssistantChatMessage, 'id'> & { id?: string }) => void;
  startNewThread: () => void;
  openThread: (id: string) => void;
  removeThread: (id: string) => void;
  /** Faol suhbatdan xabarlarni olib tashlash («Qayta urinish» — xato va savol). */
  removeMessages: (ids: string[]) => void;
  /** Xabar maydonlarini yangilash (baho). */
  patchMessage: (
    messageId: string,
    patch: Partial<Pick<AssistantChatMessage, 'feedback'>>,
  ) => void;
  /** Tasdiq kartasi holatini yangilash (bajarildi / bekor / xato). */
  updateAction: (
    messageId: string,
    token: string,
    patch: Pick<AssistantActionCard, 'state' | 'note'>,
  ) => void;
  clearAll: () => void;
};

function ownerKeyOf(userId: string, companyId: string | null | undefined) {
  return `${userId}:${companyId || ''}`;
}

function newId() {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function pruneThreads(
  threads: AssistantThread[] | undefined,
  ownerKey: string | null,
): AssistantThread[] {
  const now = Date.now();
  return (Array.isArray(threads) ? threads : [])
    .filter(
      (t) =>
        t &&
        Array.isArray(t.messages) &&
        (!ownerKey || t.ownerKey === ownerKey) &&
        now - t.updatedAt <= THREAD_TTL_MS,
    )
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .slice(0, MAX_THREADS);
}

function makeThread(ownerKey: string): AssistantThread {
  return {
    id: newId(),
    ownerKey,
    updatedAt: Date.now(),
    messages: [],
  };
}

export function threadTitle(thread: AssistantThread): string {
  const first = thread.messages.find((m) => m.role === 'user');
  const text = first?.text.trim() ?? '';
  if (!text) return '';
  return text.length > 72 ? `${text.slice(0, 70)}…` : text;
}

/** Floating AI widget: ochiq/yopiq + shu qurilmadagi suhbatlar (24 soat). */
export const useAssistantUiStore = create<AssistantUiState>()(
  persist(
    (set, get) => ({
      open: false,
      expanded: false,
      toggleExpanded: () => set((s) => ({ expanded: !s.expanded })),
      draftMessage: null,
      draftTick: 0,
      ownerKey: null,
      threads: [],
      activeId: null,
      openChat: (draft) =>
        set((s) => ({
          open: true,
          draftMessage: draft?.trim() || null,
          draftTick: s.draftTick + 1,
        })),
      closeChat: () => set({ open: false }),
      consumeDraft: () => {
        const d = get().draftMessage;
        set({ draftMessage: null });
        return d;
      },
      hydrateForUser: (userId, companyId) => {
        const key = ownerKeyOf(userId, companyId);
        const s = get();
        let threads = pruneThreads(
          (s.threads ?? []).filter((t) => t.ownerKey === key),
          key,
        );
        let activeId = s.activeId;
        const active = threads.find((t) => t.id === activeId);
        if (!active) {
          const fresh = makeThread(key);
          threads = pruneThreads(
            [fresh, ...threads.filter((t) => t.messages.length > 0)],
            key,
          );
          activeId = fresh.id;
        }
        if (
          s.ownerKey === key &&
          s.activeId === activeId &&
          s.threads === threads
        ) {
          return;
        }
        set({ ownerKey: key, threads, activeId });
      },
      appendMessage: (message) =>
        set((s) => {
          const ownerKey = s.ownerKey || '';
          let threads = [...(s.threads ?? [])];
          let activeId = s.activeId;
          let active = threads.find((t) => t.id === activeId);
          if (!active) {
            active = makeThread(ownerKey);
            activeId = active.id;
            threads = [active, ...threads];
          }
          const nextActive: AssistantThread = {
            ...active,
            updatedAt: Date.now(),
            messages: [
              ...active.messages,
              { ...message, id: message.id || newId() },
            ].slice(-MAX_MESSAGES),
          };
          return {
            activeId,
            threads: pruneThreads(
              [nextActive, ...threads.filter((t) => t.id !== nextActive.id)],
              ownerKey,
            ),
          };
        }),
      startNewThread: () =>
        set((s) => {
          const ownerKey = s.ownerKey || '';
          const active = (s.threads ?? []).find((t) => t.id === s.activeId);
          if (active && active.messages.length === 0) {
            return {};
          }
          const fresh = makeThread(ownerKey);
          const kept = (s.threads ?? []).filter((t) => t.messages.length > 0);
          return {
            activeId: fresh.id,
            threads: pruneThreads([fresh, ...kept], ownerKey),
          };
        }),
      openThread: (id) =>
        set((s) =>
          (s.threads ?? []).some((t) => t.id === id) ? { activeId: id } : {},
        ),
      patchMessage: (messageId, patch) =>
        set((s) => ({
          threads: (s.threads ?? []).map((thread) =>
            thread.messages.some((m) => m.id === messageId)
              ? {
                  ...thread,
                  messages: thread.messages.map((m) =>
                    m.id === messageId ? { ...m, ...patch } : m,
                  ),
                }
              : thread,
          ),
        })),
      updateAction: (messageId, token, patch) =>
        set((s) => ({
          threads: (s.threads ?? []).map((thread) =>
            thread.messages.some((m) => m.id === messageId)
              ? {
                  ...thread,
                  messages: thread.messages.map((m) =>
                    m.id === messageId
                      ? {
                          ...m,
                          actions: m.actions?.map((a) =>
                            a.token === token ? { ...a, ...patch } : a,
                          ),
                        }
                      : m,
                  ),
                }
              : thread,
          ),
        })),
      removeMessages: (ids) =>
        set((s) => ({
          threads: (s.threads ?? []).map((thread) =>
            thread.id === s.activeId
              ? {
                  ...thread,
                  messages: thread.messages.filter((m) => !ids.includes(m.id)),
                }
              : thread,
          ),
        })),
      removeThread: (id) =>
        set((s) => {
          const ownerKey = s.ownerKey || '';
          const threads = (s.threads ?? []).filter((t) => t.id !== id);
          if (s.activeId !== id) {
            return { threads: pruneThreads(threads, ownerKey) };
          }
          const withMsgs = threads.filter((t) => t.messages.length > 0);
          if (withMsgs[0]) {
            return {
              activeId: withMsgs[0].id,
              threads: pruneThreads(threads, ownerKey),
            };
          }
          const fresh = makeThread(ownerKey);
          return { activeId: fresh.id, threads: [fresh] };
        }),
      clearAll: () =>
        set({
          open: false,
          draftMessage: null,
          ownerKey: null,
          threads: [],
          activeId: null,
        }),
    }),
    {
      name: 'cleanet-assistant-thread',
      version: 1,
      partialize: (s) => ({
        expanded: s.expanded,
        ownerKey: s.ownerKey,
        threads: s.threads,
        activeId: s.activeId,
      }),
      migrate: (persisted, version) => {
        const p = persisted as Record<string, unknown>;
        if (version >= 1) return p as never;
        const messages = (p.messages as AssistantChatMessage[] | undefined) ?? [];
        const ownerKey = (p.ownerKey as string | null) ?? null;
        const updatedAt = (p.updatedAt as number | undefined) ?? Date.now();
        if (!messages.length) {
          return { expanded: false, ownerKey, threads: [], activeId: null };
        }
        const id = newId();
        return {
          expanded: false,
          ownerKey,
          threads: [
            {
              id,
              ownerKey: ownerKey || '',
              updatedAt,
              messages,
            },
          ],
          activeId: id,
        };
      },
    },
  ),
);
