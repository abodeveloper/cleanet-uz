import { Fragment, useEffect, useRef, useState } from 'react';
import { Lock, PhoneCall, PhoneMissed, Send, Sparkles, UserRound } from 'lucide-react';
import { toast } from 'sonner';
import { InfoCallout } from '@/components/common';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { useFormatDate, useTranslation } from '@/i18n';
import { businessDayKey, formatTimeOfDay } from '@/lib/format-date';
import { cn } from '@/lib/utils';
import {
  useAddOrderRequestNote,
  useBotChat,
  useOrderRequestNotes,
  useQuickReplies,
  useSendTelegramMessage,
  useTelegramAiMode,
  useTelegramThread,
  type OrderRequest,
} from '@/modules/order-requests';

const K = 'orderRequests.inbox';

type Entry =
  | { kind: 'opened'; at: string }
  | { kind: 'missed'; at: string; count: number }
  | { kind: 'in'; at: string; text: string }
  | { kind: 'out'; at: string; text: string; ai: boolean }
  | { kind: 'aiFailed'; at: string }
  | { kind: 'attempt'; at: string; by: string | null; result: 'no_answer' | 'callback' }
  | { kind: 'note'; at: string; text: string; by: string | null };

/**
 * Instagram'dan boshqa kanaldagi murojaat: botdagi YOZISHMA (mijoz, AI va
 * operator javoblari), javobsiz qo'ng'iroqlar, operator urinishlari va ichki
 * izohlar — bitta vaqt chizig'ida, kun bo'yicha. Botda yozishma bo'lsa
 * operator shu yerdan javob yozadi (korxona boti orqali, `TelegramChatService`);
 * javob yozsa yoki «AI'ni to'xtatish» ni bossa AI jim bo'ladi — Instagram
 * bilan bir qoida. Telefon kanalida — faqat ichki izoh (gaplashish —
 * «Qo'ng'iroq qilish»).
 */
