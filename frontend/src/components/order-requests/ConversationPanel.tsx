import { Fragment, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCheck,
  Image as ImageIcon,
  Lock,
  Paperclip,
  PhoneCall,
  PhoneMissed,
  Sparkles,
} from 'lucide-react';
import { toast } from 'sonner';
import { ChannelIcon } from '@/components/order-requests/ChannelIcon';
import { ChatAuthorLine } from '@/components/order-requests/ChatAuthorLine';
import { ChatComposer } from '@/components/order-requests/ChatComposer';
import { ChatMedia } from '@/components/order-requests/ChatMedia';
import { ChatThreadLoading } from '@/components/order-requests/InboxListLoading';
import { LeadSummary } from '@/components/order-requests/LeadSummary';
import { RequestCardEntry } from '@/components/order-requests/RequestCardEntry';
import { Button } from '@/components/ui/button';
import { useFormatDate, useTranslation } from '@/i18n';
import { businessDayKey, formatTimeOfDay } from '@/lib/format-date';
import { cn } from '@/lib/utils';
import {
  useAddOrderRequestNote,
  useAiDraft,
  useBotChat,
  useInstagramAiMode,
  useInstagramThread,
  useLeadBrief,
  useOrderRequestNotes,
  useSendInstagramMessage,
  useSendTelegramMessage,
  useTelegramAiMode,
  useTelegramThread,
  type OrderRequest,
} from '@/modules/order-requests';
import {
  buildConversation,
  replyChannel,
  type ChatChannel,
  type ConversationEntry,
} from '@/modules/order-requests/utils/conversation';
import { isKabinetChatRequest } from '@/modules/order-requests/utils/request-text';

const K = 'orderRequests.inbox';
const IG = 'orderRequests.instagram';

/**
 * Odam bilan suhbat — hamma kanal BITTA oqimda (egasi tasdiqlagan maket,
 * 2026-12-25). Ilgari Instagram va Telegram alohida ikki ekran edi, tepada
 * kanal tabi: operator bir kanalda aytilgan gapni ikkinchisida ko'rmasdi.
 * `key={request.id}` bilan chiziladi: yozilayotgan matn boshqa odamga o'tmaydi.
 */
