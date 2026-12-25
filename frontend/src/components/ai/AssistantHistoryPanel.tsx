import { useEffect, useMemo, useState } from "react";
import { Loader2, MessageSquareText, Pencil, Search, SearchX, Trash2, X } from "lucide-react";
import { ConfirmDialog } from "@/components/common/ConfirmDialog";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { EmptyState } from "@/components/common";
import {
  segmentTabsCountBadge,
  segmentTabsList,
  segmentTabsShell,
  segmentTabsTrigger,
} from "@/components/common/segment-tabs";
import { useTranslation } from "@/i18n";
import { formatDayMonth, formatTimeOfDay } from "@/lib/format-date";
import { cn } from "@/lib/utils";
import {
  threadsApi,
  type RemoteThreadItem,
} from "@/modules/ai-assistant/threads-api";
import type { ThreadListState } from "@/modules/ai-assistant/use-thread-sync";
import { useAssistantAlerts } from "@/modules/ai-assistant/alerts-api";
import {
  threadHasContent,
  threadTitle,
  useAssistantUiStore,
  type AssistantThread,
} from "@/stores/assistant-ui-store";
import { AssistantAlertsList } from "./AssistantAlertsList";
import { AssistantMemoryList } from "./AssistantMemoryList";
import { AssistantListLoading, AssistantListRow } from "./AssistantListRow";

type Props = {
  threads: AssistantThread[];
  activeId: string | null;
  /** Ochilayotgan (serverdan yuklanayotgan) suhbat. */
  openingId: string | null;
  /** Chap ustunda (sahifa) — sarlavhasiz, ustun fonida. */
  variant?: "panel" | "sidebar";
  /** Serverdagi ro'yxat: bo'sh ro'yxat bilan xato adashtirilmasin. */
  listState: ThreadListState;
  onReload: () => void;
  /** Eslatmadan boshqa sahifa ochilganda. */
  onNavigate?: () => void;
  onOpen: (id: string) => void;
  onRename: (thread: AssistantThread, title: string | null) => void;
  onDelete: (thread: AssistantThread) => void;
};

type Group = "today" | "yesterday" | "week" | "older";
const GROUPS: Group[] = ["today", "yesterday", "week", "older"];

