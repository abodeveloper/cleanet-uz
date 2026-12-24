import { useEffect, useRef, useState } from "react";
import { BookmarkPlus, Loader2, Lock, PhoneCall, Send, Sparkles } from "lucide-react";
import { QuickRepliesDialog } from "@/components/order-requests/QuickRepliesDialog";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { useTranslation } from "@/i18n";
import { appToast } from "@/lib/app-toast";
import { toTelHref } from "@/lib/phone";
import { cn } from "@/lib/utils";
import {
  useQuickReplies,
  useQuickReplyVars,
  type AiDraft,
  type QuickReply,
} from "@/modules/order-requests";
import {
  customerLang,
  fillQuickReply,
  searchQuickReplies,
  sortByUse,
} from "@/modules/order-requests/utils/quick-replies";
import { useAuthStore } from "@/stores/auth-store";

/** Shu brauzerda qaysi tez javob necha marta ishlatilgan — tartib uchun. */
const USES_KEY = "cleanet-quick-reply-uses";
function readUses(): Record<string, number> {
  try {
    return JSON.parse(localStorage.getItem(USES_KEY) ?? "{}") as Record<
      string,
      number
    >;
  } catch {
    return {};
  }
}
function bumpUse(id: string) {
  try {
    const uses = readUses();
    uses[id] = (uses[id] ?? 0) + 1;
    localStorage.setItem(USES_KEY, JSON.stringify(uses));
  } catch {
    /* brauzer xotirasi yopiq — tartib asl holicha qoladi */
  }
}
const CHIPS_MAX = 5;

/**
 * Murojaatdagi BITTA yozish maydoni (2026-11-20): tepada ikki tab —
 * «Mijozga yozish» va «Ichki izoh» (sariq). Tablar doim ko'rinadi; mijozga
 * yozib bo'lmasa (bot ulanmagan, telefon murojaati) «Mijozga yozish» tabida
 * bitta qator sabab va «Qo'ng'iroq qilish». Ilgari rejim tugmalari maydon
 * ostida kichik matn edi va yozib bo'lmaganda jim yo'qolib, ustida alohida
 * izoh bloki chiqardi. Telegram va Instagram bir xil ko'rinishda.
 */
