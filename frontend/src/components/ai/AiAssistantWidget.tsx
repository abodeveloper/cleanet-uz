import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useLocation, useNavigate } from "react-router-dom";
import {
  ArrowDown,
  ArrowUpRight,
  Gauge,
  CircleHelp,
  Ellipsis,
  History,
  Maximize2,
  Mic,
  Minimize2,
  PanelLeft,
  Sparkles,
  SquareArrowOutUpRight,
  SquarePen,
  X,
} from "lucide-react";
import { useTranslation } from "@/i18n";
import { getAssistantPages } from "@/modules/ai-assistant";
import {
  pushStage,
} from "@/modules/ai-assistant/ask-stages";
import { askAssistantStream } from "@/modules/ai-assistant/ask-stream";
import {
  liveRichUi,
  visibleAnswer,
} from "@/modules/ai-assistant/smooth-text";
import { AssistantLimitNotice } from "./AssistantLimitNotice";
import { HintTooltip } from "@/components/common";
import { AssistantAnswer, type LiveAnswer } from "./AssistantAnswer";
import { prefetchRichUi } from "./rich-ui/load-rich-ui";
import { useStickToBottom } from "./use-stick-to-bottom";
import { AssistantErrorNotice } from "./AssistantErrorNotice";
import {
  classifyAskError,
  quotaHint,
  type AskLimitInfo,
} from "@/modules/ai-assistant/ask-error";
import { useAssistantQuota } from "@/modules/ai-assistant/use-assistant-quota";
import { useAssistantVoice } from "@/modules/ai-assistant/use-assistant-voice";
import {
  useCompanyPermissions,
  useCompanyAllowedActions,
  useAttendanceEnabled,
  useOrderRequestsEnabled,
  useTelephonyEnabled,
  useInternalRulesEnabled,
} from "@/modules/companies";
import {
  threadHasContent,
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
import { AssistantTalkBar } from "@/components/ai/AssistantTalkBar";
import { AssistantTalkStage } from "@/components/ai/AssistantTalkStage";
import { AssistantTalkStart, TalkStartButton } from "@/components/ai/AssistantTalkStart";
import { AssistantTalkPill } from "@/components/ai/AssistantTalkPill";
import {
  TALK_STATUS_KEY,
  useTalkStatus,
} from "@/modules/ai-assistant/talk/use-talk-status";
import { historyOf } from "@/modules/ai-assistant/ask-history";
import { savedTtsVoice } from "@/modules/ai-assistant/tts-voice";
import {
  bindTalkChat,
  useAssistantTalkStore,
  type TalkAnswer,
} from "@/stores/assistant-talk-store";
import { AssistantDictationComposer } from "@/components/ai/AssistantDictationComposer";
import { MobileBottomSheet } from "@/components/common/MobileBottomSheet";
import { Button } from "@/components/ui/button";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { useAssistantDock } from "./use-assistant-dock";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import { appToast } from "@/lib/app-toast";
import { toast } from "sonner";
import { AssistantHistoryPanel } from "./AssistantHistoryPanel";
import { AssistantUserMessage } from "./AssistantUserMessage";
import { threadsApi } from "@/modules/ai-assistant/threads-api";
import { useAssistantThreadSync } from "@/modules/ai-assistant/use-thread-sync";

/** Vaqt — javob tayyorlanish davomiyligi uchun (hodisa ichida chaqiriladi). */
const nowMs = () => Date.now();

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

type WidgetMode = "floating" | "page";

/**
 * AI yordamchi — ikki ko'rinish, BITTA chat mantiqi: `floating` — har
 * sahifadagi yon panel (tez savol), `page` — `/assistant` sahifasi
 * (chapda suhbatlar, o'rtada keng chat; uzun tahlil va jadval uchun).
 */
export function AiAssistantWidget({ mode = "floating" }: { mode?: WidgetMode }) {
  const isPage = mode === "page";
  const navigate = useNavigate();
  const { t, locale } = useTranslation();
  const { pathname } = useLocation();
  const isMobile = useMediaQuery("(max-width: 1023px)");
  const panelOpen = useAssistantUiStore((s) => s.open);
  const dock = useAssistantDock();
  /** Sahifada chat doim ochiq. */
  const open = isPage || panelOpen;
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
  const removeMessages = useAssistantUiStore((s) => s.removeMessages);
  const truncateFrom = useAssistantUiStore((s) => s.truncateFrom);
  const hydrateForUser = useAssistantUiStore((s) => s.hydrateForUser);
  const [input, setInput] = useState("");
  const [helpOpen, setHelpOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  // Bildirishnomadagi «Eslatmalar» — panel ro'yxat bilan ochilsin (render
  // paytidagi moslash: effektsiz, React tavsiyasi).
  const alertsTick = useAssistantUiStore((s) => s.alertsTick);
  const [seenAlertsTick, setSeenAlertsTick] = useState(alertsTick);
  if (alertsTick !== seenAlertsTick) {
    setSeenAlertsTick(alertsTick);
    setHistoryOpen(true);
  }
  const [threadReady, setThreadReady] = useState(() =>
    useAssistantUiStore.persist.hasHydrated(),
  );
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const pendingDraftRef = useRef<string | null>(null);
  const [asking, setAsking] = useState(false);
  /**
   * Tayyorlanayotgan javob. `id` savol yuborilganda beriladi va javob shu id
   * bilan suhbatda qoladi — ekranda bitta element, almashish yo'q.
   */
  const [live, setLive] = useState<
    (LiveAnswer & { id: string; threadId: string | null }) | null
  >(null);
  const user = useAuthStore((s) => s.user);
  const userRole = user?.role;
  const perms = useCompanyPermissions();
  const allowedActions = useCompanyAllowedActions();
  const internalRules = useInternalRulesEnabled();
  const attendance = useAttendanceEnabled();
  const orderRequests = useOrderRequestsEnabled();
  const telephony = useTelephonyEnabled();

  const messages: AssistantChatMessage[] = useMemo(
    () => threads?.find((t) => t.id === activeId)?.messages ?? [],
    [threads, activeId],
  );
  const historyThreads: AssistantThread[] = useMemo(
    () =>
      (threads ?? [])
        .filter(threadHasContent)
        .sort((a, b) => b.updatedAt - a.updatedAt),
    [threads],
  );
  const { loadThread } = useAssistantThreadSync(open && threadReady);
  const { quota, refresh: refreshQuota } = useAssistantQuota(open);
  const hint = quota ? quotaHint(quota) : null;
  /** Tugagan — yuborishdan OLDIN aytiladi (server baribir rad etardi). */
  const blockInfo: AskLimitInfo | null =
    quota?.block != null
      ? {
          reason: quota.block,
          limit: quota.dailyLimit,
          used: quota.usedToday,
          scope: quota.scope,
          isOwner: quota.isOwner,
        }
      : null;
  const [openingId, setOpeningId] = useState<string | null>(null);
  const renameThread = useAssistantUiStore((s) => s.renameThread);
  const restoreThread = useAssistantUiStore((s) => s.restoreThread);

  // Faol suhbat xabarlari brauzerda yo'q (boshqa qurilmada yozilgan yoki
  // o'chirilgandan keyin unga o'tildi) — serverdan.
  const activeUnloaded =
    (threads ?? []).find((x) => x.id === activeId)?.loaded === false;
  useEffect(() => {
    if (!open || !activeUnloaded || !activeId) return;
    loadThread(activeId).catch(() => undefined);
  }, [open, activeUnloaded, activeId, loadThread]);

  /** Ro'yxatdan ochish: xabarlari brauzerda bo'lmasa — serverdan. */
  const openFromHistory = async (id: string) => {
    const thread = (threads ?? []).find((x) => x.id === id);
    if (thread?.loaded === false) {
      setOpeningId(id);
      try {
        await loadThread(id);
      } catch {
        appToast.error(t("assistant.loadFailed"));
        return;
      } finally {
        setOpeningId(null);
      }
    }
    openThread(id);
    setHistoryOpen(false);
  };

  const renameFromHistory = (thread: AssistantThread, title: string | null) => {
    renameThread(thread.id, title);
    threadsApi.rename(thread.id, title).catch(() => {
      renameThread(thread.id, thread.title ?? null);
      appToast.error(t("assistant.errorGeneric"));
    });
  };

  /** O'chirish — darhol, lekin toast'da «Qaytarish» (server 24 soat saqlaydi). */
  const deleteFromHistory = (thread: AssistantThread) => {
    removeThread(thread.id);
    void threadsApi.remove(thread.id).catch(() => undefined);
    toast(t("assistant.deleted"), {
      action: {
        label: t("assistant.undo"),
        onClick: () => {
          restoreThread(thread);
          void threadsApi.restore(thread.id).catch(() => undefined);
        },
      },
    });
  };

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

  const chatShown = open && messages.length > 0 && !historyOpen;
  const { listRef, contentRef, onScroll, away, jump, pin, toTop } =
    useStickToBottom(chatShown);
  // Suhbat ochilganda — oxiridan; bo'sh suhbat va ro'yxat — BOSHIDAN: telefonda
  // pastga surilib, salomlashuv sarlavha ostida kesilib qolardi (2026-12-19).
  useLayoutEffect(() => {
    if (chatShown) jump();
    else toTop();
  }, [chatShown, activeId, jump, toTop]);

  const [wasOpen, setWasOpen] = useState(open);
  if (wasOpen !== open) {
    setWasOpen(open);
    if (!open) {
      setHelpOpen(false);
      setHistoryOpen(false);
    }
  }

  // Oynada birinchi savol — ochiq turgan sahifa haqida: sahifalardagi
  // «Sahifa haqida» tugmasi o'rniga (egasi, 2026-12-20).
  const roleStarters = getAssistantStarters(userRole);
  const starters = isPage
    ? roleStarters
    : (["pageHow", ...roleStarters.filter((id) => id !== "pageHow")] as const);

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

  const stopRef = useRef<AbortController | null>(null);
  /** Ketayotgan savol — ovozli suhbatdagi yangisi uni to'xtatib, kutadi. */
  const inflight = useRef<Promise<unknown> | null>(null);
  const send = async (
    text: string,
    byVoice = false,
  ): Promise<TalkAnswer | undefined> => {
    const message = text.trim();
    if (!message || (asking && !byVoice)) return;
    // HAR savol shu yerda belgilanadi: tugma bilan ketgani ustiga ovozdagisi
    // tushsa, avvalgisi to'xtatiladi — ikki javob bir-birining holatini buzmasin.
    const job = deliver(message);
    inflight.current = job;
    try {
      return await job;
    } finally {
      if (inflight.current === job) inflight.current = null;
    }
  };
  const deliver = async (message: string): Promise<TalkAnswer> => {

    const state = useAssistantUiStore.getState();
    const prior =
      state.threads?.find((t) => t.id === state.activeId)?.messages ?? [];
    const history = historyOf(prior);

    appendMessage({ role: "user", text: message });
    setInput("");
    pin();
    const id = crypto.randomUUID();
    const threadId = useAssistantUiStore.getState().activeId;
    const startedAt = nowMs();
    const stop = new AbortController();
    stopRef.current = stop;
    let current: LiveAnswer = { raw: "", stages: [], startedAt };
    const update = (patch: Partial<LiveAnswer>) => {
      current = { ...current, ...patch };
      setLive({ ...current, id, threadId });
    };
    update({});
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
          telephony,
          vehicles: true,
          logisticsMap: true,
          logisticsPages: true,
        }),
      }, {
        onStage: (stage) => {
          update({ stages: pushStage(current.stages, stage) });
          // Ma'lumot olinyapti — javobda grafik yoki jadval bo'ladi.
          if (stage.stage === "data") void prefetchRichUi();
        },
        // Model ba'zan bo'sh qatordan boshlaydi — yakuniy matnda u yo'q.
        onText: (delta) =>
          update({ raw: (current.raw + delta).trimStart() }),
        onUi: (ui) => update({ ui }),
        onReset: () => update({ raw: "", ui: undefined }),
      }, stop.signal);
      appendMessage({
        id,
        role: "assistant",
        text: res.answer,
        links: res.links,
        actions: res.actions?.length ? res.actions : undefined,
        suggestions: res.suggestions?.length ? res.suggestions : undefined,
        charts: res.charts?.length ? res.charts : undefined,
        ui: res.ui || undefined,
        uiAt: res.ui ? res.uiAt : undefined,
        logId: res.logId ?? undefined,
        meta: { stages: current.stages, ms: nowMs() - startedAt },
      }, threadId ?? undefined);
      return {
        ok: true,
        text: res.answer,
        card: !!res.actions?.length,
        visual: !!res.ui,
      };
    } catch (err: unknown) {
      const anyErr = err as {
        response?: {
          status?: number;
          data?: { message?: string | string[]; code?: string };
        };
        message?: string;
      };
      const raw = anyErr?.response?.data?.message ?? anyErr?.message;
      const errorText = Array.isArray(raw) ? raw.join(", ") : raw || "";
      const view = classifyAskError({
        status: anyErr?.response?.status,
        code: anyErr?.response?.data?.code,
        message: errorText,
        details: anyErr?.response?.data as Record<string, unknown> | undefined,
      });
      if (view === "stopped") {
        // Ko'rsatilgan qism saqlanadi (ChatGPT kabi); hech narsa kelmagan
        // bo'lsa — savolning o'zi qoladi.
        const partial = visibleAnswer(current.raw).trim();
        appendMessage({
          id,
          role: "assistant",
          text: partial,
          stopped: true,
          // Ekranda chizilgan blok (tekshirilgan) ham qoladi.
          ...(current.ui
            ? { ui: current.ui, uiAt: liveRichUi(current.raw)?.at }
            : {}),
        }, threadId ?? undefined);
        return { ok: false, error: "stopped_by_person" };
      } else {
        appendMessage({
          id,
          role: "assistant",
          text: errorText || t("assistant.errorGeneric"),
          isError: true,
          error: view,
          retryText: message,
        }, threadId ?? undefined);
        return { ok: false, error: errorText || "failed" };
      }
    } finally {
      refreshQuota();
      stopRef.current = null;
      setAsking(false);
      setLive(null);
    }
  };

  // ── Ovozli suhbat ──────────────────────────────────────────────────────
  const queryClient = useQueryClient();
  const talking = useAssistantTalkStore((s) => s.status !== "off");
  const talkStage = useAssistantTalkStore(
    (s) => s.status !== "off" && s.view === "stage",
  );
  const talkSince = useAssistantTalkStore((s) => s.sinceId);
  const talkEnded = useAssistantTalkStore((s) => s.ended);
  const talkStatus = useTalkStatus(open);

  /** Ovozda berilgan savol — yozma savol bilan BIR yo'ldan ketadi. */
  const askByVoice = async (question: string): Promise<TalkAnswer> => {
    // Odam gapini bo'lib yangi savol berdi — eskisining javobi kerak emas.
    if (inflight.current) {
      stopRef.current?.abort();
      await inflight.current.catch(() => undefined);
    }
    return (
      (await send(question.slice(0, 1000), true)) ?? {
        ok: false,
        error: "empty_question",
      }
    );
  };
  const noteFromTalk = (question: string, reply: string) => {
    appendMessage({ role: "user", text: question });
    appendMessage({ role: "assistant", text: reply });
  };
  const talkChat = useRef({ askByVoice, noteFromTalk });
  useLayoutEffect(() => {
    talkChat.current = { askByVoice, noteFromTalk };
  });
  useEffect(
    () =>
      bindTalkChat({
        ask: (q) => talkChat.current.askByVoice(q),
        note: (q, a) => talkChat.current.noteFromTalk(q, a),
      }),
    [],
  );

  const startTalk = async () => {
    if (talkStatus && talkStatus.secondsLeft <= 0) {
      appToast.error(t("aiErrors.TALK_LIMIT"));
      return;
    }
    const error = await useAssistantTalkStore.getState().start({
      locale,
      voice: savedTtsVoice() ?? undefined,
      sinceId: messages.at(-1)?.id ?? null,
      history: historyOf(messages).map((m) => ({
        ...m,
        text: m.text.slice(0, 2000),
      })),
    });
    if (!error) return;
    if (error === "micDenied") appToast.error(t("assistant.voice.micDenied"));
    else if (error === "failed") appToast.error(t("assistant.talk.failed"));
    // Juda tez-tez bosilgan — inglizcha texnik matn ko'rinmasin.
    else if (/throttl/i.test(error.message)) appToast.error(t("aiErrors.TALK_UNAVAILABLE"));
    else appToast.error(error.message);
  };

  // Suhbat tugadi: sababi aytiladi (odam o'zi tugatgan bo'lsa — yo'q), qolgan
  // daqiqa yangilanadi.
  const seenEnd = useRef(talkEnded?.at);
  useEffect(() => {
    if (!talkEnded || seenEnd.current === talkEnded.at) return;
    seenEnd.current = talkEnded.at;
    void queryClient.invalidateQueries({ queryKey: TALK_STATUS_KEY });
    if (talkEnded.why !== "user")
      toast.info(t(`assistant.talk.end.${talkEnded.why}`));
  }, [talkEnded, queryClient, t]);

  /** Vizual blokdagi tugma (OpenUI `@ToAssistant`) — oddiy savol bo'lib ketadi. */
  const askFromBlock = (text: string) => {
    if (blockInfo) return;
    void send(text);
  };

  /** Javobni qayta yaratish: javob va savol kesiladi, savol qayta yuboriladi. */
  const regenerate = (answer: AssistantChatMessage) => {
    const at = messages.findIndex((m) => m.id === answer.id);
    const question = messages[at - 1];
    if (question?.role !== "user" || asking) return;
    truncateFrom(question.id);
    void send(question.text);
  };

  /** Savolni tahrirlash: shu savoldan keyingi suhbat o'chadi, yangisi yuboriladi. */
  const editQuestion = (question: AssistantChatMessage, text: string) => {
    if (asking) return;
    truncateFrom(question.id);
    void send(text);
  };

  // Javoblar `memo` — oqimning har bo'lagida eski javob va grafiklar qayta
  // chizilmasin, shuning uchun ularga beriladigan amallar o'zgarmas.
  const answerActions = useRef({ askFromBlock, regenerate });
  useLayoutEffect(() => {
    answerActions.current = { askFromBlock, regenerate };
  });
  const onAnswerAsk = useCallback(
    (text: string) => answerActions.current.askFromBlock(text),
    [],
  );
  const onAnswerRegenerate = useCallback(
    (answer: AssistantChatMessage) => answerActions.current.regenerate(answer),
    [],
  );
  const onAnswerNavigate = isMobile ? closeChat : undefined;

  /** Suhbat qatorlari — oxirida tayyorlanayotgan javob (o'z suhbatida). */
  const rows: AssistantChatMessage[] =
    live && live.threadId === activeId && !messages.some((m) => m.id === live.id)
      ? [...messages, { id: live.id, role: "assistant", text: "" }]
      : messages;

  /** Xato javob va uning savoli olib tashlanib, savol qayta yuboriladi. */
  const retry = (error: AssistantChatMessage) => {
    const at = messages.findIndex((m) => m.id === error.id);
    const question = messages[at - 1];
    removeMessages(
      question?.role === "user" ? [error.id, question.id] : [error.id],
    );
    if (error.retryText) void send(error.retryText);
  };

  useEffect(() => {
    if (!open) return;
    const draft = consumeDraft();
    if (!draft) return;
    queueMicrotask(() => void send(draft));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, draftTick]);

  // Ko'p ishlatiladigani tashqarida, qolgani «⋯» ichida: olti ikonka yonma-yon
  // turganda nom kesilib, qaysi biri nima ekani bilinmasdi (2026-12-18).
  /** Bo'sh chatda suhbat taklifi — faqat yoqilgan korxonada. */
  const talkIntro =
    !!talkStatus?.ready && !talking && messages.length === 0 && !historyOpen;
  /** Mint fon: sarlavha va yozish maydoni ham shu fonda turadi. */
  const introSurface =
    talkIntro && "talk-surface [&_form]:bg-transparent [&_.talk-clear]:border-transparent";

  /** Shu suhbatda berilgan oxirgi javob; yangi savol ketgan bo'lsa — hali yo'q. */
  const lastMessage = messages.at(-1);
  const talkAnswer =
    lastMessage?.role === "assistant" &&
    lastMessage.id !== talkSince &&
    // Yordamchisiz aytilgan gap («Qaysi mijozga?») yozuvda allaqachon turibdi.
    (lastMessage.meta || lastMessage.isError)
      ? lastMessage
      : null;
  const talkScreen = (
    <AssistantTalkStage
      answer={talkAnswer}
      onAsk={onAnswerAsk}
      onNavigate={onAnswerNavigate}
      onClose={isPage ? undefined : closeChat}
    />
  );

  const chatHeader = (
    <div className="talk-clear flex h-13 items-center gap-1 border-b border-border pl-4 pr-2">
      <Sparkles className="size-4 shrink-0 text-primary" aria-hidden />
      <p className="ml-1 min-w-0 flex-1 truncate text-sm font-semibold">
        {t("assistant.title")}
      </p>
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
        className={cn(
          "size-8 shrink-0",
          historyOpen && "bg-muted text-foreground",
        )}
        onClick={() => setHistoryOpen((v) => !v)}
        aria-label={t("assistant.history")}
        aria-pressed={historyOpen}
        title={t("assistant.history")}
      >
        <History className="size-4" />
      </Button>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="size-8 shrink-0"
            aria-label={t("assistant.more")}
            title={t("assistant.more")}
          >
            <Ellipsis className="size-4" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-56">
          <DropdownMenuItem onSelect={() => setHelpOpen(true)}>
            <CircleHelp />
            {t("assistant.help.open")}
          </DropdownMenuItem>
          <DropdownMenuItem
            disabled={asking}
            onSelect={() => {
              closeChat();
              navigate("/assistant");
            }}
          >
            <SquareArrowOutUpRight />
            {t("assistant.openPage")}
          </DropdownMenuItem>
          {/* Telefonda panel allaqachon to'liq ekran. */}
          {!isMobile && (
            <DropdownMenuItem onSelect={toggleExpanded}>
              {expanded ? <Minimize2 /> : <Maximize2 />}
              {expanded ? t("assistant.collapse") : t("assistant.expand")}
            </DropdownMenuItem>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="size-8 shrink-0"
        onClick={() => closeChat()}
        aria-label={t("assistant.close")}
        title={t("assistant.close")}
      >
        <X className="size-4" />
      </Button>
    </div>
  );

  const chatBody = (
    <div
      ref={listRef}
      onScroll={onScroll}
      className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4 [scrollbar-gutter:stable]"
    >
      {/* Sahifada matn keng ekranga yoyilmaydi — o'qiladigan eni (ChatGPT kabi). */}
      <div
        ref={contentRef}
        className={cn(
          isPage && "mx-auto w-full max-w-3xl",
          messages.length === 0 && !historyOpen && "h-full",
        )}
      >
      {historyOpen ? (
        <AssistantHistoryPanel
          threads={threads ?? []}
          activeId={activeId}
          openingId={openingId}
          onOpen={(id) => void openFromHistory(id)}
          onRename={renameFromHistory}
          onDelete={deleteFromHistory}
        />
      ) : (
        <>
          {messages.length === 0 && (
            <div className="flex min-h-full flex-col justify-center gap-6 py-4">
              {talkIntro ? (
                <AssistantTalkStart
                  prompts={starters.slice(0, 3).map((id) =>
                    t(
                      `assistant.help.examples.${id}.ask` as "assistant.help.examples.pageHow.ask",
                    ),
                  )}
                  onPick={fillDraft}
                />
              ) : (
              <>
              <div className="flex flex-col items-center text-center">
                <span className="flex size-11 items-center justify-center rounded-lg bg-primary/12 text-primary">
                  <Sparkles className="size-5" />
                </span>
                <p className="mt-3 text-base font-semibold text-foreground">
                  {t("assistant.emptyTitle")}
                </p>
                <p className="mt-1 max-w-md text-sm leading-relaxed text-muted-foreground">
                  {t("assistant.welcome")}
                </p>
              </div>
              <div className="flex flex-col gap-2">
                {starters.map((id) => {
                  const prompt = t(
                    `assistant.help.examples.${id}.ask` as "assistant.help.examples.pageHow.ask",
                  );
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => fillDraft(prompt)}
                      className="group/starter flex items-center gap-3 rounded-md border border-border bg-card px-3 py-2.5 text-left text-sm leading-snug text-foreground transition-colors hover:bg-muted/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <span className="min-w-0 flex-1">{prompt}</span>
                      <ArrowUpRight className="size-4 shrink-0 text-muted-foreground group-hover/starter:text-foreground" />
                    </button>
                  );
                })}
              </div>
              </>
              )}
              <div className="flex flex-wrap items-center justify-center gap-1">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setHelpOpen(true)}
                >
                  <CircleHelp />
                  {t("assistant.help.open")}
                </Button>
                {historyThreads.length > 0 && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => setHistoryOpen(true)}
                    // Sahifada kompyuterda suhbatlar chap ustunda turibdi.
                    className={cn(isPage && "lg:hidden")}
                  >
                    <History />
                    {t("assistant.historyOpen")}
                  </Button>
                )}
              </div>
              {voice.supported && !talkIntro && (
                <p className="flex items-center justify-center gap-1.5 text-center text-xs text-muted-foreground">
                  <Mic className="size-3.5 shrink-0" />
                  {t("assistant.voice.hint")}
                </p>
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
          {rows.map((m, index) => (
            <div
              key={m.id}
              className={cn(
                "min-w-0",
                m.role === "user"
                  ? "mt-4 flex justify-end first:mt-0"
                  : m.isError
                    ? "mt-3 w-full"
                    : "group mt-3 w-full",
              )}
            >
              {m.role === "assistant" && m.isError ? (
                <AssistantErrorNotice
                  error={m.error}
                  text={m.text}
                  onNavigate={isMobile ? closeChat : undefined}
                  limitLifted={m.error?.kind === "limit" && !blockInfo}
                  limitShownBelow={m.error?.kind === "limit" && !!blockInfo}
                  onRetry={
                    index === messages.length - 1 &&
                    m.retryText &&
                    // Chegara xatosi ham — agar chegara endi to'smasa (oshirildi
                    // yoki kun almashdi): savolni qayta yuborish mumkin.
                    (m.error?.retryable || m.error?.kind === "limit") &&
                    !asking &&
                    !blockInfo
                      ? () => retry(m)
                      : undefined
                  }
                />
              ) : m.role === "assistant" ? (
                <AssistantAnswer
                  message={m}
                  live={live && m.id === live.id && m !== messages[index] ? live : undefined}
                  isLast={index === rows.length - 1}
                  // Chegara tugagan — savol yuboradigan tugmalar ham o'chiq.
                  busy={asking || !!blockInfo}
                  onAsk={onAnswerAsk}
                  onNavigate={onAnswerNavigate}
                  onRegenerate={
                    index === rows.length - 1 &&
                    rows[index - 1]?.role === "user"
                      ? onAnswerRegenerate
                      : undefined
                  }
                />
              ) : (
                <AssistantUserMessage
                  text={m.text}
                  busy={asking || !!blockInfo}
                  onEdit={(text) => editQuestion(m, text)}
                />
              )}
            </div>
          ))}

          </div>
        </>
      )}
      </div>
    </div>
  );

  /**
   * Ro'yxat + «Pastga» tugmasi (ChatGPT kabi): odam yuqoriga chiqib o'qisa,
   * pastki qismga bir bosishda qaytadi.
   */
  const chatArea = (
    <div className="relative flex min-h-0 flex-1 flex-col">
      {chatBody}
      {away && !historyOpen && (
        <button
          type="button"
          onClick={pin}
          aria-label={t("assistant.scrollDown")}
          className="absolute bottom-3 left-1/2 flex size-8 -translate-x-1/2 items-center justify-center rounded-md border border-border bg-card text-foreground shadow-md transition-colors hover:bg-muted"
        >
          <ArrowDown className="size-4" />
        </button>
      )}
    </div>
  );


  const chatComposer = talking ? (
    <AssistantTalkBar />
  ) : (
    <>
    {talkIntro && (
      <TalkStartButton
        onStart={() => void startTalk()}
        disabled={!!blockInfo}
      />
    )}
    <AssistantDictationComposer
      onTalk={talkStatus?.ready && !talkIntro ? () => void startTalk() : undefined}
      inputRef={inputRef}
      value={input}
      onChange={setInput}
      onSend={() => void send(input)}
      asking={asking}
      onStop={() => stopRef.current?.abort()}
      embedded={isPage}
      blocked={!!blockInfo}
      notice={
        blockInfo ? (
          <AssistantLimitNotice info={blockInfo} onNavigate={isMobile ? closeChat : undefined} />
        ) : undefined
      }
      blockedPlaceholder={t("assistant.limit.placeholder")}
      badge={
        hint && !blockInfo ? (
          <HintTooltip label={t("assistant.quota.left", { n: hint.left })}>
            <span
              className={cn(
                "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium tabular-nums",
                hint.low
                  ? "bg-amber-500/15 text-amber-700 dark:text-amber-400"
                  : "bg-muted text-muted-foreground",
              )}
            >
              <Gauge className="size-3" />
              {t("assistant.quota.short", { n: hint.left })}
            </span>
          </HintTooltip>
        ) : undefined
      }
      phase={voice.phase}
      elapsedMs={voice.elapsedMs}
      levels={voice.levels}
      supported={voice.supported}
      onToggleVoice={() => void voice.toggle()}
      onCancelVoice={() => void voice.cancel()}
      minHeight={COMPOSER_MIN_HEIGHT}
      maxHeight={COMPOSER_MAX_HEIGHT}
    />
    </>
  );

  const helpPanel = (
    <AiAssistantHelpPanel
      open={helpOpen}
      onOpenChange={setHelpOpen}
      role={userRole}
      onSelectPrompt={(text) => {
        pendingDraftRef.current = text;
        setHelpOpen(false);
      }}
    />
  );

  if (isPage) {
    const active = (threads ?? []).find((x) => x.id === activeId);
    const newChat = () => {
      startNewThread();
      setHistoryOpen(false);
      setInput("");
    };
    return (
      <div className="flex h-full min-h-0">
        {/* Chapda suhbatlar — kompyuterda doim ko'rinadi (ChatGPT/Claude kabi). */}
        <aside className="hidden w-72 shrink-0 flex-col border-r border-border bg-background lg:flex">
          <div className="p-3">
            <Button
              type="button"
              variant="outline"
              className="w-full justify-start gap-2"
              onClick={newChat}
            >
              <SquarePen className="size-4" />
              {t("assistant.newChat")}
            </Button>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto px-3 pb-3">
            <AssistantHistoryPanel
              variant="sidebar"
              threads={threads ?? []}
              activeId={activeId}
              openingId={openingId}
              onOpen={(id) => void openFromHistory(id)}
              onRename={renameFromHistory}
              onDelete={deleteFromHistory}
            />
          </div>
        </aside>

        {talkStage ? (
          <section className="flex min-w-0 flex-1 flex-col">{talkScreen}</section>
        ) : (
        <section className={cn("flex min-w-0 flex-1 flex-col bg-card", introSurface)}>
          <div className="talk-clear flex h-13 items-center gap-2 border-b border-border px-4">
            {/* Telefonda suhbatlar — tugma bilan (chap ustun yo'q). */}
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className={cn(
                "size-8 shrink-0 lg:hidden",
                historyOpen && "bg-muted text-foreground",
              )}
              onClick={() => setHistoryOpen((v) => !v)}
              aria-label={t("assistant.history")}
            >
              <PanelLeft className="size-4" />
            </Button>
            <Sparkles className="size-4 shrink-0 text-primary" aria-hidden />
            <p className="min-w-0 flex-1 truncate text-sm font-semibold">
              {(active && threadHasContent(active) && threadTitle(active)) ||
                t("assistant.title")}
            </p>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="size-8 shrink-0 lg:hidden"
              onClick={newChat}
              aria-label={t("assistant.newChat")}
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
              title={t("assistant.help.open")}
            >
              <CircleHelp className="size-4" />
            </Button>
          </div>
          {chatArea}
          <div className="mx-auto w-full max-w-3xl shrink-0">{chatComposer}</div>
        </section>
        )}
        {helpPanel}
      </div>
    );
  }

  return (
    <>
      {isMobile ? (
        <MobileBottomSheet
          open={open}
          onOpenChange={(next) => (next ? openChat() : closeChat())}
          title={t("assistant.title")}
          header={talkStage ? undefined : chatHeader}
          footer={talkStage ? undefined : chatComposer}
          className={cn(
            "h-[calc(100dvh-env(safe-area-inset-top,0px)-0.75rem)] max-h-[calc(100dvh-env(safe-area-inset-top,0px)-0.75rem)]",
            talkStage && "talk-surface",
            introSurface,
            talkIntro && "[&>div:last-of-type]:border-transparent [&>div:last-of-type]:bg-transparent",
          )}
          bodyClassName="flex flex-col overflow-hidden p-0 pb-0"
        >
          {talkStage ? talkScreen : chatArea}
        </MobileBottomSheet>
      ) : (
        open && (
          <aside
            aria-label={t("assistant.title")}
            style={{ width: dock.width }}
            className={cn(
              "fixed bottom-0 right-0 top-16 z-40 flex max-w-full flex-col overflow-hidden border-l border-border bg-card",
              // Yonida joy yetmasa sahifa ustida turadi — soya shuni bildiradi.
              !dock.docked && "shadow-xl",
              introSurface,
            )}
          >
            {talkStage ? (
              talkScreen
            ) : (
              <>
                {chatHeader}
                {chatArea}
                <div className="shrink-0">{chatComposer}</div>
              </>
            )}
          </aside>
        )
      )}

      {talking && !open && <AssistantTalkPill onOpen={() => openChat()} />}

      {helpPanel}
    </>
  );
}
