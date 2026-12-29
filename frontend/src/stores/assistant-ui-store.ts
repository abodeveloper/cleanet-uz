import { withReplacedCards } from '@/modules/ai-assistant/actions';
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
  /** Vizual blok (OpenUI Lang) va matndagi joyi. */
  ui?: string;
  uiAt?: number;
  /** Server jurnal yozuvi — 👍/👎 shunga yuboriladi. */
  logId?: string;
  /** Xodim bahosi. */
  feedback?: 1 | -1;
  /** Xato turi (`isError` bilan) — sarlavha, izoh va «Qayta urinish». */
  error?: AskErrorView;
  /** Xato bo'lgan savol — «Qayta urinish» shuni yana yuboradi. */
  retryText?: string;
  /** «Tasdiqladingiz, bajarildi» — karta natijasi; tarixga karta holati bilan ketadi. */
  result?: boolean;
  /** Matn faqat «kartani tekshiring» — karta hal bo'lgach eskiradi. */
  cardPrompt?: boolean;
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
  /** Xodim qo'ygan nom (serverda). */
  title?: string | null;
  /** Serverdagi birinchi savol — xabarlari hali yuklanmagan suhbat nomi. */
  firstQuestion?: string;
  /** Serverdagi xabarlar soni (yuklanmagan suhbatda `messages` bo'sh). */
  messageCount?: number;
  /** `false` — faqat ro'yxat ma'lumoti, xabarlar ochilganda serverdan. */
  loaded?: boolean;
  /**
   * Serverda oxirgi marta ko'rilgan (yoki saqlangan) holatning vaqti. Bor-u
   * server ro'yxatida yo'q — suhbat boshqa qurilmada o'chirilgan.
   */
  syncedAt?: number;
};

/** Server bilan bir xil: suhbat 30 kun saqlanadi. */
const THREAD_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const MAX_MESSAGES = 40;
const MAX_THREADS = 100;
/** Brauzerda xabarlari bilan saqlanadigan suhbatlar — qolgani serverdan. */
const CACHED_FULL_THREADS = 12;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Suhbatda mazmun bormi (yuklangan xabar yoki serverdagi son). */
export function threadHasContent(t: AssistantThread): boolean {
  return t.messages.length > 0 || (t.messageCount ?? 0) > 0;
}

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
  /** Suhbatlar ustunining tabi: suhbatlar yoki eslatma va kuzatuvlar. */
  sideTab: 'chats' | 'alerts' | 'memory';
  setSideTab: (tab: 'chats' | 'alerts' | 'memory') => void;
  /** Bildirishnomadan: AI paneli «Eslatmalar» tabida ochiladi. */
  openAlerts: () => void;
  alertsTick: number;
  closeChat: () => void;
  consumeDraft: () => string | null;
  hydrateForUser: (userId: string, companyId: string | null | undefined) => void;
  /**
   * Xabar qo'shish. `threadId` — javob SAVOL berilgan suhbatga tushadi: xodim
   * javobni kutmay boshqasini ochsa, javob o'shanga yozilib qolardi. O'chirilgan
   * suhbatning javobi tashlanadi.
   */
  appendMessage: (
    message: Omit<AssistantChatMessage, 'id'> & { id?: string },
    threadId?: string,
  ) => void;
  startNewThread: () => void;
  openThread: (id: string) => void;
  removeThread: (id: string) => void;
  /** Serverdagi ro'yxatni keshga qo'shish (yuklanmagan suhbatlar — nomi bilan). */
  mergeRemote: (
    items: Array<{
      id: string;
      title: string | null;
      firstQuestion: string;
      messageCount: number;
      updatedAt: string;
    }>,
    /** Serverda endi yo'q suhbatlar — keshdan ham ketadi. */
    gone?: string[],
  ) => void;
  /** Suhbat serverga saqlandi. */
  markSynced: (id: string, updatedAt: number) => void;
  /** Serverdan yuklangan suhbat xabarlari. */
  setThreadMessages: (
    id: string,
    messages: AssistantChatMessage[],
    title: string | null,
  ) => void;
  renameThread: (id: string, title: string | null) => void;
  /** O'chirilgan suhbatni qaytarish («Qaytarish» tugmasi). */
  restoreThread: (thread: AssistantThread) => void;
  /**
   * Faol suhbatni shu xabardan boshlab kesish (o'zi ham) — savolni tahrirlash
   * va javobni qayta yaratishda (ChatGPT kabi: keyingi suhbat o'chadi).
   */
  truncateFrom: (messageId: string) => void;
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
    patch: Pick<AssistantActionCard, 'state' | 'note' | 'undo' | 'orderId'>,
  ) => void;
  /** Karta natijasi shu karta turgan SUHBATNING oxiriga yoziladi. */
  appendResult: (cardMessageId: string, text: string) => void;
  clearAll: () => void;
};

function ownerKeyOf(userId: string, companyId: string | null | undefined) {
  return `${userId}:${companyId || ''}`;
}

function newId() {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

/** Suhbat id — server bilan bir xil (uuid). */
function newThreadId() {
  return typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : '10000000-1000-4000-8000-100000000000'.replace(/[018]/g, (c) =>
        (Number(c) ^ (Math.random() * 16) >> (Number(c) / 4)).toString(16),
      );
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
    id: newThreadId(),
    ownerKey,
    updatedAt: Date.now(),
    messages: [],
  };
}

