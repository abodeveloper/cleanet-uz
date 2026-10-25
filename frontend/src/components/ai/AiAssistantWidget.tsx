import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import {
  Bot,
  CircleHelp,
  History,
  Loader2,
  Maximize2,
  Mic,
  Minimize2,
  Send,
  Sparkles,
  SquarePen,
  Trash2,
  X,
} from 'lucide-react';
import { useTranslation } from '@/i18n';
import { getAssistantPages, useAskAssistant } from '@/modules/ai-assistant';
import { useAssistantVoice } from '@/modules/ai-assistant/use-assistant-voice';
import {
  useCompanyPermissions,
  useCompanyAllowedActions,
  useAttendanceEnabled,
  useBotOrderingEnabled,
  useInternalRulesEnabled,
} from '@/modules/companies';
import {
  threadTitle,
  useAssistantUiStore,
  type AssistantChatMessage,
  type AssistantThread,
} from '@/stores/assistant-ui-store';
import { useAuthStore } from '@/stores/auth-store';
import {
  getAssistantStarters,
  PROMPT_FILL_TOKEN,
} from '@/lib/assistant-examples';
import { AiAssistantHelpPanel } from '@/components/ai/AiAssistantHelpPanel';
import { AssistantMessageBody } from '@/components/ai/AssistantMessageBody';
import { AssistantActionCard } from '@/components/ai/AssistantActionCard';
import { AssistantVoiceButton } from '@/components/ai/AssistantVoiceButton';
import { MobileBottomSheet } from '@/components/common/MobileBottomSheet';
import { Button } from '@/components/ui/button';
import { useMediaQuery } from '@/hooks/useMediaQuery';
import { cn } from '@/lib/utils';
import { appToast } from '@/lib/app-toast';

function formatThreadTime(
  ts: number,
  t: (key: string, params?: Record<string, string | number>) => string,
) {
  const mins = Math.max(0, Math.round((Date.now() - ts) / 60_000));
  if (mins < 1) return t('assistant.justNow');
  if (mins < 60) return t('assistant.minutesAgo', { n: mins });
  const hours = Math.round(mins / 60);
  if (hours < 24) return t('assistant.hoursAgo', { n: hours });
  return t('assistant.yesterday');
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
  el.style.overflowY = el.scrollHeight > COMPOSER_MAX_HEIGHT ? 'auto' : 'hidden';
}

