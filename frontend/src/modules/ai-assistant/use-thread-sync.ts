import { useCallback, useEffect, useRef } from 'react';
import {
  useAssistantUiStore,
  type AssistantChatMessage,
  type AssistantThread,
} from '@/stores/assistant-ui-store';
import { threadsApi } from './threads-api';

/** O'zgarishdan keyin shuncha kutib saqlanadi (ketma-ket o'zgarishlar bitta so'rov). */
const SAVE_DELAY_MS = 1500;

const signature = (t: AssistantThread) => JSON.stringify(t.messages);

/**
 * AI suhbatlarini server bilan sinxronlaydi: ochilganda ro'yxat serverdan,
 * o'zgargan suhbat — bir oz kutib serverga. Brauzer xotirasi — tez
 * ochilish uchun kesh. Tarmoq xatosi jim: keyingi o'zgarishda qayta.
 */
export function useAssistantThreadSync(enabled: boolean) {
  const saved = useRef(new Map<string, string>());
  const timers = useRef(new Map<string, number>());
  const mergeRemote = useAssistantUiStore((s) => s.mergeRemote);
  const setThreadMessages = useAssistantUiStore((s) => s.setThreadMessages);

  const flush = useCallback((id: string) => {
    const thread = useAssistantUiStore
      .getState()
      .threads.find((t) => t.id === id);
    if (!thread || thread.loaded === false || thread.messages.length === 0) {
      return;
    }
    const sig = signature(thread);
    if (saved.current.get(id) === sig) return;
    saved.current.set(id, sig);
    threadsApi.save(id, thread.messages, thread.updatedAt).catch(() => {
      // Keyingi o'zgarishda qayta urinadi.
      saved.current.delete(id);
    });
  }, []);

  /** Ro'yxat serverdan (qidiruvsiz) — ochilganda va oynaga qaytganda. */
  const refreshList = useCallback(async () => {
    try {
      const items = await threadsApi.list();
      const local = useAssistantUiStore.getState().threads;
      // Serverdagi bilan bir xil mahalliy suhbat qayta yuklanmasin.
      for (const it of items) {
        const t = local.find((x) => x.id === it.id);
        if (t && t.loaded !== false && t.messages.length === it.messageCount) {
          saved.current.set(t.id, signature(t));
        }
      }
      mergeRemote(items);
    } catch {
      /* oflayn — keshdagi ro'yxat qoladi */
    }
  }, [mergeRemote]);

  /** Yuklanmagan suhbatni serverdan ochish. */
  const loadThread = useCallback(
    async (id: string) => {
      const data = await threadsApi.get(id);
      const messages = data.messages as AssistantChatMessage[];
      saved.current.set(id, JSON.stringify(messages));
      setThreadMessages(id, messages, data.title);
    },
    [setThreadMessages],
  );

  useEffect(() => {
    if (!enabled) return;
    void refreshList();
    const onFocus = () => void refreshList();
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, [enabled, refreshList]);

  useEffect(() => {
    const pending = timers.current;
    const unsub = useAssistantUiStore.subscribe((state, prev) => {
      if (state.threads === prev.threads) return;
      for (const t of state.threads) {
        if (t.loaded === false || t.messages.length === 0) continue;
        if (saved.current.get(t.id) === signature(t)) continue;
        window.clearTimeout(pending.get(t.id));
        pending.set(
          t.id,
          window.setTimeout(() => {
            pending.delete(t.id);
            flush(t.id);
          }, SAVE_DELAY_MS),
        );
      }
    });
    // Sahifa yopilayotganda kutayotganlarini darhol yuboramiz.
    const flushAll = () => {
      if (document.visibilityState !== 'hidden') return;
      for (const [id, timer] of pending) {
        window.clearTimeout(timer);
        flush(id);
      }
      pending.clear();
    };
    document.addEventListener('visibilitychange', flushAll);
    return () => {
      unsub();
      document.removeEventListener('visibilitychange', flushAll);
    };
  }, [flush]);

  return { refreshList, loadThread };
}