export function RequestTimelinePanel({
  request,
  canWork,
}: {
  request: OrderRequest;
  canWork: boolean;
}) {
  const { t } = useTranslation();
  const { formatDate, locale } = useFormatDate();
  const hasChat = !!request.chatId;
  const { data: thread } = useTelegramThread(hasChat ? request.id : null);
  // Yozishma saqlana boshlashidan oldingi AI suhbati — eski murojaatlar uchun.
  const legacy = hasChat && thread && thread.messages.length === 0;
  const { data: oldChat } = useBotChat(legacy ? request.id : null);
  const { data: notes } = useOrderRequestNotes(request.id);
  const { data: quickReplies } = useQuickReplies();
  const addNote = useAddOrderRequestNote();
  const send = useSendTelegramMessage();
  const aiMode = useTelegramAiMode();
  const canReply = !!thread?.canReply;
  const [mode, setMode] = useState<'reply' | 'note'>('reply');
  const replying = canReply && mode === 'reply';
  const [text, setText] = useState('');
  const listRef = useRef<HTMLDivElement>(null);
  const open = request.status === 'pending';

  const entries: Entry[] = [
    { kind: 'opened' as const, at: request.createdAt },
    ...(request.source === 'missed_call' && request.lastMissedCallAt
      ? [{ kind: 'missed' as const, at: request.lastMissedCallAt, count: request.missedCalls ?? 1 }]
      : []),
    ...(thread?.messages ?? []).map(
      (m): Entry =>
        m.direction === 'in'
          ? { kind: 'in', at: m.sentAt, text: m.text }
          : { kind: 'out', at: m.sentAt, text: m.text, ai: m.byAi },
    ),
    ...(oldChat ?? []).flatMap((m): Entry[] => [
      { kind: 'in', at: m.at, text: m.question },
      m.answer ? { kind: 'out', at: m.at, text: m.answer, ai: true } : { kind: 'aiFailed', at: m.at },
    ]),
    ...request.attemptLog.map(
      (a): Entry => ({ kind: 'attempt', at: a.at, by: a.byName, result: a.result }),
    ),
    ...(notes ?? []).map(
      (n): Entry => ({ kind: 'note', at: n.createdAt, text: n.text, by: n.author?.fullName ?? null }),
    ),
  ].sort((a, b) => a.at.localeCompare(b.at));
  const count = entries.length;

  useEffect(() => {
    const el = listRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [count]);

  const submit = async () => {
    const body = text.trim();
    if (!body) return;
    try {
      if (replying) await send.mutateAsync({ id: request.id, text: body });
      else await addNote.mutateAsync({ id: request.id, text: body });
      setText('');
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
    <div className="flex h-full min-h-0 flex-col gap-2 p-3">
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
                ? t('orderRequests.instagram.modeAi')
                : t('orderRequests.instagram.modeOperator')}
            </p>
            <p className="text-xs text-muted-foreground">
              {thread.aiActive
                ? t('orderRequests.instagram.aiActive')
                : t('orderRequests.instagram.modeOperatorHint')}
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
                ? t('orderRequests.instagram.pauseAi')
                : t('orderRequests.instagram.resumeAi')}
            </Button>
          ) : null}
        </div>
      ) : null}

      <div ref={listRef} className="grid min-h-0 flex-1 content-start gap-1 overflow-y-auto pr-1">
        {entries.map((e, i) => {
          const newDay = i === 0 || businessDayKey(entries[i - 1].at) !== businessDayKey(e.at);
          const time = formatTimeOfDay(e.at, locale);
          return (
            <Fragment key={`${e.kind}-${e.at}-${i}`}>
              {newDay ? (
                <p className="my-1.5 justify-self-center rounded-full bg-background px-2.5 py-0.5 text-[11px] font-medium text-muted-foreground shadow-sm">
                  {formatDate(e.at)}
                </p>
              ) : null}
              {e.kind === 'in' ? (
                <Bubble side="in" time={time}>
                  {e.text}
                </Bubble>
              ) : e.kind === 'out' ? (
                <Bubble side={e.ai ? 'ai' : 'operator'} time={time}>
                  {e.text}
                </Bubble>
              ) : e.kind === 'note' ? (
                <div className="my-0.5 max-w-[85%] justify-self-center rounded-lg bg-amber-100 px-3 py-1.5 text-xs text-amber-900 dark:bg-amber-500/15 dark:text-amber-200">
                  <p className="mb-0.5 flex items-center gap-1 font-medium">
                    <Lock className="size-3" />
                    {t(`${K}.noteBy`, { name: e.by ?? '—' })}
                    <span className="font-normal opacity-70">· {time}</span>
                  </p>
                  <p className="whitespace-pre-wrap break-words">{e.text}</p>
                </div>
              ) : (
                <p className="my-0.5 flex items-center gap-1.5 justify-self-center text-center text-xs text-muted-foreground">
                  {e.kind === 'missed' ? (
                    <PhoneMissed className="size-3.5" />
                  ) : e.kind === 'attempt' ? (
                    <PhoneCall className="size-3.5" />
                  ) : e.kind === 'aiFailed' ? (
                    <Sparkles className="size-3.5" />
                  ) : null}
                  {e.kind === 'opened'
                    ? t(`${K}.timeline.opened.${request.source}`)
                    : e.kind === 'missed'
                      ? t(`${K}.timeline.missed`, { count: e.count })
                      : e.kind === 'aiFailed'
                        ? t(`${K}.timeline.aiFailed`)
                        : t(`${K}.timeline.attempt.${e.result}`, { name: e.by ?? '—' })}
                  <span className="opacity-70">· {time}</span>
                </p>
              )}
            </Fragment>
          );
        })}
      </div>

      {hasChat && open && thread && !canReply ? (
        <InfoCallout tone="info">{t(`${K}.telegramNoBot`)}</InfoCallout>
      ) : null}

      {canWork ? (
        <div className="grid gap-2 rounded-xl border border-border bg-background p-2">
          {replying && (quickReplies ?? []).length ? (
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
          <Textarea
            rows={2}
            value={text}
            maxLength={replying ? 3500 : 2000}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                void submit();
              }
            }}
            placeholder={
              replying ? t('orderRequests.instagram.placeholder') : t(`${K}.notePlaceholder`)
            }
            className={cn(
              'min-h-0 resize-none border-0 shadow-none focus-visible:ring-0',
              !replying && 'bg-amber-50 dark:bg-amber-500/10',
            )}
          />
          <div className="flex items-center gap-1">
            {canReply
              ? (['reply', 'note'] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setMode(m)}
                    className={cn(
                      'rounded-md px-2.5 py-1 text-xs font-medium',
                      mode === m
                        ? 'bg-muted text-foreground'
                        : 'text-muted-foreground hover:text-foreground',
                    )}
                  >
                    {t(`${K}.mode.${m}`)}
                  </button>
                ))
              : null}
            <span className="flex-1" />
            <Button
              size="sm"
              onClick={() => void submit()}
              disabled={!text.trim() || addNote.isPending || send.isPending}
            >
              <Send className="size-4" />
              {replying ? t('orderRequests.instagram.send') : t(`${K}.saveNote`)}
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function Bubble({
  side,
  time,
  children,
}: {
  side: 'in' | 'ai' | 'operator';
  time: string;
  children: React.ReactNode;
}) {
  const { t } = useTranslation();
  return (
    <div
      className={cn(
        'max-w-[80%] rounded-2xl px-3 py-1.5 text-sm',
        side === 'in'
          ? 'justify-self-start rounded-bl-sm bg-background shadow-sm'
          : side === 'ai'
            ? 'justify-self-end rounded-br-sm bg-primary/15'
            : 'justify-self-end rounded-br-sm bg-primary text-primary-foreground',
      )}
    >
      <p className="whitespace-pre-wrap break-words">{children}</p>
      <p
        className={cn(
          'mt-0.5 flex items-center justify-end gap-1 text-[10px]',
          side === 'operator' ? 'text-primary-foreground/70' : 'text-muted-foreground',
        )}
      >
        {side === 'ai' ? (
          <>
            <Sparkles className="size-3" />
            {t('orderRequests.instagram.aiLabel')} ·
          </>
        ) : null}
        {time}
      </p>
    </div>
  );
}