export function ConversationPanel({
  request,
  canWork,
  actions,
}: {
  request: OrderRequest;
  canWork: boolean;
  /** Yozish maydoni tepasidagi tugmalar (tor ekranda). */
  actions?: React.ReactNode;
}) {
  const { t } = useTranslation();
  const { formatDate, locale } = useFormatDate();
  const id = request.id;
  const hasInstagram = !!request.instagram;
  const hasTelegram = !!request.chatId;
  const { data: ig } = useInstagramThread(hasInstagram ? id : null);
  const { data: tg } = useTelegramThread(hasTelegram ? id : null);
  // Yozishma saqlana boshlashidan oldingi AI suhbati — eski murojaatlar uchun.
  const { data: oldBotChat } = useBotChat(tg && tg.messages.length === 0 ? id : null);
  const { data: notes } = useOrderRequestNotes(id);
  const addNote = useAddOrderRequestNote();
  const sendTelegram = useSendTelegramMessage();
  const sendInstagram = useSendInstagramMessage();
  const telegramAi = useTelegramAiMode();
  const instagramAi = useInstagramAiMode();
  const telegramDraft = useAiDraft('telegram');
  const instagramDraft = useAiDraft('instagram');

  const [text, setText] = useState('');
  const [noteMode, setNoteMode] = useState(false);
  const [picked, setPicked] = useState<ChatChannel | null>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const open = request.status === 'pending';
  const loading = (hasInstagram && !ig) || (hasTelegram && !tg);
  const can: Record<ChatChannel, boolean> = {
    telegram: !!tg?.canReply,
    instagram: open && !!ig?.canReply,
  };
  const entries = buildConversation({
    request,
    telegram: tg,
    instagram: ig,
    oldBotChat,
    notes,
  });
  const channel = picked && can[picked] ? picked : replyChannel(entries, can);
  const note = noteMode || (!loading && !channel);

  // Suhbatni AI olib boryaptimi: javob ketadigan kanalning holati.
  const aiChannel: ChatChannel | null = channel ?? (tg ? 'telegram' : ig ? 'instagram' : null);
  const aiThread = aiChannel === 'instagram' ? ig : tg;
  // Yozib bo'lmaydigan suhbatda «siz javob bering» deyilmaydi — pastda sababi bor.
  const aiOn =
    open && !!aiThread?.aiAvailable && !!aiThread.aiActive && (!!channel || !!tg?.kabinet);
  const aiIssue = aiOn && aiChannel === 'instagram' ? (ig?.aiIssue ?? null) : null;
  const switching = telegramAi.isPending || instagramAi.isPending;
  const switchAi = (active: boolean) =>
    (aiChannel === 'instagram' ? instagramAi : telegramAi)
      .mutateAsync({ id, active })
      .catch((err) => toast.error(err instanceof Error ? err.message : String(err)));

  const lastMessageAt =
    [...entries].reverse().find((e) => e.kind === 'message' && e.text)?.at ?? null;
  const { reading } = useLeadBrief(
    request,
    loading ? null : lastMessageAt,
    canWork,
    locale,
  );

  const count = entries.length;
  const typing = aiOn && !!ig?.aiTyping;
  useEffect(() => {
    const el = listRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [count, typing]);

  const submit = async () => {
    const body = text.trim();
    if (!body) return;
    try {
      if (note) await addNote.mutateAsync({ id, text: body });
      else if (channel === 'instagram') await sendInstagram.mutateAsync({ id, text: body });
      else await sendTelegram.mutateAsync({ id, text: body });
      setText('');
      if (channel) setNoteMode(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err));
    }
  };

  const windowClosed = hasInstagram && !!ig && !ig.canReply;
  const cannotReply =
    loading || channel || !open
      ? null
      : t(
          tg?.kabinet
            ? `${K}.cannotReply.kabinet`
            : windowClosed && !hasTelegram
              ? `${K}.cannotReply.window`
              : hasTelegram
                ? `${K}.cannotReply.noBot`
                : `${K}.cannotReply.noChat`,
        );
  const lastCustomerText =
    [...entries]
      .reverse()
      .find((e) => e.kind === 'message' && e.side === 'in' && e.text) ?? null;

  return (
    <div className="flex h-full min-h-0 flex-col">
      {aiOn ? (
        <div
          className={cn(
            'flex items-center gap-2 border-b border-border/60 px-3 py-1.5',
            aiIssue ? 'bg-amber-50 dark:bg-amber-500/10' : 'bg-card',
          )}
        >
          {aiIssue ? (
            <AlertTriangle className="size-4 shrink-0 text-amber-700 dark:text-amber-400" />
          ) : (
            <Sparkles className="size-4 shrink-0 text-primary" />
          )}
          <p className="min-w-0 flex-1 text-sm">
            {aiIssue ? t(`${IG}.aiIssue.${issueKey(aiIssue.outcome)}`) : t(`${IG}.modeAi`)}
          </p>
          {canWork ? (
            <Button
              size="sm"
              variant="outline"
              disabled={switching}
              onClick={() => void switchAi(false)}
            >
              {t(`${IG}.pauseAi`)}
            </Button>
          ) : null}
        </div>
      ) : null}

      <LeadSummary summary={open ? (request.brief?.summary ?? null) : null} reading={reading} />

      <div
        ref={listRef}
        className="grid min-h-0 flex-1 content-start gap-1.5 overflow-y-auto px-3 py-2"
      >
        {loading ? (
          <ChatThreadLoading />
        ) : (
          entries.map((e, i) => (
            <Fragment key={e.id}>
              {i === 0 || businessDayKey(entries[i - 1].at) !== businessDayKey(e.at) ? (
                <p className="my-1.5 justify-self-center rounded-full bg-card px-2.5 py-0.5 text-xs font-medium text-muted-foreground shadow-sm">
                  {formatDate(e.at)}
                </p>
              ) : null}
              <Entry request={request} entry={e} time={formatTimeOfDay(e.at, locale)} />
            </Fragment>
          ))
        )}
        {typing ? (
          <p className="flex items-center gap-1.5 justify-self-end rounded-2xl rounded-br-sm bg-primary/10 px-3 py-2 text-xs text-primary">
            <Sparkles className="size-3.5" />
            {t(`${IG}.aiTyping`)}
          </p>
        ) : null}
      </div>

      {canWork ? (
        <div className="grid gap-2 border-t border-border/60 bg-card p-2.5 sm:p-3">
          {actions}
          {cannotReply ? (
            <p className="px-1 text-sm text-muted-foreground">{cannotReply}</p>
          ) : null}
          <ChatComposer
            channel={channel}
            channels={[
              ...(hasTelegram
                ? [
                    {
                      key: 'telegram' as const,
                      closed: can.telegram ? null : t(`${K}.compose.closed.telegram`),
                    },
                  ]
                : []),
              ...(hasInstagram
                ? [
                    {
                      key: 'instagram' as const,
                      closed: can.instagram ? null : t(`${K}.compose.closed.instagram`),
                    },
                  ]
                : []),
            ]}
            onChannel={setPicked}
            note={note}
            onNote={setNoteMode}
            loading={loading}
            text={text}
            onText={(v) => {
              // Yozish boshlandi — kanal qotadi: shu payt mijoz boshqa joydan
              // yozsa, tayyor javob boshqa kanalga ketib qolmasin.
              if (v && !picked && channel) setPicked(channel);
              if (!v) setPicked(null);
              setText(v);
            }}
            onSubmit={() => void submit()}
            busy={addNote.isPending || sendTelegram.isPending || sendInstagram.isPending}
            quick={{
              name: request.customer.unknown ? null : request.customer.fullName || null,
              lastCustomerText:
                lastCustomerText?.kind === 'message' ? lastCustomerText.text : null,
            }}
            aiDraft={
              channel && aiThread?.aiAvailable && !aiThread.aiActive
                ? () =>
                    (channel === 'instagram' ? instagramDraft : telegramDraft).mutateAsync(id)
                : undefined
            }
            onResumeAi={
              open && channel && aiThread?.aiAvailable && !aiThread.aiActive
                ? () => void switchAi(true)
                : undefined
            }
          />
        </div>
      ) : null}
    </div>
  );
}