export function AiAssistantWidget() {
  const { t, locale } = useTranslation();
  const { pathname } = useLocation();
  const isMobile = useMediaQuery('(max-width: 1023px)');
  const open = useAssistantUiStore((s) => s.open);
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
  const [input, setInput] = useState('');
  const [helpOpen, setHelpOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [threadReady, setThreadReady] = useState(() =>
    useAssistantUiStore.persist.hasHydrated(),
  );
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const pendingDraftRef = useRef<string | null>(null);
  const ask = useAskAssistant();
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
  }, [messages, open, ask.isPending, historyOpen]);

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
      voiceError === 'micDenied'
        ? 'assistant.voice.micDenied'
        : voiceError === 'tooShort'
          ? 'assistant.voice.tooShort'
          : voiceError === 'empty'
            ? 'assistant.voice.empty'
            : 'assistant.voice.failed';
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
    if (!message || ask.isPending) return;

    const state = useAssistantUiStore.getState();
    const prior =
      state.threads?.find((t) => t.id === state.activeId)?.messages ?? [];
    const history = prior
      .filter((m) => !m.isError)
      .slice(-6)
      .map((m) => ({ role: m.role, text: m.text }));

    appendMessage({ role: 'user', text: message });
    setInput('');

    try {
      const res = await ask.mutateAsync({
        message,
        pagePath: pathname,
        locale,
        history,
        pages: getAssistantPages(userRole, t, perms, allowedActions, {
          internalRules,
          attendance,
          orderRequests,
          vehicles: true,
        }),
      });
      appendMessage({
        role: 'assistant',
        text: res.answer,
        links: res.links,
        actions: res.actions?.length ? res.actions : undefined,
      });
    } catch (err: unknown) {
      const anyErr = err as {
        response?: { data?: { message?: string | string[] } };
        message?: string;
      };
      const raw = anyErr?.response?.data?.message ?? anyErr?.message;
      const errorText = Array.isArray(raw)
        ? raw.join(', ')
        : raw || t('assistant.errorGeneric');
      appendMessage({
        role: 'assistant',
        text: String(errorText),
        isError: true,
      });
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
          {t('assistant.title')}
        </p>
        <p className="truncate text-[11px] text-muted-foreground">
          {t('assistant.subtitle')}
        </p>
      </div>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className={cn('size-8 shrink-0', historyOpen && 'bg-muted text-foreground')}
        onClick={() => setHistoryOpen((v) => !v)}
        aria-label={t('assistant.history')}
        title={t('assistant.history')}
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
          setInput('');
        }}
        aria-label={t('assistant.newChat')}
        title={t('assistant.newChat')}
      >
        <SquarePen className="size-4" />
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="size-8 shrink-0"
        onClick={() => setHelpOpen(true)}
        aria-label={t('assistant.help.open')}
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
          aria-label={expanded ? t('assistant.collapse') : t('assistant.expand')}
          title={expanded ? t('assistant.collapse') : t('assistant.expand')}
        >
          {expanded ? <Minimize2 className="size-4" /> : <Maximize2 className="size-4" />}
        </Button>
      )}
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="size-8 shrink-0"
        onClick={() => closeChat()}
        aria-label={t('assistant.close')}
      >
        <X className="size-4" />
      </Button>
    </div>
  );

  const chatBody = (
    <div
      ref={listRef}
      className="min-h-0 flex-1 space-y-2.5 overflow-y-auto overscroll-contain px-3 py-3"
    >
      {historyOpen ? (
        <div className="space-y-3">
          <div>
            <h3 className="text-sm font-semibold text-foreground">
              {t('assistant.history')}
            </h3>
            <p className="text-xs text-muted-foreground">
              {t('assistant.historyHint')}
            </p>
          </div>
          {historyThreads.length === 0 ? (
            <p className="rounded-xl border border-dashed border-border bg-muted/30 px-3 py-4 text-sm leading-relaxed text-muted-foreground">
              {t('assistant.historyEmpty')}
            </p>
          ) : (
            <ul className="space-y-1.5">
              {historyThreads.map((thread) => (
                <li key={thread.id}>
                  <div
                    className={cn(
                      'flex items-start gap-1 rounded-xl border px-2 py-2',
                      thread.id === activeId
                        ? 'border-primary/40 bg-primary/8'
                        : 'border-border/80 bg-background',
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
                        {threadTitle(thread) || t('assistant.untitled')}
                      </span>
                      <span className="mt-0.5 block text-[11px] text-muted-foreground">
                        {formatThreadTime(thread.updatedAt, t)}
                      </span>
                    </button>
                    <button
                      type="button"
                      className="shrink-0 rounded-md p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"
                      aria-label={t('assistant.deleteChat')}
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
                  {t('assistant.welcome')}
                </p>
                {voice.supported && (
                  <p className="mt-2 flex items-center gap-1.5 text-xs text-muted-foreground">
                    <Mic className="size-3.5 shrink-0 text-primary" />
                    {t('assistant.voice.hint')}
                  </p>
                )}
              </div>
              <div className="flex flex-col gap-1.5">
                {starters.map((id) => {
                  const prompt = t(
                    `assistant.help.examples.${id}.ask` as 'assistant.help.examples.pageHow.ask',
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
                {t('assistant.help.open')}
              </button>
              {historyThreads.length > 0 && (
                <button
                  type="button"
                  onClick={() => setHistoryOpen(true)}
                  className="w-full text-center text-xs font-medium text-muted-foreground hover:text-foreground"
                >
                  {t('assistant.historyOpen')}
                </button>
              )}
            </div>
          )}

          {messages.map((m) => (
            <div
              key={m.id}
              className={cn(
                'max-w-[95%] text-sm leading-relaxed',
                m.role === 'user'
                  ? 'ml-auto rounded-2xl bg-primary px-3 py-2 text-primary-foreground whitespace-pre-wrap'
                  : 'mr-auto w-full rounded-2xl border px-3 py-2.5 shadow-(--shadow-card)',
                m.role === 'assistant' &&
                  (m.isError
                    ? 'border-destructive/30 bg-destructive/5 text-destructive'
                    : 'border-border/70 bg-background'),
              )}
            >
              {m.role === 'assistant' ? (
                <>
                  <AssistantMessageBody
                    text={m.text}
                    links={m.links}
                    onNavigate={isMobile ? closeChat : undefined}
                  />
                  {m.actions?.map((a) => (
                    <AssistantActionCard key={a.token} messageId={m.id} action={a} />
                  ))}
                </>
              ) : (
                m.text
              )}
            </div>
          ))}

          {ask.isPending && (
            <div className="mr-auto flex items-center gap-2 rounded-2xl border border-border/70 bg-background px-3 py-2.5 text-sm text-muted-foreground shadow-(--shadow-card)">
              <Loader2 className="size-3.5 animate-spin text-primary" />
              {t('assistant.thinking')}
            </div>
          )}
        </>
      )}
    </div>
  );

  const voiceBusy =
    voice.phase === 'recording' || voice.phase === 'transcribing';

  const chatComposer = (
    <div className="border-t border-border/70 bg-card">
      {voice.phase === 'recording' && (
        <div className="flex items-center gap-2 border-b border-destructive/20 bg-destructive/8 px-3 py-1.5 text-xs text-destructive">
          <span className="relative flex size-2">
            <span className="absolute inline-flex size-full animate-ping rounded-full bg-destructive opacity-60" />
            <span className="relative inline-flex size-2 rounded-full bg-destructive" />
          </span>
          <span className="flex-1 font-medium">{t('assistant.voice.listening')}</span>
          <button
            type="button"
            className="font-medium underline-offset-2 hover:underline"
            onClick={() => void voice.cancel()}
          >
            {t('assistant.voice.cancel')}
          </button>
        </div>
      )}
      {voice.phase === 'transcribing' && (
        <div className="flex items-center gap-2 border-b border-border/60 bg-muted/40 px-3 py-1.5 text-xs text-muted-foreground">
          <Loader2 className="size-3.5 animate-spin text-primary" />
          {t('assistant.voice.transcribing')}
        </div>
      )}
      <form
        className="flex items-end gap-2 p-2.5 sm:p-3"
        onSubmit={(e) => {
          e.preventDefault();
          if (voiceBusy) return;
          void send(input);
        }}
      >
        <AssistantVoiceButton
          phase={voice.phase}
          elapsedMs={voice.elapsedMs}
          disabled={ask.isPending}
          labelStart={t('assistant.voice.start')}
          labelStop={t('assistant.voice.stop')}
          labelBusy={t('assistant.voice.transcribing')}
          onToggle={() => void voice.toggle()}
          onCancel={() => void voice.cancel()}
        />
        <div
          className={cn(
            'min-w-0 flex-1 rounded-xl border bg-background shadow-sm focus-within:ring-2 focus-within:ring-ring/40',
            voice.phase === 'recording'
              ? 'border-destructive/40'
              : 'border-input',
          )}
        >
          <textarea
            ref={inputRef}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            rows={1}
            maxLength={1000}
            disabled={voiceBusy}
            placeholder={
              voice.phase === 'recording'
                ? t('assistant.voice.listening')
                : t('assistant.placeholder')
            }
            className={cn(
              'block w-full resize-none border-0 bg-transparent px-3 py-2.5 text-base leading-snug',
              'placeholder:text-muted-foreground focus-visible:outline-none disabled:opacity-60 sm:text-sm',
            )}
            style={{
              minHeight: COMPOSER_MIN_HEIGHT,
              maxHeight: COMPOSER_MAX_HEIGHT,
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                if (!voiceBusy) void send(input);
              }
            }}
          />
        </div>
        <Button
          type="submit"
          size="icon"
          className="size-11 shrink-0 rounded-xl sm:size-10"
          disabled={!input.trim() || ask.isPending || voiceBusy}
          aria-label={t('assistant.send')}
        >
          {ask.isPending ? (
            <Loader2 className="size-4 animate-spin" />
          ) : (
            <Send className="size-4" />
          )}
        </Button>
      </form>
    </div>
  );

  return (
    <>
      {/* Mobilda chat ochiq bo‘lsa FAB yashirin — sheet o‘zi yopiladi */}
      {!(isMobile && open) && (
        <button
          type="button"
          onClick={() => (open ? closeChat() : openChat())}
          className={cn(
            'fixed z-40 flex size-12 items-center justify-center rounded-full',
            'bg-primary text-primary-foreground shadow-lg transition-transform',
            'hover:scale-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
            'bottom-[calc(6rem+env(safe-area-inset-bottom))] right-6 lg:bottom-10 lg:right-10',
          )}
          aria-label={open ? t('assistant.close') : t('assistant.open')}
        >
          {open ? <X className="size-5" /> : <Sparkles className="size-5" />}
        </button>
      )}

      {isMobile ? (
        <MobileBottomSheet
          open={open}
          onOpenChange={(next) => (next ? openChat() : closeChat())}
          title={t('assistant.title')}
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
              'fixed z-40 flex flex-col overflow-hidden',
              'rounded-2xl border border-border bg-card shadow-xl',
              'bottom-24 right-10',
              // Kengaytirilgan: o'ngda yuqoridan pastgacha, chap tomonda sahifa
              // ko'rinib turadi (javobdagi havolaga o'tib, chatga qaytish oson).
              expanded
                ? 'top-4 w-[min(100vw-1.5rem,44rem)]'
                : 'h-[min(78vh,38rem)] w-[min(100vw-1.5rem,26rem)]',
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