/** Sana bo'yicha guruh (ChatGPT/Claude naqshi) — brauzer kunida. */
function groupOf(ts: number, now = new Date()): Group {
  const start = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate(),
  ).getTime();
  const day = 86_400_000;
  if (ts >= start) return "today";
  if (ts >= start - day) return "yesterday";
  if (ts >= start - 7 * day) return "week";
  return "older";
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
  listState,
  onReload,
  onNavigate,
  variant = "panel",
}: Props) {
  const inSidebar = variant === "sidebar";
  const { t, locale } = useTranslation();
  const sideTab = useAssistantUiStore((s) => s.sideTab);
  const setSideTab = useAssistantUiStore((s) => s.setSideTab);
  // Son tabda doim ko'rinsin — ro'yxat ochilmagan bo'lsa ham.
  const alertCount = useAssistantAlerts(true).alerts?.length ?? 0;
  const [query, setQuery] = useState("");
  const q = query.trim();
  /** Oxirgi javob; `items: null` — qidirib bo'lmadi. */
  const [found, setFound] = useState<{
    q: string;
    items: RemoteThreadItem[] | null;
  } | null>(null);
  const [attempt, setAttempt] = useState(0);
  /** Shu so'z bo'yicha javob hali kelmagan. */
  const searching = !!q && found?.q !== q;
  // Nom va o'chirish — OYNADA (qator ichidagi tahrir va tasdiqsiz o'chirish
  // xato bosishga ochiq edi).
  const [renaming, setRenaming] = useState<AssistantThread | null>(null);
  const [draft, setDraft] = useState("");
  const [deleting, setDeleting] = useState<AssistantThread | null>(null);

  // Qidiruv serverda — boshqa qurilmadagi va brauzerda yo'q suhbatlar ham.
  useEffect(() => {
    if (!q) return;
    let alive = true;
    const timer = window.setTimeout(() => {
      threadsApi.list(q).then(
        (items) => alive && setFound({ q, items }),
        () => alive && setFound({ q, items: null }),
      );
    }, 300);
    return () => {
      alive = false;
      window.clearTimeout(timer);
    };
  }, [q, attempt]);

  const snippets = useMemo(
    () => new Map((found?.items ?? []).map((f) => [f.id, f.snippet])),
    [found],
  );
  const visible = useMemo(() => {
    const list = threads.filter(threadHasContent);
    return q ? list.filter((th) => snippets.has(th.id)) : list;
  }, [threads, q, snippets]);
  /** Birinchi javobgacha va xatoda eski ro'yxat «natija» bo'lib turmasin. */
  const searchFailed = !!q && !searching && found?.items === null;
  const waiting = q
    ? searching && !visible.length
    : listState === "loading" && !visible.length;
  const failed = q ? searchFailed : listState === "failed" && !visible.length;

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

  const startRename = (th: AssistantThread) => {
    setDraft(threadTitle(th));
    setRenaming(th);
  };
  const saveRename = () => {
    const th = renaming;
    const next = draft.trim();
    setRenaming(null);
    if (th && next && next !== threadTitle(th)) onRename(th, next);
  };

  // Chap ustun tor: kirillcha yozuv va son chetiga tegib turardi.
  const tabClass = cn(segmentTabsTrigger, inSidebar && "gap-1 px-1.5 text-[13px] sm:px-1.5");
  const tabs = (
    <Tabs
      value={sideTab}
      onValueChange={(v) => setSideTab(v as typeof sideTab)}
      className={cn(segmentTabsShell, "sm:w-full")}
    >
      <TabsList className={segmentTabsList}>
        <TabsTrigger value="chats" className={tabClass}>
          {t("assistant.alerts.tabChats")}
        </TabsTrigger>
        <TabsTrigger value="alerts" className={tabClass}>
          {t("assistant.alerts.tab")}
          {alertCount > 0 && (
            <span className={segmentTabsCountBadge}>{alertCount}</span>
          )}
        </TabsTrigger>
        <TabsTrigger value="memory" className={tabClass}>
          {t("assistant.memory.tab")}
        </TabsTrigger>
      </TabsList>
    </Tabs>
  );

  if (sideTab === "alerts") {
    return (
      <div className="space-y-4">
        {tabs}
        <AssistantAlertsList inSidebar={inSidebar} onNavigate={onNavigate} />
      </div>
    );
  }

  if (sideTab === "memory") {
    return (
      <div className="space-y-4">
        {tabs}
        <AssistantMemoryList inSidebar={inSidebar} />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {tabs}
      <label className="flex items-center gap-2 rounded-md border border-input bg-card px-3 focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/25">
        <Search className="size-4 shrink-0 text-muted-foreground" />
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t("assistant.historySearch")}
          aria-label={t("assistant.historySearch")}
          className="h-10 min-w-0 flex-1 bg-transparent text-base md:text-sm outline-none placeholder:text-muted-foreground"
        />
        {searching ? (
          <Loader2 className="size-4 shrink-0 animate-spin text-muted-foreground" />
        ) : query ? (
          <button
            type="button"
            aria-label={t("common.dateFilter.clear")}
            onClick={() => setQuery("")}
            className="rounded-md p-0.5 text-muted-foreground hover:text-foreground"
          >
            <X className="size-4" />
          </button>
        ) : null}
      </label>

      {waiting ? (
        <AssistantListLoading />
      ) : failed ? (
        <EmptyState
          bare
          scene={false}
          icon={MessageSquareText}
          title={t("assistant.historyFailed")}
          description={t("assistant.historyFailedText")}
          action={
            <Button
              variant="outline"
              onClick={() => {
                if (!q) return onReload();
                setFound(null);
                setAttempt((n) => n + 1);
              }}
            >
              {t("assistant.retry")}
            </Button>
          }
        />
      ) : grouped.length === 0 ? (
        <EmptyState
          bare
          scene={false}
          icon={q ? SearchX : MessageSquareText}
          title={t(q ? "assistant.historyNoMatch" : "assistant.historyEmpty")}
          description={
            q
              ? t("assistant.historyNoMatchText", { q })
              : t("assistant.historyEmptyText")
          }
        />
      ) : (
        <>
          {grouped.map(({ g, items }) => (
            <section key={g}>
              <h3 className="mb-1 px-2.5 text-xs font-medium text-muted-foreground">
                {t(
                  `assistant.historyGroups.${g}` as "assistant.historyGroups.today",
                )}
              </h3>
              <ul className="space-y-0.5">
                {items.map((th) => {
                  const active = th.id === activeId;
                  const title = threadTitle(th) || t("assistant.untitled");
                  const snippet = q ? snippets.get(th.id) : null;
                  return (
                    <AssistantListRow
                      key={th.id}
                      active={active}
                      inSidebar={inSidebar}
                      menuLabel={t("assistant.rowMenu", { title })}
                      onOpen={() => onOpen(th.id)}
                      actions={[
                        {
                          label: t("assistant.rename"),
                          icon: Pencil,
                          onSelect: () => startRename(th),
                        },
                        {
                          label: t("assistant.deleteChat"),
                          icon: Trash2,
                          onSelect: () => setDeleting(th),
                          danger: true,
                        },
                      ]}
                    >
                      <span className="min-w-0 flex-1">
                        <span
                          className={cn(
                            "line-clamp-2 break-words text-sm leading-snug text-foreground",
                            active && "font-medium",
                          )}
                        >
                          {title}
                        </span>
                        {snippet && snippet !== title && (
                          <span className="mt-0.5 line-clamp-2 break-words text-[13px] leading-snug text-muted-foreground">
                            {snippet}
                          </span>
                        )}
                      </span>
                      {openingId === th.id ? (
                        <Loader2 className="mt-0.5 size-4 shrink-0 animate-spin text-muted-foreground" />
                      ) : (
                        // Bir xil nomli suhbatlar vaqtidan ajraladi.
                        <span className="mt-0.5 shrink-0 text-xs tabular-nums text-muted-foreground">
                          {g === "today" || g === "yesterday"
                            ? formatTimeOfDay(th.updatedAt, locale)
                            : formatDayMonth(th.updatedAt, locale)}
                        </span>
                      )}
                    </AssistantListRow>
                  );
                })}
              </ul>
            </section>
          ))}
          <p className="px-2.5 text-[13px] leading-snug text-muted-foreground">
            {t("assistant.historyHint")}
          </p>
        </>
      )}

      <Dialog open={!!renaming} onOpenChange={(o) => !o && setRenaming(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{t("assistant.renameTitle")}</DialogTitle>
            <DialogDescription>{t("assistant.renameHint")}</DialogDescription>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              saveRename();
            }}
          >
            <DialogBody>
              <Input
                autoFocus
                value={draft}
                maxLength={120}
                placeholder={t("assistant.renamePlaceholder")}
                onChange={(e) => setDraft(e.target.value)}
                onFocus={(e) => e.target.select()}
              />
            </DialogBody>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setRenaming(null)}
              >
                {t("common.actions.cancel")}
              </Button>
              <Button type="submit" disabled={!draft.trim()}>
                {t("common.actions.save")}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(o) => !o && setDeleting(null)}
        title={t("assistant.deleteTitle")}
        description={t("assistant.deleteBody", {
          title: deleting
            ? threadTitle(deleting) || t("assistant.untitled")
            : "",
        })}
        confirmLabel={t("assistant.deleteChat")}
        confirmVariant="destructive"
        onConfirm={() => {
          if (deleting) onDelete(deleting);
          setDeleting(null);
        }}
      />
    </div>
  );
}