function Entry({
  request,
  entry: e,
  time,
}: {
  request: OrderRequest;
  entry: ConversationEntry;
  time: string;
}) {
  const { t } = useTranslation();
  if (e.kind === 'message') return <Bubble requestId={request.id} entry={e} time={time} />;
  if (e.kind === 'opened' && request.source === 'telegram')
    return <RequestCardEntry request={request} time={time} />;
  if (e.kind === 'note')
    return (
      <div className="my-0.5 max-w-[85%] justify-self-center rounded-lg bg-amber-100 px-3 py-1.5 text-xs text-amber-900 dark:bg-amber-500/15 dark:text-amber-200">
        <p className="mb-0.5 flex items-center gap-1 font-medium">
          <Lock className="size-3" />
          {t(`${K}.noteBy`, { name: e.by ?? '—' })}
          <span className="font-normal opacity-70">{time}</span>
        </p>
        <p className="whitespace-pre-wrap break-words">{e.text}</p>
      </div>
    );
  const Icon =
    e.kind === 'missed'
      ? PhoneMissed
      : e.kind === 'attempt'
        ? PhoneCall
        : e.kind === 'aiFailed'
          ? Sparkles
          : null;
  const text =
    e.kind === 'opened'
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
          : t(`${K}.timeline.attempt.${e.result}`, { name: e.by ?? '—' });
  return (
    <p
      className={cn(
        'my-0.5 flex max-w-[92%] items-center gap-1.5 justify-self-center text-center text-xs text-muted-foreground',
        Icon && 'rounded-full border border-border/70 bg-card px-3 py-1',
      )}
    >
      {Icon ? <Icon className="size-3.5 shrink-0" /> : null}
      <span className="min-w-0">
        {text} <span className="opacity-70">{time}</span>
      </span>
    </p>
  );
}