export function ChatComposer({
  mode,
  onMode,
  canReply,
  loading = false,
  cannotReplyText,
  phone,
  text,
  onText,
  onSubmit,
  busy,
  quick,
  replyMaxLength = 3500,
  placeholder,
  aiDraft,
  children,
}: {
  mode: "reply" | "note";
  onMode: (m: "reply" | "note") => void;
  canReply: boolean;
  /** Yozishma hali yuklanmoqda — «yozib bo'lmaydi» deb aytilmaydi. */
  loading?: boolean;
  cannotReplyText: string;
  phone?: string | null;
  text: string;
  onText: (v: string) => void;
  onSubmit: () => void;
  busy: boolean;
  /**
   * Tez javoblar (ikkala kanalda bir xil): chiplar — ko'p ishlatilgani
   * birinchi, «/» — qidiruv; matn mijoz ismi, korxona ma'lumoti va mijoz
   * tili bilan to'ladi. Berilmasa — tez javob yo'q.
   */
  quick?: { name: string | null; lastCustomerText: string | null };
  replyMaxLength?: number;
  placeholder?: string;
  /**
   * «AI javob yozsin»: matn maydonga tushadi, operator tuzatib o'zi yuboradi.
   * Berilmasa (AI o'chiq yoki o'zi javob beryapti) — tugma yo'q.
   */
  aiDraft?: () => Promise<AiDraft>;
  /** Maydon ustida qo'shimcha. */
  children?: React.ReactNode;
}) {
  const { t } = useTranslation();
  const note = mode === "note";
  const blocked = !note && !canReply && !loading;
  const tel = toTelHref(phone);
  const role = useAuthStore((st) => st.user?.role);
  const canSaveQuick = role === "company_admin" || role === "manager";
  const { data: quickAll } = useQuickReplies();
  const { data: vars } = useQuickReplyVars();
  const [uses, setUses] = useState(readUses);
  const [saveDraft, setSaveDraft] = useState<string | null>(null);
  const quickOn = !!quick && !note;
  const [drafting, setDrafting] = useState(false);
  // AI yozgan matn o'zgarmaguncha — «tekshiring» eslatmasi turadi.
  const [drafted, setDrafted] = useState<string | null>(null);
  // «[vaqtni yozing]» to'ldirilmay mijozga ketib qolmasin.
  const blankLeft = !note && drafted != null && /\[[^\]\n]{2,60}\]/.test(text);
  const latest = useRef(text);
  useEffect(() => {
    latest.current = text;
  }, [text]);
  const writeDraft = async () => {
    if (!aiDraft) return;
    setDrafting(true);
    try {
      const r = await aiDraft();
      if (r.text == null) {
        appToast.error(t(`orderRequests.aiDraft.reason.${r.reason ?? "failed"}`));
        return;
      }
      // Kutish paytida operator o'zi yoza boshlagan bo'lsa — ustidan yozilmaydi.
      if (latest.current.trim()) return;
      onText(r.text);
      setDrafted(r.text);
    } catch (err) {
      appToast.error(err instanceof Error ? err.message : String(err));
    } finally {
      setDrafting(false);
    }
  };
  const items = quickOn ? sortByUse(quickAll ?? [], uses) : [];
  const slash = quickOn && text.startsWith("/");
  const slashMatches = slash ? searchQuickReplies(items, text.slice(1)) : [];
  const pick = (q: QuickReply) => {
    onText(
      fillQuickReply(q, {
        lang: customerLang(quick?.lastCustomerText),
        name: quick?.name ?? null,
        vars,
      }),
    );
    bumpUse(q.id);
    setUses(readUses());
  };

  return (
    <div
      className={cn(
        "grid gap-2 rounded-xl border bg-background p-2",
        note ? "border-amber-300/70 dark:border-amber-500/40" : "border-border",
      )}
    >
      <div
        role="tablist"
        className="flex gap-1 border-b border-border/60 pb-1.5"
      >
        {(["reply", "note"] as const).map((m) => (
          <button
            key={m}
            type="button"
            role="tab"
            aria-selected={mode === m}
            onClick={() => onMode(m)}
            className={cn(
              "flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors",
              mode === m
                ? m === "note"
                  ? "bg-amber-100 text-amber-900 dark:bg-amber-500/20 dark:text-amber-200"
                  : "bg-muted text-foreground"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            {m === "note" ? <Lock className="size-3" /> : null}
            {t(`orderRequests.inbox.mode.${m}`)}
          </button>
        ))}
      </div>

      {blocked ? (
        <div className="flex flex-wrap items-center gap-2 px-1 py-1">
          <p className="min-w-0 flex-1 text-sm text-muted-foreground">
            {cannotReplyText}
          </p>
          {tel ? (
            <Button size="sm" asChild>
              <a href={tel}>
                <PhoneCall className="size-4" />
                {t("orderRequests.inbox.cannotReply.call")}
              </a>
            </Button>
          ) : null}
        </div>
      ) : (
        <>
          {items.length && !slash ? (
            <div className="flex flex-wrap gap-1.5">
              {items.slice(0, CHIPS_MAX).map((q) => (
                <button
                  key={q.id}
                  type="button"
                  onClick={() => pick(q)}
                  className="rounded-full border border-border bg-muted/50 px-2.5 py-0.5 text-xs hover:bg-muted"
                >
                  {q.title}
                </button>
              ))}
              {items.length > CHIPS_MAX ? (
                <button
                  type="button"
                  onClick={() => onText("/")}
                  className="rounded-full px-2 py-0.5 text-xs text-muted-foreground hover:bg-muted"
                >
                  {t("orderRequests.inbox.quick.more", {
                    count: items.length - CHIPS_MAX,
                  })}
                </button>
              ) : null}
            </div>
          ) : null}
          {children}
          <div className="relative">
            {slash ? (
              <div className="absolute inset-x-0 bottom-full z-10 mb-1 max-h-56 overflow-y-auto rounded-lg border border-border bg-popover p-1 shadow-lg">
                {slashMatches.length ? (
                  slashMatches.map((q) => (
                    <button
                      key={q.id}
                      type="button"
                      onClick={() => pick(q)}
                      className="block w-full rounded-md px-2.5 py-1.5 text-left text-sm hover:bg-muted"
                    >
                      <span className="font-medium">{q.title}</span>
                      <span className="block truncate text-xs text-muted-foreground">
                        {q.text}
                      </span>
                    </button>
                  ))
                ) : (
                  <p className="px-2.5 py-1.5 text-xs text-muted-foreground">
                    {t("orderRequests.inbox.quick.notFound")}
                  </p>
                )}
              </div>
            ) : null}
            <Textarea
              rows={!note && drafted != null && text ? 6 : 2}
              value={text}
              maxLength={note ? 2000 : replyMaxLength}
              onChange={(e) => onText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  // «/narx» + Enter — birinchi topilgan tez javob, yuborilmaydi.
                  if (slash) {
                    if (slashMatches[0]) pick(slashMatches[0]);
                    return;
                  }
                  if (!blankLeft) onSubmit();
                }
                if (e.key === "Escape" && slash) onText("");
              }}
              placeholder={
                note
                  ? t("orderRequests.inbox.notePlaceholder")
                  : quickOn && items.length
                    ? t("orderRequests.inbox.replyPlaceholder")
                    : (placeholder ?? t("orderRequests.instagram.placeholder"))
              }
              className={cn(
                "min-h-0 resize-none border-0 shadow-none focus-visible:ring-0",
                note && "bg-amber-50 dark:bg-amber-500/10",
              )}
            />
          </div>
          {blankLeft || (!note && drafted != null && drafted === text) ? (
            <p className="px-1 text-xs text-muted-foreground">
              {t(blankLeft ? "orderRequests.aiDraft.fill" : "orderRequests.aiDraft.check")}
            </p>
          ) : null}
          <div className="flex items-center justify-end gap-1">
            {aiDraft && !note && !loading && !text.trim() ? (
              <Button
                size="sm"
                variant="outline"
                className="mr-auto"
                disabled={drafting}
                onClick={() => void writeDraft()}
              >
                {drafting ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <Sparkles className="size-4 text-primary" />
                )}
                {t(drafting ? "orderRequests.aiDraft.writing" : "orderRequests.aiDraft.write")}
              </Button>
            ) : null}
            {quickOn && canSaveQuick && text.trim() && !slash ? (
              <Button
                size="sm"
                variant="ghost"
                className="mr-auto text-xs text-muted-foreground"
                onClick={() => setSaveDraft(text)}
              >
                <BookmarkPlus className="size-4" />
                {t("orderRequests.inbox.quick.saveAs")}
              </Button>
            ) : null}
            <Button
              size="sm"
              onClick={onSubmit}
              disabled={!text.trim() || busy || slash || blankLeft || (!note && loading)}
            >
              <Send className="size-4" />
              {note
                ? t("orderRequests.inbox.saveNote")
                : t("orderRequests.instagram.send")}
            </Button>
          </div>
        </>
      )}
      {saveDraft != null ? (
        <QuickRepliesDialog
          draft={saveDraft}
          onClose={() => setSaveDraft(null)}
        />
      ) : null}
    </div>
  );
}
