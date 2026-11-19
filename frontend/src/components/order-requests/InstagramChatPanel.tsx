import { Fragment, useEffect, useRef, useState } from "react";
import {
  Check,
  CheckCheck,
  Image as ImageIcon,
  Lock,
  Send,
  Sparkles,
  UserRound,
} from "lucide-react";
import { toast } from "sonner";
import { InfoCallout } from "@/components/common";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useFormatDate, useTranslation } from "@/i18n";
import { businessDayKey, formatTimeOfDay } from "@/lib/format-date";
import { cn } from "@/lib/utils";
import {
  useAddOrderRequestNote,
  useAttachOrderRequestPhone,
  useInstagramAiMode,
  useInstagramThread,
  useOrderRequestNotes,
  useQuickReplies,
  useSendInstagramMessage,
  type OrderRequest,
  type OrderRequestNote,
} from "@/modules/order-requests";

/**
 * Murojaatdagi Instagram Direct suhbati: xabarlar Telegram'dagidek (mijoz
 * chapda, korxona o'ngda), kun bo'yicha ajratilgan, xabarda faqat soat.
 * Tepada kim javob beryapti (AI / operator) va bitta tugma — «AI'ni
 * to'xtatish» yoki «AI'ga qaytarish». Javob faqat Meta oynasida (mijozning
 * oxirgi xabaridan 24 soat) — yopiq bo'lsa sababi aytiladi. Raqami yo'q
 * odamga raqam shu yerda yoziladi.
 */