function Bubble({
  requestId,
  entry: m,
  time,
}: {
  requestId: string;
  entry: Extract<ConversationEntry, { kind: 'message' }>;
  time: string;
}) {
  const { t } = useTranslation();
  const mine = m.side === 'operator';
  return (
    <div
      className={cn(
        'max-w-[82%] rounded-2xl px-3 py-2 text-sm',
        m.side === 'in'
          ? 'justify-self-start rounded-bl-sm bg-card shadow-sm'
          : m.side === 'ai'
            ? 'justify-self-end rounded-br-sm bg-primary/15'
            : 'justify-self-end rounded-br-sm bg-primary text-primary-foreground',
      )}
    >
      {m.media ? (
        <ChatMedia requestId={requestId} messageId={m.messageId} media={m.media} />
      ) : null}
      {m.side === 'ai' ? (
        <p className="mb-0.5 flex items-center gap-1.5 text-xs font-semibold">
          <Sparkles className="size-3.5" />
          {t(`${IG}.aiLabel`)}
        </p>
      ) : mine ? (
        <ChatAuthorLine
          author={m.author}
          fallback={m.channel === 'instagram' ? t(`${IG}.fromApp`) : undefined}
        />
      ) : null}
      {m.text ? <p className="whitespace-pre-wrap break-words">{m.text}</p> : null}
      {m.attachments.map((a, k) =>
        a.url && a.type === 'image' ? (
          <a key={k} href={a.url} target="_blank" rel="noreferrer">
            <img src={a.url} alt="" className="mt-1 max-h-40 rounded-lg object-cover" />
          </a>
        ) : a.url ? (
          // Ovoz va video ham ochilsin: AI ovozni matnga aylantirsa ham
          // operator aslini eshita olsin.
          <a
            key={k}
            href={a.url}
            target="_blank"
            rel="noreferrer"
            className="flex min-h-9 items-center gap-1 text-xs underline underline-offset-2 opacity-80"
          >
            <Paperclip className="size-3.5" />
            {t(`${IG}.attachment`)}
          </a>
        ) : (
          <p key={k} className="flex items-center gap-1 text-xs opacity-80">
            <ImageIcon className="size-3.5" />
            {t(`${IG}.attachment`)}
          </p>
        ),
      )}
      <p
        className={cn(
          'mt-0.5 flex items-center justify-end gap-1 text-[11px]',
          mine ? 'text-primary-foreground/75' : 'text-muted-foreground',
        )}
      >
        <ChannelIcon channel={m.channel} className="size-3" />
        <span className="sr-only">{t(`${K}.channel.${m.channel}`)}</span>
        {time}
        {m.channel === 'instagram' && m.side !== 'in' ? (
          m.readAt ? (
            <CheckCheck className="size-3.5" aria-label={t(`${IG}.seen`)} />
          ) : (
            <Check className="size-3.5" aria-label={t(`${IG}.sent`)} />
          )
        ) : null}
      </p>
    </div>
  );
}

/** AI jurnali natijasi → ekrandagi sabab kaliti. */
function issueKey(
  outcome: string,
): 'limit' | 'rejected' | 'failed' | 'skipped' | 'unanswered' {
  return outcome === 'limit' ||
    outcome === 'rejected' ||
    outcome === 'skipped' ||
    outcome === 'unanswered'
    ? outcome
    : 'failed';
}
