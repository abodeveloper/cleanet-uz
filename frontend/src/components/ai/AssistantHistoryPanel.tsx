import { useEffect, useMemo, useState } from "react";
import { Loader2, Pencil, Search, Trash2, X } from "lucide-react";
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
import { HintTooltip } from "@/components/common";
import { useTranslation } from "@/i18n";
import { cn } from "@/lib/utils";
import {
  threadsApi,
  type RemoteThreadItem,
} from "@/modules/ai-assistant/threads-api";
import { useAssistantAlerts } from "@/modules/ai-assistant/alerts-api";
import {
  threadHasContent,
  threadTitle,
  useAssistantUiStore,
  type AssistantThread,
} from "@/stores/assistant-ui-store";
import { AssistantAlertsList } from "./AssistantAlertsList";

type Props = {
  threads: AssistantThread[];
  activeId: string | null;
  /** Ochilayotgan (serverdan yuklanayotgan) suhbat. */
  openingId: string | null;
  /** Chap ustunda (sahifa) — sarlavhasiz, ustun fonida. */
  variant?: "panel" | "sidebar";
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
  variant = "panel",
}: Props) {
  const inSidebar = variant === "sidebar";
  const { t } = useTranslation();
  const sideTab = useAssistantUiStore((s) => s.sideTab);
  const setSideTab = useAssistantUiStore((s) => s.setSideTab);
  // Son tabda doim ko'rinsin — ro'yxat ochilmagan bo'lsa ham.
  const alertCount = useAssistantAlerts(true).alerts?.length ?? 0;
  const [query, setQuery] = useState("");
  const [found, setFound] = useState<RemoteThreadItem[] | null>(null);
  const [searching, setSearching] = useState(false);
  // Nom va o'chirish — OYNADA (qator ichidagi tahrir va tasdiqsiz o'chirish
  // xato bosishga ochiq edi).
  const [renaming, setRenaming] = useState<AssistantThread | null>(null);
  const [draft, setDraft] = useState("");
  const [deleting, setDeleting] = useState<AssistantThread | null>(null);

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

  const tabs = (
    <div
      role="tablist"
      className={cn(
        "flex gap-1 rounded-lg p-0.5",
        inSidebar ? "bg-muted/70" : "bg-muted",
      )}
    >
      {(["chats", "alerts"] as const).map((tab) => (
        <button
          key={tab}
          type="button"
          role="tab"
          aria-selected={sideTab === tab}
          onClick={() => setSideTab(tab)}
          className={cn(
            "flex flex-1 items-center justify-center gap-1.5 rounded-md px-2 py-1.5 text-[13px] font-medium transition-colors",
            // Tanlangani chegarali: qorong'i rejimda karta va ro'yxat foni
            // deyarli bir xil, faqat soya bilan ajralmasdi.
            sideTab === tab
              ? "bg-card text-foreground shadow-sm ring-1 ring-border"
              : "text-muted-foreground hover:text-foreground",
          )}
        >
          {t(
            tab === "chats"
              ? "assistant.alerts.tabChats"
              : "assistant.alerts.tab",
          )}
          {tab === "alerts" && alertCount > 0 && (
            <span className="rounded-full bg-primary/15 px-1.5 text-[11px] font-semibold text-primary">
              {alertCount}
            </span>
          )}
        </button>
      ))}
    </div>
  );

  if (sideTab === "alerts") {
    return (
      <div className="space-y-3">
        {tabs}
        <AssistantAlertsList inSidebar={inSidebar} />
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {tabs}
      <div className={cn(inSidebar && "px-2")}>
        <h3 className="text-[15px] font-semibold text-foreground">
          {t("assistant.history")}
        </h3>
        <p className="text-[12px] text-muted-foreground">
          {t("assistant.historyHint")}
        </p>
      </div>

      <label className="flex items-center gap-2 rounded-xl border border-border bg-card px-3 shadow-xs focus-within:border-primary/50 focus-within:ring-2 focus-within:ring-primary/15">
        <Search className="size-4 shrink-0 text-muted-foreground" />
        <input
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            if (!e.target.value.trim()) setFound(null);
          }}
          placeholder={t("assistant.historySearch")}
          className="h-9 min-w-0 flex-1 bg-transparent text-[14px] outline-none placeholder:text-muted-foreground"
        />
        {searching ? (
          <Loader2 className="size-4 shrink-0 animate-spin text-muted-foreground" />
        ) : query ? (
          <button
            type="button"
            aria-label={t("assistant.close")}
            onClick={() => {
              setQuery("");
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
          {query.trim()
            ? t("assistant.historyNoMatch")
            : t("assistant.historyEmpty")}
        </p>
      ) : (
        grouped.map(({ g, items }) => (
          <section key={g}>
            <p className="mb-1 px-2 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
              {t(
                `assistant.historyGroups.${g}` as "assistant.historyGroups.today",
              )}
            </p>
            <ul className="space-y-0.5">
              {items.map((th) => {
                const active = th.id === activeId;
                return (
                  <li key={th.id}>
                    {
                      <div
                        className={cn(
                          "group/row flex items-center gap-1 rounded-lg pr-1 transition-colors",
                          // Tanlangani ustun fonidan aniq ajralsin (oq + soya),
                          // kulrang ustida kulrang qo'shilib ketardi.
                          active
                            ? "bg-card font-medium shadow-sm ring-1 ring-border/70"
                            : inSidebar
                              ? "hover:bg-card/70"
                              : "hover:bg-muted/60",
                        )}
                      >
                        <button
                          type="button"
                          onClick={() => onOpen(th.id)}
                          className="flex min-w-0 flex-1 items-center gap-2 px-2 py-2 text-left"
                        >
                          <span className="min-w-0 flex-1 truncate text-[14px] text-foreground">
                            {threadTitle(th) || t("assistant.untitled")}
                          </span>
                          {openingId === th.id && (
                            <Loader2 className="size-3.5 shrink-0 animate-spin text-muted-foreground" />
                          )}
                        </button>
                        <div className="flex shrink-0 items-center opacity-100 transition-opacity [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover/row:opacity-100 [@media(hover:hover)]:focus-within:opacity-100">
                          <HintTooltip label={t("assistant.rename")}>
                            <button
                              type="button"
                              aria-label={t("assistant.rename")}
                              onClick={() => startRename(th)}
                              className="rounded-md p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"
                            >
                              <Pencil className="size-3.5" />
                            </button>
                          </HintTooltip>
                          <HintTooltip label={t("assistant.deleteChat")}>
                            <button
                              type="button"
                              aria-label={t("assistant.deleteChat")}
                              onClick={() => setDeleting(th)}
                              className="rounded-md p-1.5 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                            >
                              <Trash2 className="size-3.5" />
                            </button>
                          </HintTooltip>
                        </div>
                      </div>
                    }
                  </li>
                );
              })}
            </ul>
          </section>
        ))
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
        confirmLabel={t("common.actions.delete")}
        confirmVariant="destructive"
        onConfirm={() => {
          if (deleting) onDelete(deleting);
          setDeleting(null);
        }}
      />
    </div>
  );
}
