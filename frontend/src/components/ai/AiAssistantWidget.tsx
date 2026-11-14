import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useLocation } from "react-router-dom";
import {
  Bot,
  Check,
  CircleHelp,
  History,
  Loader2,
  Maximize2,
  Mic,
  Minimize2,
  Sparkles,
  SquarePen,
  Trash2,
  X,
} from "lucide-react";
import { useTranslation } from "@/i18n";
import { getAssistantPages } from "@/modules/ai-assistant";
import {
  pushStage,
  type AssistantStageKey,
} from "@/modules/ai-assistant/ask-stages";
import { askAssistantStream } from "@/modules/ai-assistant/ask-stream";
import {
  continueFrom,
  visibleAnswer,
} from "@/modules/ai-assistant/smooth-text";
import { AssistantMessageFooter } from "./AssistantMessageFooter";
import { AssistantChartView } from "./AssistantChartView";
import { AssistantStreamingText } from "./AssistantStreamingText";
import { useAssistantVoice } from "@/modules/ai-assistant/use-assistant-voice";
import {
  useCompanyPermissions,
  useCompanyAllowedActions,
  useAttendanceEnabled,
  useBotOrderingEnabled,
  useInternalRulesEnabled,
} from "@/modules/companies";
import {
  threadTitle,
  useAssistantUiStore,
  type AssistantChatMessage,
  type AssistantThread,
} from "@/stores/assistant-ui-store";
import { useAuthStore } from "@/stores/auth-store";
import {
  getAssistantStarters,
  PROMPT_FILL_TOKEN,
} from "@/lib/assistant-examples";
import { AiAssistantHelpPanel } from "@/components/ai/AiAssistantHelpPanel";
import { AssistantMessageBody } from "@/components/ai/AssistantMessageBody";
import { AssistantActionCard } from "@/components/ai/AssistantActionCard";
import { AssistantDictationComposer } from "@/components/ai/AssistantDictationComposer";
import { MobileBottomSheet } from "@/components/common/MobileBottomSheet";
import { Button } from "@/components/ui/button";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { useHideOnScroll } from "@/hooks/useHideOnScroll";
import { cn } from "@/lib/utils";
import { appToast } from "@/lib/app-toast";

function formatThreadTime(
  ts: number,
  t: (key: string, params?: Record<string, string | number>) => string,
) {
  const mins = Math.max(0, Math.round((Date.now() - ts) / 60_000));
  if (mins < 1) return t("assistant.justNow");
  if (mins < 60) return t("assistant.minutesAgo", { n: mins });
  const hours = Math.round(mins / 60);
  if (hours < 24) return t("assistant.hoursAgo", { n: hours });
  return t("assistant.yesterday");
}

const COMPOSER_MIN_HEIGHT = 44;
const COMPOSER_MAX_HEIGHT = 120;

function syncComposerHeight(el: HTMLTextAreaElement | null) {
  if (!el) return;
  el.style.height = `${COMPOSER_MIN_HEIGHT}px`;
  const next = Math.min(
    Math.max(el.scrollHeight, COMPOSER_MIN_HEIGHT),
    COMPOSER_MAX_HEIGHT,
  );
  el.style.height = `${next}px`;
  el.style.overflowY =
    el.scrollHeight > COMPOSER_MAX_HEIGHT ? "auto" : "hidden";
}