export function threadTitle(thread: AssistantThread): string {
  if (thread.title?.trim()) return thread.title.trim();
  const first = thread.messages.find((m) => m.role === 'user');
  const text = (first?.text ?? thread.firstQuestion ?? '').trim();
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
      sideTab: 'chats',
      setSideTab: (tab) => set({ sideTab: tab }),
      alertsTick: 0,
      openAlerts: () =>
        set((s) => ({ open: true, sideTab: 'alerts', alertsTick: s.alertsTick + 1 })),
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
          (s.threads ?? [])
            .filter((t) => t.ownerKey === key)
            // Eski (uuid bo'lmagan) id — server qabul qilmaydi.
            .map((t) => (UUID_RE.test(t.id) ? t : { ...t, id: newThreadId() })),
          key,
        );
        let activeId = s.activeId;
        const active = threads.find((t) => t.id === activeId);
        if (!active) {
          const fresh = makeThread(key);
          threads = pruneThreads(
            [fresh, ...threads.filter(threadHasContent)],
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
      appendMessage: (message, threadId) =>
        set((s) => {
          const ownerKey = s.ownerKey || '';
          let threads = [...(s.threads ?? [])];
          let activeId = s.activeId;
          let active = threads.find((t) => t.id === (threadId ?? activeId));
          if (!active) {
            if (threadId) return {};
            active = makeThread(ownerKey);
            activeId = active.id;
            threads = [active, ...threads];
          }
          const nextActive: AssistantThread = {
            ...active,
            updatedAt: Date.now(),
            messages: [
              ...withReplacedCards(active.messages, message.actions),
              { ...message, id: message.id || newId() },
            ].slice(-MAX_MESSAGES),
            loaded: true,
          };
          nextActive.messageCount = nextActive.messages.length;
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
          const kept = (s.threads ?? []).filter(threadHasContent);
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
      appendResult: (cardMessageId, text) =>
        set((s) => ({
          threads: (s.threads ?? []).map((thread) =>
            thread.messages.some((m) => m.id === cardMessageId)
              ? {
                  ...thread,
                  updatedAt: Date.now(),
                  messages: [
                    ...thread.messages,
                    { id: newId(), role: 'assistant' as const, text, result: true },
                  ].slice(-MAX_MESSAGES),
                }
              : thread,
          ),
        })),
      markSynced: (id, updatedAt) =>
        set((s) => ({
          threads: (s.threads ?? []).map((t) =>
            t.id === id ? { ...t, syncedAt: updatedAt } : t,
          ),
        })),
      mergeRemote: (items, gone = []) =>
        set((s) => {
          const ownerKey = s.ownerKey || '';
          const byId = new Map((s.threads ?? []).map((t) => [t.id, t]));
          for (const id of gone) {
            const t = byId.get(id);
            // Saqlashga ulgurmagan yangi xabari bor — qoladi va saqlanadi.
            if (t && (t.syncedAt ?? 0) >= t.updatedAt) byId.delete(id);
          }
          for (const it of items) {
            const local = byId.get(it.id);
            const remoteAt = new Date(it.updatedAt).getTime();
            if (local && local.loaded !== false && local.updatedAt >= remoteAt) {
              // Brauzerdagi yangiroq — faqat nomni olamiz.
              byId.set(it.id, { ...local, title: it.title, syncedAt: remoteAt });
              continue;
            }
            byId.set(it.id, {
              id: it.id,
              ownerKey,
              updatedAt: remoteAt,
              messages: local?.loaded === false || !local ? [] : local.messages,
              title: it.title,
              firstQuestion: it.firstQuestion,
              messageCount: it.messageCount,
              // Boshqa qurilmada o'zgargan — ochilganda qayta yuklanadi.
              loaded: false,
              syncedAt: remoteAt,
            });
          }
          const threads = pruneThreads([...byId.values()], ownerKey);
          if (!s.activeId || byId.has(s.activeId)) return { threads };
          const fresh = makeThread(ownerKey);
          return { activeId: fresh.id, threads: [fresh, ...threads] };
        }),
      setThreadMessages: (id, messages, title) =>
        set((s) => ({
          threads: (s.threads ?? []).map((t) =>
            t.id === id
              ? {
                  ...t,
                  messages: messages.slice(-MAX_MESSAGES),
                  messageCount: messages.length,
                  title,
                  loaded: true,
                }
              : t,
          ),
        })),
      renameThread: (id, title) =>
        set((s) => ({
          threads: (s.threads ?? []).map((t) =>
            t.id === id ? { ...t, title } : t,
          ),
        })),
      restoreThread: (thread) =>
        set((s) => ({
          threads: pruneThreads(
            [thread, ...(s.threads ?? []).filter((t) => t.id !== thread.id)],
            s.ownerKey,
          ),
        })),
      truncateFrom: (messageId) =>
        set((s) => ({
          threads: (s.threads ?? []).map((thread) => {
            if (thread.id !== s.activeId) return thread;
            const at = thread.messages.findIndex((m) => m.id === messageId);
            if (at < 0) return thread;
            const messages = thread.messages.slice(0, at);
            return { ...thread, messages, messageCount: messages.length };
          }),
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
          // Yangi bo'sh suhbat: ilgari o'rniga boshqa eski suhbat ochilib qolardi.
          const fresh = makeThread(ownerKey);
          return {
            activeId: fresh.id,
            threads: pruneThreads(
              [fresh, ...threads.filter(threadHasContent)],
              ownerKey,
            ),
          };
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
      // Brauzerda faqat oxirgi suhbatlar xabarlari bilan — qolgani serverda
      // (localStorage to'lib qolmasin).
      partialize: (s) => ({
        expanded: s.expanded,
        ownerKey: s.ownerKey,
        threads: (s.threads ?? []).map((t, i) =>
          i < CACHED_FULL_THREADS || t.id === s.activeId
            ? t
            : { ...t, messages: [], loaded: false },
        ),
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