export function InstagramChatPanel({
  request,
  canWork,
  fill = false,
}: {
  request: OrderRequest;
  canWork: boolean;
  /**
   * «Yozishmalar» sahifasi: to'liq balandlik, suhbat orasida ichki izohlar,
   * yozish maydonida «Javob | Ichki izoh» va tez javoblar («/»).
   */
  fill?: boolean;
}) {
  const { t } = useTranslation();
  const { formatDate, locale } = useFormatDate();
  const { data: thread, isLoading } = useInstagramThread(request.id);
  const send = useSendInstagramMessage();
  const aiMode = useInstagramAiMode();
  const attachPhone = useAttachOrderRequestPhone();
  const [text, setText] = useState("");
  const [mode, setMode] = useState<"reply" | "note">("reply");
  const { data: notes } = useOrderRequestNotes(fill ? request.id : null);
  const addNote = useAddOrderRequestNote();
  const { data: quickReplies } = useQuickReplies();
  const slash = fill && mode === "reply" && text.startsWith("/");
  const slashQuery = slash ? text.slice(1).trim().toLowerCase() : "";
  const slashMatches = slash
    ? (quickReplies ?? []).filter(
        (q) =>
          !slashQuery ||
          q.title.toLowerCase().includes(slashQuery) ||
          q.text.toLowerCase().includes(slashQuery),
      )
    : [];
  const [phone, setPhone] = useState("");
  const listRef = useRef<HTMLDivElement>(null);
  const open = request.status === "pending";
  const messages = thread?.messages ?? [];
  // Ichki izohlar suhbat orasida vaqti bo'yicha (faqat «Yozishmalar»da).
  const timeline: (
    | { kind: "msg"; at: string; m: (typeof messages)[number] }
    | { kind: "note"; at: string; n: OrderRequestNote }
  )[] = [
    ...messages.map((m) => ({ kind: "msg" as const, at: m.sentAt, m })),
    ...(fill ? (notes ?? []) : []).map((n) => ({
      kind: "note" as const,
      at: n.createdAt,
      n,
    })),
  ].sort((a, b) => a.at.localeCompare(b.at));
  const count = timeline.length;
  const typing = !!thread?.aiTyping && !!thread?.aiActive;
  // Telegram'dagidek: scroll paytida tepada ko'rinib turgan kun suzib chiqadi,
  // to'xtagach bir soniyada yo'qoladi. Ro'yxatdagi ajratgich o'z joyida qoladi.
  const [floatingDay, setFloatingDay] = useState<string | null>(null);
  // Matn so'nish paytida ham qolsin — faqat ko'rinish o'chadi.
  const [floatingShown, setFloatingShown] = useState(false);
  const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const onScroll = () => {
    const el = listRef.current;
    if (!el) return;
    const top = el.scrollTop;
    const items = el.querySelectorAll<HTMLElement>("[data-day]");
    let label: string | null = null;
    for (const item of items) {
      if (item.offsetTop + item.offsetHeight > top) {
        label = item.dataset.day ?? null;
        break;
      }
    }
    setFloatingDay(label);
    setFloatingShown(!!label);
    if (hideTimer.current) clearTimeout(hideTimer.current);
    hideTimer.current = setTimeout(() => setFloatingShown(false), 1000);
  };
  useEffect(
    () => () => {
      if (hideTimer.current) clearTimeout(hideTimer.current);
    },
    [],
  );

  useEffect(() => {
    const el = listRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [count, typing]);

  const submit = async () => {
    const body = text.trim();
    if (!body) return;
    try {
      if (mode === "note") await addNote.mutateAsync({ id: request.id, text: body });
      else await send.mutateAsync({ id: request.id, text: body });
      setText("");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err));
    }
  };

  const savePhone = async () => {
    try {
      await attachPhone.mutateAsync({ id: request.id, phone });
      setPhone("");
      toast.success(t("orderRequests.instagram.phoneSaved"));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err));
    }
  };

  const switchAi = async (active: boolean) => {
    try {
      await aiMode.mutateAsync({ id: request.id, active });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err));
    }
  };

  return (
    <div
      className={cn(
        fill
          ? "flex h-full min-h-0 flex-col gap-2 p-3"
          : "grid gap-2 rounded-lg border border-border/70 bg-muted/30 p-2.5",
      )}
    >
      {open && thread?.aiAvailable ? (
        <div className="flex flex-wrap items-center gap-2 rounded-md bg-background px-2.5 py-1.5">
          {thread.aiActive ? (
            <Sparkles className="size-4 shrink-0 text-primary" />
          ) : (
            <UserRound className="size-4 shrink-0 text-muted-foreground" />
          )}
          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium">
              {thread.aiActive
                ? t("orderRequests.instagram.modeAi")
                : t("orderRequests.instagram.modeOperator")}
            </p>
            <p className="text-xs text-muted-foreground">
              {thread.aiActive
                ? t("orderRequests.instagram.aiActive")
                : t("orderRequests.instagram.modeOperatorHint")}
            </p>
          </div>
          {canWork ? (
            <Button
              size="sm"
              variant="outline"
              disabled={aiMode.isPending}
              onClick={() => void switchAi(!thread.aiActive)}
            >
              {thread.aiActive
                ? t("orderRequests.instagram.pauseAi")
                : t("orderRequests.instagram.resumeAi")}
            </Button>
          ) : null}
        </div>
      ) : null}

      <div className={cn("relative", fill && "min-h-0 flex-1")}>
        <p
          aria-hidden
          className={cn(
            "pointer-events-none absolute left-1/2 top-1 z-10 -translate-x-1/2 rounded-full bg-background/95 px-2.5 py-0.5 text-[11px] font-medium text-muted-foreground shadow-sm backdrop-blur transition-opacity duration-300",
            floatingShown ? "opacity-100" : "opacity-0",
          )}
        >
          {floatingDay}
        </p>
        <div
          ref={listRef}
          onScroll={onScroll}
          className={cn(
            "grid content-start gap-1 overflow-y-auto pr-1",
            fill ? "h-full" : "max-h-80",
          )}
        >
          {isLoading ? (
            <p className="text-xs text-muted-foreground">…</p>
          ) : count === 0 ? (
            <p className="text-xs text-muted-foreground">
              {t("orderRequests.instagram.empty")}
            </p>
          ) : (
            timeline.map((entry, i) => {
              const day = businessDayKey(entry.at);
              const newDay =
                i === 0 || businessDayKey(timeline[i - 1].at) !== day;
              const separator = newDay ? (
                <p className="my-1.5 justify-self-center rounded-full bg-background px-2.5 py-0.5 text-[11px] font-medium text-muted-foreground shadow-sm">
                  {formatDate(entry.at)}
                </p>
              ) : null;
              if (entry.kind === "note") {
                const n = entry.n;
                return (
                  <Fragment key={`n-${n.id}`}>
                    {separator}
                    <div
                      data-day={formatDate(n.createdAt)}
                      className="my-0.5 max-w-[85%] justify-self-center rounded-lg bg-amber-100 px-3 py-1.5 text-xs text-amber-900 dark:bg-amber-500/15 dark:text-amber-200"
                    >
                      <p className="mb-0.5 flex items-center gap-1 font-medium">
                        <Lock className="size-3" />
                        {t("orderRequests.inbox.noteBy", {
                          name: n.author?.fullName ?? "—",
                        })}
                        <span className="font-normal opacity-70">
                          · {formatTimeOfDay(n.createdAt, locale)}
                        </span>
                      </p>
                      <p className="whitespace-pre-wrap break-words">{n.text}</p>
                    </div>
                  </Fragment>
                );
              }
              const m = entry.m;
              const inbound = m.direction === "in";
              return (
                <Fragment key={m.id}>
                  {separator}
                  <div
                    data-day={formatDate(m.sentAt)}
                    className={cn(
                      "max-w-[80%] rounded-2xl px-3 py-1.5 text-sm",
                      inbound
                        ? "justify-self-start rounded-bl-sm bg-background shadow-sm"
                        : m.byAi
                          ? "justify-self-end rounded-br-sm bg-primary/15 text-foreground"
                          : "justify-self-end rounded-br-sm bg-primary text-primary-foreground",
                    )}
                  >
                    {m.text ? (
                      <p className="whitespace-pre-wrap break-words">
                        {m.text}
                      </p>
                    ) : null}
                    {m.attachments.map((a, k) =>
                      a.url && a.type === "image" ? (
                        <a
                          key={k}
                          href={a.url}
                          target="_blank"
                          rel="noreferrer"
                        >
                          <img
                            src={a.url}
                            alt=""
                            className="mt-1 max-h-40 rounded-lg object-cover"
                          />
                        </a>
                      ) : (
                        <p
                          key={k}
                          className="flex items-center gap-1 text-xs opacity-80"
                        >
                          <ImageIcon className="size-3.5" />
                          {t("orderRequests.instagram.attachment")}
                        </p>
                      ),
                    )}
                    <p
                      className={cn(
                        "mt-0.5 flex items-center justify-end gap-1 text-[10px]",
                        inbound || m.byAi
                          ? "text-muted-foreground"
                          : "text-primary-foreground/70",
                      )}
                    >
                      {m.byAi ? (
                        <>
                          <Sparkles className="size-3" />
                          {t("orderRequests.instagram.aiLabel")} ·
                        </>
                      ) : null}
                      {formatTimeOfDay(m.sentAt, locale)}
                      {inbound ? null : m.readAt ? (
                        <CheckCheck
                          className={cn(
                            "size-3.5",
                            m.byAi ? "text-sky-600" : "text-white",
                          )}
                          aria-label={t("orderRequests.instagram.seen")}
                        />
                      ) : (
                        <Check
                          className="size-3.5"
                          aria-label={t("orderRequests.instagram.sent")}
                        />
                      )}
                    </p>
                  </div>
                </Fragment>
              );
            })
          )}
          {typing ? (
            <div className="flex items-center gap-1.5 justify-self-end rounded-2xl rounded-br-sm bg-primary/10 px-3 py-2 text-xs text-primary">
              <Sparkles className="size-3.5" />
              {t("orderRequests.instagram.aiTyping")}
              <span className="flex gap-0.5" aria-hidden>
                {[0, 150, 300].map((d) => (
                  <span
                    key={d}
                    className="size-1 animate-bounce rounded-full bg-primary"
                    style={{ animationDelay: `${d}ms` }}
                  />
                ))}
              </span>
            </div>
          ) : null}
        </div>
      </div>

      {open && thread?.aiIssue ? (
        <InfoCallout tone="warning">
          {t(
            `orderRequests.instagram.aiIssue.${issueKey(thread.aiIssue.outcome)}`,
          )}
          {thread.aiIssue.detail ? (
            <span className="block opacity-70">{thread.aiIssue.detail}</span>
          ) : null}
        </InfoCallout>
      ) : null}

      {open && canWork && fill ? (
        <div className="relative grid gap-2 rounded-xl border border-border bg-background p-2">
          {slashMatches.length ? (
            <div className="absolute inset-x-2 bottom-full mb-1 max-h-56 overflow-y-auto rounded-lg border border-border bg-popover p-1 shadow-lg">
              {slashMatches.map((q) => (
                <button
                  key={q.id}
                  type="button"
                  onClick={() => setText(q.text)}
                  className="block w-full rounded-md px-2.5 py-1.5 text-left text-sm hover:bg-muted"
                >
                  <span className="font-medium">{q.title}</span>
                  <span className="block truncate text-xs text-muted-foreground">
                    {q.text}
                  </span>
                </button>
              ))}
            </div>
          ) : null}
          {mode === "reply" && (quickReplies ?? []).length ? (
            <div className="flex flex-wrap gap-1.5">
              {(quickReplies ?? []).slice(0, 6).map((q) => (
                <button
                  key={q.id}
                  type="button"
                  onClick={() => setText(q.text)}
                  className="rounded-full border border-border bg-muted/50 px-2.5 py-0.5 text-xs hover:bg-muted"
                >
                  {q.title}
                </button>
              ))}
            </div>
          ) : null}
          {mode === "reply" && thread && !thread.canReply ? (
            <InfoCallout tone="info">
              {t("orderRequests.instagram.windowClosed", {
                hours: thread.replyWindowHours,
              })}
            </InfoCallout>
          ) : (
            <Textarea
              rows={2}
              value={text}
              maxLength={mode === "note" ? 2000 : 900}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey && !slash) {
                  e.preventDefault();
                  void submit();
                }
              }}
              placeholder={
                mode === "note"
                  ? t("orderRequests.inbox.notePlaceholder")
                  : (quickReplies ?? []).length
                    ? t("orderRequests.inbox.replyPlaceholder")
                    : t("orderRequests.instagram.placeholder")
              }
              className={cn(
                "min-h-0 resize-none border-0 shadow-none focus-visible:ring-0",
                mode === "note" && "bg-amber-50 dark:bg-amber-500/10",
              )}
            />
          )}
          <div className="flex items-center gap-1">
            {(["reply", "note"] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setMode(m)}
                className={cn(
                  "rounded-md px-2.5 py-1 text-xs font-medium",
                  mode === m
                    ? "bg-muted text-foreground"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                {t(`orderRequests.inbox.mode.${m}`)}
              </button>
            ))}
            <span className="flex-1" />
            <Button
              size="sm"
              onClick={() => void submit()}
              disabled={
                !text.trim() ||
                send.isPending ||
                addNote.isPending ||
                (mode === "reply" && !thread?.canReply)
              }
            >
              <Send className="size-4" />
              {mode === "note"
                ? t("orderRequests.inbox.saveNote")
                : t("orderRequests.instagram.send")}
            </Button>
          </div>
        </div>
      ) : open && canWork ? (
        thread?.canReply ? (
          <div className="flex items-end gap-2">
            <Textarea
              rows={2}
              value={text}
              maxLength={900}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  void submit();
                }
              }}
              placeholder={t("orderRequests.instagram.placeholder")}
              className="min-h-0 bg-background"
            />
            <Button
              size="icon"
              onClick={() => void submit()}
              disabled={!text.trim() || send.isPending}
              aria-label={t("orderRequests.instagram.send")}
            >
              <Send className="size-4" />
            </Button>
          </div>
        ) : thread ? (
          <InfoCallout tone="info">
            {t("orderRequests.instagram.windowClosed", {
              hours: thread.replyWindowHours,
            })}
          </InfoCallout>
        ) : null
      ) : null}

      {open && canWork && !request.customer.phoneNumber ? (
        <div className="grid gap-1">
          <label className="text-xs font-medium text-muted-foreground">
            {t("orderRequests.instagram.phoneLabel")}
          </label>
          <div className="flex gap-2">
            <Input
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+998 90 123 45 67"
              className="bg-background"
            />
            <Button
              variant="outline"
              onClick={() => void savePhone()}
              disabled={
                phone.replace(/\D/g, "").length < 9 || attachPhone.isPending
              }
            >
              {t("orderRequests.instagram.phoneSave")}
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

/** AI jurnali natijasi → ekrandagi sabab kaliti. */
function issueKey(
  outcome: string,
): "limit" | "rejected" | "failed" | "skipped" {
  return outcome === "limit" || outcome === "rejected" || outcome === "skipped"
    ? outcome
    : "failed";
}
