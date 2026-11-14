import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Loader2, Pencil, Search, Trash2, X } from 'lucide-react';
import { HintTooltip } from '@/components/common';
import { useTranslation } from '@/i18n';
import { cn } from '@/lib/utils';
import { threadsApi, type RemoteThreadItem } from '@/modules/ai-assistant/threads-api';
import {
  threadHasContent,
  threadTitle,
  type AssistantThread,
} from '@/stores/assistant-ui-store';

type Props = {
  threads: AssistantThread[];
  activeId: string | null;
  /** Ochilayotgan (serverdan yuklanayotgan) suhbat. */
  openingId: string | null;
  onOpen: (id: string) => void;
  onRename: (thread: AssistantThread, title: string | null) => void;
  onDelete: (thread: AssistantThread) => void;
};

type Group = 'today' | 'yesterday' | 'week' | 'older';
const GROUPS: Group[] = ['today', 'yesterday', 'week', 'older'];

/** Sana bo'yicha guruh (ChatGPT/Claude naqshi) — brauzer kunida. */
function groupOf(ts: number, now = new Date()): Group {
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const day = 86_400_000;
  if (ts >= start) return 'today';
  if (ts >= start - day) return 'yesterday';
  if (ts >= start - 7 * day) return 'week';
  return 'older';
}

/**
 * «Suhbatlar» — sana bo'yicha guruhlar, qidiruv (butun matn bo'yicha,
 * serverda), nomini o'zgartirish va o'chirish («Qaytarish» toast'da).
 */
export function AssistantHistoryPanel({
  threads,
  activeId,
  openingId,
  onOpen,
  onRename,
  onDelete,
}: Props) {
  const { t } = useTranslation();
  const [query, setQuery] = useState('');
  const [found, setFound] = useState<RemoteThreadItem[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const editRef = useRef<HTMLInputElement>(null);

  // Qidiruv serverda — boshqa qurilmadagi va brauzerda yo'q suhbatlar ham.
  useEffect(() => {
    const q = query.trim();
    if (!q) return;
    let alive = true;
    const timer = window.setTimeout(() => {
      setSearching(true);
      threadsApi
        .list(q)
        .then((items) => alive && setFound(items))
        .catch(() => alive && setFound([]))
        .finally(() => alive && setSearching(false));
    }, 300);
    return () => {
      alive = false;
      window.clearTimeout(timer);
    };
  }, [query]);

  const visible = useMemo(() => {
    const list = threads.filter(threadHasContent);
    if (!query.trim() || !found) return list;
    const ids = new Set(found.map((f) => f.id));
    return list.filter((th) => ids.has(th.id));
  }, [threads, query, found]);

  const grouped = useMemo(
    () =>
      GROUPS.map((g) => ({
        g,
        items: visible
          .filter((th) => groupOf(th.updatedAt) === g)
          .sort((a, b) => b.updatedAt - a.updatedAt),
      })).filter((x) => x.items.length > 0),
    [visible],
  );

  const startEdit = (th: AssistantThread) => {
    setEditing(th.id);
    setDraft(threadTitle(th));
    window.setTimeout(() => editRef.current?.select(), 0);
  };
  const commitEdit = (th: AssistantThread) => {
    const next = draft.trim();
    setEditing(null);
    if (next && next !== threadTitle(th)) onRename(th, next);
  };

  return (
    <div className="space-y-3">
      <div>
        <h3 className="text-[15px] font-semibold text-foreground">{t('assistant.history')}</h3>
        <p className="text-[12px] text-muted-foreground">{t('assistant.historyHint')}</p>
      </div>

      <label className="flex items-center gap-2 rounded-xl border border-border bg-background px-3 focus-within:border-primary/50 focus-within:ring-2 focus-within:ring-primary/15">
        <Search className="size-4 shrink-0 text-muted-foreground" />
        <input
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            if (!e.target.value.trim()) setFound(null);
          }}
          placeholder={t('assistant.historySearch')}
          className="h-9 min-w-0 flex-1 bg-transparent text-[14px] outline-none placeholder:text-muted-foreground"
        />
        {searching ? (
          <Loader2 className="size-4 shrink-0 animate-spin text-muted-foreground" />
        ) : query ? (
          <button
            type="button"
            aria-label={t('assistant.close')}
            onClick={() => {
              setQuery('');
              setFound(null);
            }}
            className="rounded-md p-0.5 text-muted-foreground hover:text-foreground"
          >
            <X className="size-4" />
          </button>
        ) : null}
      </label>

      {grouped.length === 0 ? (
        <p className="rounded-xl border border-dashed border-border px-3 py-4 text-[13px] leading-relaxed text-muted-foreground">
          {query.trim() ? t('assistant.historyNoMatch') : t('assistant.historyEmpty')}
        </p>
      ) : (
        grouped.map(({ g, items }) => (
          <section key={g}>
            <p className="mb-1 px-2 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
              {t(`assistant.historyGroups.${g}` as 'assistant.historyGroups.today')}
            </p>
            <ul className="space-y-0.5">
              {items.map((th) => {
                const active = th.id === activeId;
                return (
                  <li key={th.id}>
                    {editing === th.id ? (
                      <div className="flex items-center gap-1 rounded-lg bg-muted px-2 py-1">
                        <input
                          ref={editRef}
                          value={draft}
                          maxLength={120}
                          onChange={(e) => setDraft(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') commitEdit(th);
                            if (e.key === 'Escape') setEditing(null);
                          }}
                          onBlur={() => commitEdit(th)}
                          className="h-7 min-w-0 flex-1 rounded-md bg-background px-2 text-[14px] outline-none ring-1 ring-primary/40"
                        />
                        <button
                          type="button"
                          aria-label={t('assistant.rename')}
                          onMouseDown={(e) => e.preventDefault()}
                          onClick={() => commitEdit(th)}
                          className="rounded-md p-1 text-primary hover:bg-background"
                        >
                          <Check className="size-4" />
                        </button>
                      </div>
                    ) : (
                      <div
                        className={cn(
                          'group/row flex items-center gap-1 rounded-lg pr-1 transition-colors',
                          active ? 'bg-muted' : 'hover:bg-muted/60',
                        )}
                      >
                        <button
                          type="button"
                          onClick={() => onOpen(th.id)}
                          className="flex min-w-0 flex-1 items-center gap-2 px-2 py-2 text-left"
                        >
                          <span className="min-w-0 flex-1 truncate text-[14px] text-foreground">
                            {threadTitle(th) || t('assistant.untitled')}
                          </span>
                          {openingId === th.id && (
                            <Loader2 className="size-3.5 shrink-0 animate-spin text-muted-foreground" />
                          )}
                        </button>
                        <div className="flex shrink-0 items-center opacity-100 transition-opacity [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover/row:opacity-100 [@media(hover:hover)]:focus-within:opacity-100">
                          <HintTooltip label={t('assistant.rename')}>
                            <button
                              type="button"
                              aria-label={t('assistant.rename')}
                              onClick={() => startEdit(th)}
                              className="rounded-md p-1.5 text-muted-foreground hover:bg-background hover:text-foreground"
                            >
                              <Pencil className="size-3.5" />
                            </button>
                          </HintTooltip>
                          <HintTooltip label={t('assistant.deleteChat')}>
                            <button
                              type="button"
                              aria-label={t('assistant.deleteChat')}
                              onClick={() => onDelete(th)}
                              className="rounded-md p-1.5 text-muted-foreground hover:bg-background hover:text-destructive"
                            >
                              <Trash2 className="size-3.5" />
                            </button>
                          </HintTooltip>
                        </div>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
        ))
      )}
    </div>
  );
}