export function AiAssistantWidget() {
  const { t, locale } = useTranslation();
  const { pathname } = useLocation();
  const isMobile = useMediaQuery("(max-width: 1023px)");
  const open = useAssistantUiStore((s) => s.open);
  const fabHidden = useHideOnScroll(isMobile && !open);
  const expanded = useAssistantUiStore((s) => s.expanded);
  const toggleExpanded = useAssistantUiStore((s) => s.toggleExpanded);
  const draftTick = useAssistantUiStore((s) => s.draftTick);
  const openChat = useAssistantUiStore((s) => s.openChat);
  const closeChat = useAssistantUiStore((s) => s.closeChat);
  const consumeDraft = useAssistantUiStore((s) => s.consumeDraft);
  const threads = useAssistantUiStore((s) => s.threads);
  const activeId = useAssistantUiStore((s) => s.activeId);
  const appendMessage = useAssistantUiStore((s) => s.appendMessage);
  const startNewThread = useAssistantUiStore((s) => s.startNewThread);
  const openThread = useAssistantUiStore((s) => s.openThread);
  const removeThread = useAssistantUiStore((s) => s.removeThread);
  const hydrateForUser = useAssistantUiStore((s) => s.hydrateForUser);
  const [input, setInput] = useState("");
  const [helpOpen, setHelpOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [threadReady, setThreadReady] = useState(() =>
    useAssistantUiStore.persist.hasHydrated(),
  );
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const pendingDraftRef = useRef<string | null>(null);
  const [asking, setAsking] = useState(false);
  /** Server haqiqatan o'tgan bosqichlar — oxirgisi hozirgisi. */
  const [stages, setStages] = useState<AssistantStageKey[]>([]);
  /** Javob matni — model yozayotgan payt, bo'lak-bo'lak. */
  const [liveText, setLiveText] = useState("");
  const liveTextRef = useRef("");
  /** Ekranda shu paytgacha ochilgan harflar (oqimdan javobga o'tish uchun). */
  const shownRef = useRef(0);
  /**
   * Hozirgina kelgan javob: oqimda ko'rsatilgan joydan davom etib ochiladi.
   * Keshdan kelgani (oqimsiz) — boshidan yumshoq paydo bo'ladi. Tarixdagilar
   * — darhol.
   */
  const [reveal, setReveal] = useState<{ id: string; from: number } | null>(
    null,
  );
  /**
   * Matni ochilib bo'lgan javob: grafik, amal, havolalar va taklif savollar
   * birdan «tushmasin» — yumshoq paydo bo'ladi.
   */
  const [tailId, setTailId] = useState<string | null>(null);
  /** Javob tugaganda odam pastda edimi — dumi chiqqach pastga suriladi. */
  const pinBottomRef = useRef(false);
  const user = useAuthStore((s) => s.user);
  const userRole = user?.role;
  const perms = useCompanyPermissions();
  const allowedActions = useCompanyAllowedActions();
  const internalRules = useInternalRulesEnabled();
  const attendance = useAttendanceEnabled();
  const orderRequests = useBotOrderingEnabled();

  const messages: AssistantChatMessage[] = useMemo(
    () => threads?.find((t) => t.id === activeId)?.messages ?? [],
    [threads, activeId],
  );
  const historyThreads: AssistantThread[] = useMemo(
    () =>
      (threads ?? [])
        .filter((t) => t.messages.length > 0)
        .sort((a, b) => b.updatedAt - a.updatedAt),
    [threads],
  );

  useEffect(() => {
    const unsub = useAssistantUiStore.persist.onFinishHydration(() => {
      setThreadReady(true);
    });
    return unsub;
  }, []);

  useEffect(() => {
    if (!threadReady || !user?.id) return;
    hydrateForUser(user.id, user.companyId);
  }, [threadReady, user?.id, user?.companyId, hydrateForUser]);

  useEffect(() => {
    if (!open) return;
    const el = listRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages, open, asking, stages, historyOpen]);

  /**
   * Javob o'sib borganda ro'yxat pastga suriladi — faqat odam pastda
   * turgan bo'lsa (yuqoriga o'qishga chiqqanini tortib tushirmaymiz).
   */
  const stickToBottom = useCallback(() => {
    const el = listRef.current;
    if (!el) return;
    if (el.scrollHeight - el.scrollTop - el.clientHeight < 120) {
      el.scrollTop = el.scrollHeight;
    }
  }, []);

  /**
   * Matn tugagach grafik, havolalar va taklif savollar qo'shiladi — ular
   * ko'rinmaydigan joyda qolardi (ekranda ko'rilgan). Odam pastda turgan
   * bo'lsa, dumi chiqqach pastga suriladi.
   */
  const finishReveal = useCallback((id: string) => {
    const el = listRef.current;
    pinBottomRef.current =
      !!el && el.scrollHeight - el.scrollTop - el.clientHeight < 120;
    setTailId(id);
    setReveal(null);
  }, []);

  useLayoutEffect(() => {
    if (reveal || !pinBottomRef.current) return;
    pinBottomRef.current = false;
    const el = listRef.current;
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
  }, [reveal]);

  const [wasOpen, setWasOpen] = useState(open);
  if (wasOpen !== open) {
    setWasOpen(open);
    if (!open) {
      setHelpOpen(false);
      setHistoryOpen(false);
    }
  }

  const starters = getAssistantStarters(userRole);

  const resizeComposer = useCallback(() => {
    syncComposerHeight(inputRef.current);
  }, []);

  useEffect(() => {
    if (!open) return;
    resizeComposer();
  }, [input, open, resizeComposer]);

  const focusDraft = (text: string) => {
    window.setTimeout(() => {
      const el = inputRef.current;
      if (!el) return;
      el.focus();
      const idx = text.indexOf(PROMPT_FILL_TOKEN);
      if (idx >= 0) {
        el.setSelectionRange(idx, idx + PROMPT_FILL_TOKEN.length);
      } else {
        el.setSelectionRange(text.length, text.length);
      }
      syncComposerHeight(el);
    }, 40);
  };

  const fillDraft = useCallback((text: string) => {
    const next = text.trim();
    if (!next) return;
    setInput(next);
    focusDraft(next);
  }, []);

  const voice = useAssistantVoice(locale, (text) => {
    fillDraft(text);
  });

  const voiceError = voice.error;
  const clearVoiceError = voice.clearError;
  useEffect(() => {
    if (!voiceError) return;
    const key =
      voiceError === "micDenied"
        ? "assistant.voice.micDenied"
        : voiceError === "tooShort"
          ? "assistant.voice.tooShort"
          : voiceError === "empty"
            ? "assistant.voice.empty"
            : "assistant.voice.failed";
    appToast.error(t(key));
    clearVoiceError();
  }, [voiceError, clearVoiceError, t]);

  useEffect(() => {
    if (helpOpen) return;
    const draft = pendingDraftRef.current;
    if (!draft) return;
    pendingDraftRef.current = null;
    fillDraft(draft);
  }, [helpOpen, fillDraft]);

  const send = async (text: string) => {
    const message = text.trim();
    if (!message || asking) return;

    const state = useAssistantUiStore.getState();
    const prior =
      state.threads?.find((t) => t.id === state.activeId)?.messages ?? [];
    const history = prior
      .filter((m) => !m.isError)
      .slice(-6)
      .map((m) => ({
        role: m.role,
        text: m.text,
        // Javobda tilga olingan buyurtma/mijozlar — «ularga…» savoli uchun.
        ...(m.links?.length
          ? { refs: m.links.slice(0, 10).map((l) => l.label.slice(0, 60)) }
          : {}),
      }));

    appendMessage({ role: "user", text: message });
    setInput("");
    setStages([]);
    setLiveText("");
    liveTextRef.current = "";
    shownRef.current = 0;
    setAsking(true);

    try {
      const res = await askAssistantStream({
        message,
        pagePath: pathname,
        locale,
        history,
        pages: getAssistantPages(userRole, t, perms, allowedActions, {
          internalRules,
          attendance,
          orderRequests,
          vehicles: true,
          logisticsMap: true,
          logisticsPages: true,
        }),
      }, {
        onStage: (stage) => setStages((list) => pushStage(list, stage)),
        onText: (delta) => {
          liveTextRef.current += delta;
          setLiveText(liveTextRef.current);
        },
        onReset: () => {
          liveTextRef.current = "";
          setLiveText("");
        },
      });
      const id = crypto.randomUUID();
      setReveal({
        id,
        from: continueFrom(
          res.answer,
          visibleAnswer(liveTextRef.current),
          shownRef.current,
        ),
      });
      appendMessage({
        id,
        role: "assistant",
        text: res.answer,
        links: res.links,
        actions: res.actions?.length ? res.actions : undefined,
        suggestions: res.suggestions?.length ? res.suggestions : undefined,
        charts: res.charts?.length ? res.charts : undefined,
        logId: res.logId ?? undefined,
      });
    } catch (err: unknown) {
      const anyErr = err as {
        response?: { data?: { message?: string | string[] } };
        message?: string;
      };
      const raw = anyErr?.response?.data?.message ?? anyErr?.message;
      const errorText = Array.isArray(raw)
        ? raw.join(", ")
        : raw || t("assistant.errorGeneric");
      appendMessage({
        role: "assistant",
        text: String(errorText),
        isError: true,
      });
    } finally {
      setAsking(false);
      setStages([]);
      setLiveText("");
      liveTextRef.current = "";
    }
  };

  useEffect(() => {
    if (!open) return;
    const draft = consumeDraft();
    if (!draft) return;
    queueMicrotask(() => void send(draft));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, draftTick]);

  const chatHeader = (
    <div className="flex items-center gap-2 border-b border-border/70 bg-muted/40 px-3 py-2.5">
      <div className="flex size-8 items-center justify-center rounded-full bg-primary/15 text-primary">
        <Bot className="size-4" />
      </div>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold leading-tight">
          {t("assistant.title")}
        </p>
        <p className="truncate text-[11px] text-muted-foreground">
          {t("assistant.subtitle")}
        </p>
      </div>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className={cn(
          "size-8 shrink-0",
          historyOpen && "bg-muted text-foreground",
        )}
        onClick={() => setHistoryOpen((v) => !v)}
        aria-label={t("assistant.history")}
        title={t("assistant.history")}
      >
        <History className="size-4" />
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="size-8 shrink-0"
        onClick={() => {
          startNewThread();
          setHistoryOpen(false);
          setInput("");
        }}
        aria-label={t("assistant.newChat")}
        title={t("assistant.newChat")}
      >
        <SquarePen className="size-4" />
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="size-8 shrink-0"
        onClick={() => setHelpOpen(true)}
        aria-label={t("assistant.help.open")}
      >
        <CircleHelp className="size-4" />
      </Button>
      {/* Telefonda panel allaqachon to'liq ekran — tugma faqat kompyuterda. */}
      {!isMobile && (
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="size-8 shrink-0"
          onClick={toggleExpanded}
          aria-label={
            expanded ? t("assistant.collapse") : t("assistant.expand")
          }
          title={expanded ? t("assistant.collapse") : t("assistant.expand")}
        >
          {expanded ? (
            <Minimize2 className="size-4" />
          ) : (
            <Maximize2 className="size-4" />
          )}
        </Button>
      )}
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="size-8 shrink-0"
        onClick={() => closeChat()}
        aria-label={t("assistant.close")}
      >
        <X className="size-4" />
      </Button>
    </div>
  );

  const chatBody = (
    <div
      ref={listRef}
      className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4"
    >
      {historyOpen ? (
        <div className="space-y-3">
          <div>
            <h3 className="text-sm font-semibold text-foreground">
              {t("assistant.history")}
            </h3>
            <p className="text-xs text-muted-foreground">
              {t("assistant.historyHint")}
            </p>
          </div>
          {historyThreads.length === 0 ? (
            <p className="rounded-xl border border-dashed border-border bg-muted/30 px-3 py-4 text-sm leading-relaxed text-muted-foreground">
              {t("assistant.historyEmpty")}
            </p>
          ) : (
            <ul className="space-y-1.5">
              {historyThreads.map((thread) => (
                <li key={thread.id}>
                  <div
                    className={cn(
                      "flex items-start gap-1 rounded-xl border px-2 py-2",
                      thread.id === activeId
                        ? "border-primary/40 bg-primary/8"
                        : "border-border/80 bg-background",
                    )}
                  >
                    <button
                      type="button"
                      className="min-w-0 flex-1 px-1 text-left"
                      onClick={() => {
                        openThread(thread.id);
                        setHistoryOpen(false);
                      }}
                    >
                      <span className="block truncate text-sm font-medium text-foreground">
                        {threadTitle(thread) || t("assistant.untitled")}
                      </span>
                      <span className="mt-0.5 block text-[11px] text-muted-foreground">
                        {formatThreadTime(thread.updatedAt, t)}
                      </span>
                    </button>
                    <button
                      type="button"
                      className="shrink-0 rounded-md p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"
                      aria-label={t("assistant.deleteChat")}
                      onClick={() => removeThread(thread.id)}
                    >
                      <Trash2 className="size-3.5" />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : (
        <>
          {messages.length === 0 && (
            <div className="space-y-3">
              <div className="rounded-xl border border-border/70 bg-muted/25 px-3 py-3">
                <p className="text-sm leading-relaxed text-foreground">
                  {t("assistant.welcome")}
                </p>
                {voice.supported && (
                  <p className="mt-2 flex items-center gap-1.5 text-xs text-muted-foreground">
                    <Mic className="size-3.5 shrink-0 text-primary" />
                    {t("assistant.voice.hint")}
                  </p>
                )}
              </div>
              <div className="flex flex-col gap-1.5">
                {starters.map((id) => {
                  const prompt = t(
                    `assistant.help.examples.${id}.ask` as "assistant.help.examples.pageHow.ask",
                  );
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => fillDraft(prompt)}
                      className="rounded-lg border border-border/80 bg-background px-2.5 py-2.5 text-left text-xs leading-snug text-foreground transition-colors hover:border-primary/30 hover:bg-muted/60 sm:py-2"
                    >
                      {prompt}
                    </button>
                  );
                })}
              </div>
              <button
                type="button"
                onClick={() => setHelpOpen(true)}
                className="w-full text-center text-xs font-medium text-primary hover:underline"
              >
                {t("assistant.help.open")}
              </button>
              {historyThreads.length > 0 && (
                <button
                  type="button"
                  onClick={() => setHistoryOpen(true)}
                  className="w-full text-center text-xs font-medium text-muted-foreground hover:text-foreground"
                >
                  {t("assistant.historyOpen")}
                </button>
              )}
            </div>
          )}

          {/*
            ChatGPT/Claude naqshi: savol — o'ngda kulrang pufak, javob —
            ramkasiz, panelning to'liq enida. Savol bilan o'z javobi orasi
            kichik, suhbat bosqichlari orasi katta — qaysi javob qaysi
            savolga tegishli ekani shundan bilinadi.
          */}
          <div className="flex flex-col">
          {messages.map((m, index) => (
            <div
              key={m.id}
              className={cn(
                "min-w-0",
                m.id === reveal?.id && reveal.from === 0 && "assistant-reveal",
                m.role === "user"
                  ? "ml-auto mt-4 max-w-[85%] whitespace-pre-wrap break-words rounded-2xl rounded-br-md bg-muted px-3.5 py-2 text-[14px] leading-[1.6] text-foreground first:mt-0"
                  : m.isError
                    ? "mt-3 rounded-2xl border border-destructive/30 bg-destructive/5 px-3.5 py-2.5 text-[14px] text-destructive"
                    : "group mt-3 w-full",
              )}
            >
              {m.role === "assistant" ? (
                <>
                  {m.id === reveal?.id ? (
                    // Matn ochilayotganda — faqat matn; grafik, amal va
                    // havolalar u tugagach (tartib: matn → grafik → amal →
                    // havolalar).
                    <AssistantStreamingText
                      text={m.text}
                      from={reveal.from}
                      onNavigate={isMobile ? closeChat : undefined}
                      onGrow={stickToBottom}
                      onDone={() => finishReveal(m.id)}
                    />
                  ) : (
                    <AssistantMessageBody
                      text={m.text}
                      links={m.links}
                      onNavigate={isMobile ? closeChat : undefined}
                      tailClassName={
                        m.id === tailId ? "assistant-reveal" : undefined
                      }
                    >
                      {m.charts?.length || m.actions?.length ? (
                        <>
                          {m.charts?.map((c, ci) => (
                            <AssistantChartView key={ci} chart={c} />
                          ))}
                          {m.actions?.map((a) => (
                            <AssistantActionCard
                              key={a.token}
                              messageId={m.id}
                              action={a}
                            />
                          ))}
                        </>
                      ) : null}
                    </AssistantMessageBody>
                  )}
                  {!m.isError && m.id !== reveal?.id && (
                    <div
                      className={cn(m.id === tailId && "assistant-reveal")}
                    >
                      <AssistantMessageFooter
                        message={m}
                        isLast={index === messages.length - 1}
                        busy={asking}
                        onAsk={(q) => void send(q)}
                      />
                    </div>
                  )}
                </>
              ) : (
                m.text
              )}
            </div>
          ))}

          {asking && liveText && (
            <div className="mt-3 w-full min-w-0">
              <AssistantStreamingText
                text={visibleAnswer(liveText)}
                live
                shownRef={shownRef}
                onNavigate={isMobile ? closeChat : undefined}
                onGrow={stickToBottom}
              />
            </div>
          )}

          {asking && !liveText && (
            <div className="mt-3 w-full text-[13px]" aria-live="polite">
              {stages.length === 0 ? (
                <p className="flex items-center gap-2 text-muted-foreground">
                  <Loader2 className="size-3.5 animate-spin text-primary" />
                  <span className="assistant-shimmer">{t("assistant.thinking")}</span>
                </p>
              ) : (
                <ol className="space-y-1.5">
                  {stages.map((key, i) => {
                    const current = i === stages.length - 1;
                    return (
                      <li
                        key={`${key}-${i}`}
                        className={cn(
                          "assistant-step flex items-center gap-2",
                          current ? "text-foreground" : "text-muted-foreground",
                        )}
                      >
                        {current ? (
                          <Loader2 className="size-3.5 shrink-0 animate-spin text-primary" />
                        ) : (
                          <Check className="size-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                        )}
                        <span className={cn(current && "assistant-shimmer")}>
                          {t(`assistant.stages.${key}` as "assistant.stages.writing")}
                        </span>
                      </li>
                    );
                  })}
                </ol>
              )}
            </div>
          )}
          </div>
        </>
      )}
    </div>
  );

  const chatComposer = (
    <AssistantDictationComposer
      inputRef={inputRef}
      value={input}
      onChange={setInput}
      onSend={() => void send(input)}
      asking={asking}
      phase={voice.phase}
      elapsedMs={voice.elapsedMs}
      levels={voice.levels}
      supported={voice.supported}
      onToggleVoice={() => void voice.toggle()}
      onCancelVoice={() => void voice.cancel()}
      minHeight={COMPOSER_MIN_HEIGHT}
      maxHeight={COMPOSER_MAX_HEIGHT}
    />
  );

  return (
    <>
      {/* Mobilda chat ochiq bo‘lsa FAB yashirin — sheet o‘zi yopiladi */}
      {!(isMobile && open) && (
        <button
          type="button"
          onClick={() => (open ? closeChat() : openChat())}
          className={cn(
            "fixed z-40 flex size-12 items-center justify-center rounded-full",
            "bg-primary text-primary-foreground shadow-lg",
            "hover:scale-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
            "bottom-[calc(6rem+env(safe-area-inset-bottom))] right-6 lg:bottom-10 lg:right-10",
            // Telefonda pastga aylantirganda yashirinadi: aks holda kartadagi
            // tugma va chiplarni yopib turardi (foydalanuvchi ko'rsatgan).
            // JOYIDA kichrayib so'nadi — pastga sirpanish (translate-y)
            // ekran pastidagi kontent ustidan «tushib ketayotgandek»
            // g'alati ko'rinardi.
            "transition-[transform,opacity] duration-150 ease-out",
            fabHidden && "pointer-events-none scale-75 opacity-0",
          )}
          aria-hidden={fabHidden || undefined}
          tabIndex={fabHidden ? -1 : undefined}
          aria-label={open ? t("assistant.close") : t("assistant.open")}
        >
          {open ? <X className="size-5" /> : <Sparkles className="size-5" />}
        </button>
      )}

      {isMobile ? (
        <MobileBottomSheet
          open={open}
          onOpenChange={(next) => (next ? openChat() : closeChat())}
          title={t("assistant.title")}
          header={chatHeader}
          footer={chatComposer}
          className="h-[min(42rem,calc(100dvh-env(safe-area-inset-top,0px)-0.75rem))] max-h-[calc(100dvh-env(safe-area-inset-top,0px)-0.75rem)]"
          bodyClassName="flex flex-col overflow-hidden p-0 pb-0"
        >
          {chatBody}
        </MobileBottomSheet>
      ) : (
        open && (
          <div
            className={cn(
              "fixed z-40 flex flex-col overflow-hidden",
              "rounded-2xl border border-border bg-card shadow-xl",
              "bottom-24 right-10",
              // Kengaytirilgan: o'ngda yuqoridan pastgacha, chap tomonda sahifa
              // ko'rinib turadi (javobdagi havolaga o'tib, chatga qaytish oson).
              expanded
                ? "top-4 w-[min(100vw-1.5rem,44rem)]"
                : "h-[min(78vh,38rem)] w-[min(100vw-1.5rem,26rem)]",
            )}
          >
            {chatHeader}
            {chatBody}
            <div className="shrink-0">{chatComposer}</div>
          </div>
        )
      )}

      <AiAssistantHelpPanel
        open={helpOpen}
        onOpenChange={setHelpOpen}
        role={userRole}
        onSelectPrompt={(text) => {
          pendingDraftRef.current = text;
          setHelpOpen(false);
        }}
      />
    </>
  );
}
