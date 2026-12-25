import { Fragment, useEffect, useRef, useState } from 'react';
import { Lock, PhoneCall, PhoneMissed, Sparkles, UserRound } from 'lucide-react';
import { toast } from 'sonner';
import { ChatAuthorLine } from '@/components/order-requests/ChatAuthorLine';
import { ChatMedia } from '@/components/order-requests/ChatMedia';
import { ChatComposer } from '@/components/order-requests/ChatComposer';
import { Button } from '@/components/ui/button';
import { useFormatDate, useTranslation } from '@/i18n';
import { businessDayKey, formatTimeOfDay } from '@/lib/format-date';
import { cn } from '@/lib/utils';
import { RequestCardEntry } from '@/components/order-requests/RequestCardEntry';
import {
  useAddOrderRequestNote,
  useAiDraft,
  useBotChat,
  useOrderRequestNotes,
  useSendTelegramMessage,
  useTelegramAiMode,
  useTelegramThread,
  type ChatMediaView,
  type OrderRequest,
} from '@/modules/order-requests';
import { isKabinetChatRequest } from '@/modules/order-requests/utils/request-text';

const K = 'orderRequests.inbox';

type Entry =
  | { kind: 'opened'; at: string }
  | { kind: 'missed'; at: string; count: number }
  | { kind: 'in'; at: string; text: string; media?: { id: string; view: ChatMediaView } }
  | {
      kind: 'out';
      at: string;
      text: string;
      ai: boolean;
      by?: { fullName: string; avatarUrl: string | null } | null;
    }
  | { kind: 'aiFailed'; at: string }
  | { kind: 'attempt'; at: string; by: string | null; result: 'no_answer' | 'callback' | 'call_in' }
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
  const addNote = useAddOrderRequestNote();
  const send = useSendTelegramMessage();
  const aiMode = useTelegramAiMode();
  const draft = useAiDraft('telegram');
  const canReply = !!thread?.canReply;
  const [mode, setMode] = useState<'reply' | 'note'>('reply');
  const replying = canReply && mode === 'reply';
  const [text, setText] = useState('');
  const writing = text.length > 0;
  const listRef = useRef<HTMLDivElement>(null);
  const open = request.status === 'pending';

  const entries: Entry[] = [
    {
      kind: 'opened' as const,
      at: request.source === 'telegram' ? (request.submittedAt ?? request.createdAt) : request.createdAt,
    },
    ...(request.source === 'missed_call' && request.lastMissedCallAt
      ? [{ kind: 'missed' as const, at: request.lastMissedCallAt, count: request.missedCalls ?? 1 }]
      : []),
    ...(thread?.messages ?? []).map(
      (m): Entry =>
        m.direction === 'in'
          ? {
              kind: 'in',
              at: m.sentAt,
              text: m.text,
              media: m.media ? { id: m.id, view: m.media } : undefined,
            }
          : { kind: 'out', at: m.sentAt, text: m.text, ai: m.byAi, by: m.sentBy },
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
    // Maydon balandlashganda (AI qoralamasi) ham oxirgi xabar ko'rinib tursin.
  }, [count, writing]);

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
      {/* AI faqat bot javob bera olsa — aks holda «bot ulanmagan» bilan zid edi. */}
      {/* Kabinet suhbatida ham AI'ni to'xtatish mumkin — operator qo'ng'iroq qiladi. */}
      {open && thread?.aiAvailable && (canReply || thread.kabinet) ? (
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
            {/* Telefonda joy yozishmaga: tugma o'zi nima bo'lishini aytadi. */}
            <p className="hidden text-xs text-muted-foreground sm:block">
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
                <Bubble
                  side="in"
                  time={time}
                  media={
                    e.media ? (
                      <ChatMedia
                        requestId={request.id}
                        messageId={e.media.id}
                        media={e.media.view}
                      />
                    ) : null
                  }
                >
                  {e.text}
                </Bubble>
              ) : e.kind === 'out' ? (
                <Bubble side={e.ai ? 'ai' : 'operator'} time={time} author={e.ai ? null : e.by}>
                  {e.text}
                </Bubble>
              ) : e.kind === 'opened' && request.source === 'telegram' ? (
                <RequestCardEntry request={request} time={time} />
              ) : e.kind === 'note' ? (
                <div className="my-0.5 max-w-[85%] justify-self-center rounded-lg bg-amber-100 px-3 py-1.5 text-xs text-amber-900 dark:bg-amber-500/15 dark:text-amber-200">
                  <p className="mb-0.5 flex items-center gap-1 font-medium">
                    <Lock className="size-3" />
                    {t(`${K}.noteBy`, { name: e.by ?? '—' })}
                    <span className="font-normal opacity-70">{time}</span>
                  </p>
                  <p className="whitespace-pre-wrap break-words">{e.text}</p>
                </div>
              ) : (
                <p
                  className={cn(
                    'my-0.5 flex items-center gap-1.5 justify-self-center rounded-full px-3 py-1 text-center text-xs',
                    e.kind === 'attempt' && e.result === 'call_in'
                      ? 'border border-primary/25 bg-background font-medium text-foreground shadow-sm [&>svg]:text-primary'
                      : 'text-muted-foreground',
                  )}
                >
                  {e.kind === 'missed' ? (
                    <PhoneMissed className="size-3.5" />
                  ) : e.kind === 'attempt' ? (
                    <PhoneCall className="size-3.5" />
                  ) : e.kind === 'aiFailed' ? (
                    <Sparkles className="size-3.5" />
                  ) : null}
                  {e.kind === 'opened'
                    ? t(
                        request.source === 'call' && !request.firstContactAt
                          ? `${K}.timeline.opened.callUnrecorded`
                          : isKabinetChatRequest(request)
                            ? `${K}.timeline.opened.kabinetChat`
                            : `${K}.timeline.opened.${request.source}`,
                      )
                    : e.kind === 'missed'
                      ? t(`${K}.timeline.missed`, { count: e.count })
                      : e.kind === 'aiFailed'
                        ? t(`${K}.timeline.aiFailed`)
                        : t(`${K}.timeline.attempt.${e.result}`, { name: e.by ?? '—' })}
                  <span className="ml-1.5 opacity-70">{time}</span>
                </p>
              )}
            </Fragment>
          );
        })}
      </div>

      {canWork ? (
        <ChatComposer
          mode={mode}
          onMode={setMode}
          canReply={canReply}
          loading={hasChat && !thread}
          cannotReplyText={
            thread?.kabinet
              ? t(`${K}.cannotReply.kabinet`)
              : hasChat
                ? t(`${K}.cannotReply.noBot`)
                : t(`${K}.cannotReply.noChat`)
          }
          // Qo'ng'iroq tugmasi murojaat sarlavhasida — bu yerda takrorlanmaydi.
          phone={null}
          text={text}
          onText={setText}
          onSubmit={() => void submit()}
          busy={addNote.isPending || send.isPending}
          aiDraft={
            canReply && thread?.aiAvailable && !thread.aiActive
              ? () => draft.mutateAsync(request.id)
              : undefined
          }
          quick={
            replying
              ? {
                  name: request.customer.unknown ? null : request.customer.fullName || null,
                  lastCustomerText:
                    [...(thread?.messages ?? [])].reverse().find((m) => m.direction === 'in')
                      ?.text ?? null,
                }
              : undefined
          }
        />
      ) : null}
    </div>
  );
}

function Bubble({
  side,
  time,
  media,
  author,
  children,
}: {
  side: 'in' | 'ai' | 'operator';
  time: string;
  media?: React.ReactNode;
  author?: { fullName: string; avatarUrl: string | null } | null;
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
      {media}
      <ChatAuthorLine author={author} />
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
            {t('orderRequests.instagram.aiLabel')},{' '}
          </>
        ) : null}
        {time}
      </p>
    </div>
  );
}
