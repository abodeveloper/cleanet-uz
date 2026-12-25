import { ChatThreadLoading } from './InboxListLoading';
import { Fragment, useEffect, useRef, useState } from "react";
import {
  Check,
  CheckCheck,
  Image as ImageIcon,
  Paperclip,
  Lock,
  MessageSquareOff,
  PhoneCall,
  Send,
  Sparkles,
  UserRound,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { ChatAuthorLine } from "@/components/order-requests/ChatAuthorLine";
import { ChatComposer } from "@/components/order-requests/ChatComposer";
import { useFormatDate, useTranslation } from "@/i18n";
import { businessDayKey, formatTimeOfDay } from "@/lib/format-date";
import { toTelHref } from "@/lib/phone";
import { cn } from "@/lib/utils";
import {
  useAddOrderRequestNote,
  useAiDraft,
  useAttachOrderRequestPhone,
  useInstagramAiMode,
  useMarkOrderRequestCalling,
  useInstagramThread,
  useOrderRequestNotes,
  useSendInstagramMessage,
  type InstagramThread,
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
  onTelegram,
}: {
  request: OrderRequest;
  canWork: boolean;
  /**
   * «Yozishmalar» sahifasi: to'liq balandlik, suhbat orasida ichki izohlar,
   * yozish maydonida «Javob | Ichki izoh» va tez javoblar («/»).
   */
  fill?: boolean;
  /** Mijoz botga ulangan: Instagram yopilganda Telegram suhbatiga o'tadi. */
  onTelegram?: () => void;
}) {
  const { t } = useTranslation();
  const { formatDate, locale } = useFormatDate();
  const { data: thread, isLoading } = useInstagramThread(request.id);
  const send = useSendInstagramMessage();
  const aiMode = useInstagramAiMode();
  const draft = useAiDraft("instagram");
  const markCalling = useMarkOrderRequestCalling();
  const attachPhone = useAttachOrderRequestPhone();
  const [text, setText] = useState("");
  const writing = text.length > 0;
  // Tanlanmagan bo'lsa: yozib bo'lmaydigan suhbatda (24 soat o'tgan) maydon
  // o'zi «Ichki izoh» da ochiladi — sababi tepadagi holat qatorida.
  const [pickedMode, setMode] = useState<"reply" | "note" | null>(null);
  const { data: notes } = useOrderRequestNotes(fill ? request.id : null);
  const addNote = useAddOrderRequestNote();
  const [phone, setPhone] = useState("");
  const listRef = useRef<HTMLDivElement>(null);
  const open = request.status === "pending";
  const mode: "reply" | "note" =
    pickedMode ?? (thread && !thread.canReply ? "note" : "reply");
  const messages = thread?.messages ?? [];
  // Ichki izohlar suhbat orasida vaqti bo'yicha (faqat «Yozishmalar»da).
  const timeline: (
    | { kind: "msg"; at: string; m: (typeof messages)[number] }
    | { kind: "note"; at: string; n: OrderRequestNote }
    | { kind: "call"; at: string; by: string | null }
  )[] = [
    ...messages.map((m) => ({ kind: "msg" as const, at: m.sentAt, m })),
    ...(fill ? (notes ?? []) : []).map((n) => ({
      kind: "note" as const,
      at: n.createdAt,
      n,
    })),
    // Mijoz shu murojaat bo'yicha telefon qildi («Qo'ng'iroq keldi») —
    // Instagram yozishmasi va qo'ng'iroq bitta tarixda.
    ...(fill ? request.attemptLog : [])
      .filter((a) => a.result === "call_in")
      .map((a) => ({ kind: "call" as const, at: a.at, by: a.byName })),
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
    // Maydon balandlashganda (AI qoralamasi) ham oxirgi xabar ko'rinib tursin.
  }, [count, typing, writing]);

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
      {open && thread ? (
        <ChatStateBanner
          thread={thread}
          canWork={canWork}
          phone={request.customer.phoneNumber}
          busy={aiMode.isPending}
          onSwitchAi={(active) => void switchAi(active)}
          onTelegram={onTelegram}
          onCall={() => markCalling.mutate(request.id)}
        />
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
            <ChatThreadLoading />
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
              if (entry.kind === "call") {
                return (
                  <Fragment key={`c-${entry.at}`}>
                    {separator}
                    <p
                      data-day={formatDate(entry.at)}
                      className="my-0.5 flex items-center gap-1.5 justify-self-center rounded-full border border-border/70 bg-background px-3 py-1 text-xs text-muted-foreground"
                    >
                      <PhoneCall className="size-3.5 text-primary" />
                      {t("orderRequests.inbox.timeline.attempt.call_in", {
                        name: entry.by ?? "—",
                      })}
                      <span className="opacity-70">
                        {formatTimeOfDay(entry.at, locale)}
                      </span>
                    </p>
                  </Fragment>
                );
              }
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
                          {formatTimeOfDay(n.createdAt, locale)}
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
                    {inbound || m.byAi ? null : (
                      <ChatAuthorLine
                        author={m.sentBy}
                        fallback={t("orderRequests.instagram.fromApp")}
                      />
                    )}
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
                      ) : a.url ? (
                        // Ovoz va video ham ochilsin: AI ovozni matnga
                        // aylantirsa ham operator aslini eshita olsin.
                        <a
                          key={k}
                          href={a.url}
                          target="_blank"
                          rel="noreferrer"
                          className="flex min-h-9 items-center gap-1 text-xs underline underline-offset-2 opacity-80"
                        >
                          <Paperclip className="size-3.5" />
                          {t("orderRequests.instagram.attachment")}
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
                          {t("orderRequests.instagram.aiLabel")},{" "}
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

      {open && canWork && fill ? (
        <div className="relative">
          <ChatComposer
            mode={mode}
            onMode={setMode}
            canReply={!!thread?.canReply}
            loading={!thread}
            cannotReplyText={t("orderRequests.inbox.cannotReply.window")}
            phone={request.customer.phoneNumber}
            text={text}
            onText={setText}
            onSubmit={() => void submit()}
            busy={send.isPending || addNote.isPending}
            aiDraft={
              thread?.canReply && thread.aiAvailable && !thread.aiActive
                ? () => draft.mutateAsync(request.id)
                : undefined
            }
            quick={{
              name: request.customer.unknown ? null : request.customer.fullName || null,
              lastCustomerText:
                [...messages].reverse().find((m) => m.direction === "in")?.text ?? null,
            }}
            replyMaxLength={900}
          />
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
): "limit" | "rejected" | "failed" | "skipped" | "unanswered" {
  return outcome === "limit" ||
    outcome === "rejected" ||
    outcome === "skipped" ||
    outcome === "unanswered"
    ? outcome
    : "failed";
}

/**
 * Suhbat hozir QANDAY holatda — BITTA qator (2026-11-20, foydalanuvchi
 * «UI/UX to'g'ri yechim berilmagan» degan): ilgari bitta holat to'rt joyda
 * to'rt xil gapirardi (tepada «siz javob yozsangiz…», yozishma ostida «siz
 * javob bering», o'ngda «javobni siz yozasiz», yozish maydonida «24 soat
 * o'tdi»), haqiqat — yozib bo'lmaydi — eng pastda edi. Ustuvorlik: yozib
 * bo'lmaydi → AI javob bermayapti → AI gaplashyapti → operator. Har holatda
 * o'zining bitta amali.
 */
function ChatStateBanner({
  thread,
  canWork,
  phone,
  busy,
  onSwitchAi,
  onCall,
  onTelegram,
}: {
  thread: InstagramThread;
  canWork: boolean;
  phone: string | null | undefined;
  busy: boolean;
  onSwitchAi: (active: boolean) => void;
  onCall: () => void;
  onTelegram?: () => void;
}) {
  const { t } = useTranslation();
  const tel = toTelHref(phone);
  if (!thread.canReply) {
    return (
      <div className="flex flex-wrap items-center gap-2.5 rounded-lg border border-amber-300/70 bg-amber-50 px-3 py-2 dark:border-amber-500/30 dark:bg-amber-500/10">
        <MessageSquareOff className="size-4 shrink-0 text-amber-700 dark:text-amber-400" />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium">{t("orderRequests.instagram.banner.closed")}</p>
          <p className="text-xs text-muted-foreground">
            {t(
              onTelegram
                ? "orderRequests.instagram.banner.closedTelegram"
                : tel
                ? "orderRequests.instagram.banner.closedCall"
                : "orderRequests.instagram.banner.closedNoPhone",
              { hours: thread.replyWindowHours },
            )}
          </p>
        </div>
        {/* Ikki tugma o'z qatorida: yonma-yon qolsa matn so'zma-so'z sinardi. */}
        <div className={cn("flex flex-wrap gap-2", onTelegram && "w-full")}>
        {canWork && onTelegram ? (
          <Button size="sm" onClick={onTelegram}>
            <Send className="size-4" />
            {t("orderRequests.instagram.banner.writeTelegram")}
          </Button>
        ) : null}
        {canWork && tel ? (
          <Button size="sm" variant={onTelegram ? "outline" : "default"} asChild>
            <a href={tel} onClick={onCall}>
              <PhoneCall className="size-4" />
              {t("orderRequests.actions.call")}
            </a>
          </Button>
        ) : null}
        </div>
      </div>
    );
  }
  if (!thread.aiAvailable) return null;
  const issue = thread.aiActive && thread.aiIssue;
  return (
    <div
      className={cn(
        "flex flex-wrap items-center gap-2.5 rounded-lg px-3 py-2",
        issue
          ? "border border-amber-300/70 bg-amber-50 dark:border-amber-500/30 dark:bg-amber-500/10"
          : "bg-background",
      )}
    >
      {thread.aiActive ? (
        <Sparkles
          className={cn(
            "size-4 shrink-0",
            issue ? "text-amber-700 dark:text-amber-400" : "text-primary",
          )}
        />
      ) : (
        <UserRound className="size-4 shrink-0 text-muted-foreground" />
      )}
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium">
          {thread.aiActive
            ? issue
              ? t("orderRequests.instagram.modeAiSilent")
              : t("orderRequests.instagram.modeAi")
            : t("orderRequests.instagram.modeOperator")}
        </p>
        {/* Telefonda joy yozishmaga; muammo sababi esa doim ko'rinadi. */}
        <p className={cn("text-xs text-muted-foreground", !issue && "hidden sm:block")}>
          {issue
            ? t(`orderRequests.instagram.aiIssue.${issueKey(issue.outcome)}`)
            : thread.aiActive
              ? t("orderRequests.instagram.aiActive")
              : t("orderRequests.instagram.modeOperatorHint")}
          {issue && issue.detail ? (
            <span className="block opacity-70">{issue.detail}</span>
          ) : null}
        </p>
      </div>
      {canWork ? (
        <Button size="sm" variant="outline" disabled={busy} onClick={() => onSwitchAi(!thread.aiActive)}>
          {thread.aiActive
            ? t("orderRequests.instagram.pauseAi")
            : t("orderRequests.instagram.resumeAi")}
        </Button>
      ) : null}
    </div>
  );
}
