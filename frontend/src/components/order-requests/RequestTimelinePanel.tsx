import { Fragment, useEffect, useRef, useState } from 'react';
import { Lock, PhoneCall, PhoneMissed, Send, Sparkles } from 'lucide-react';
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
  type OrderRequest,
} from '@/modules/order-requests';

const K = 'orderRequests.inbox';

type Entry =
  | { kind: 'opened'; at: string }
  | { kind: 'missed'; at: string; count: number }
  | { kind: 'ask'; at: string; text: string }
  | { kind: 'answer'; at: string; text: string }
  | { kind: 'aiFailed'; at: string; outcome: string }
  | { kind: 'attempt'; at: string; by: string | null; result: 'no_answer' | 'callback' }
  | { kind: 'note'; at: string; text: string; by: string | null };

/**
 * Yozishmasi Cleanet'da bo'lmagan murojaatning TARIXI (Instagram'dan
 * boshqa kanal): qachon ochildi, botdagi AI suhbati (faqat o'qish — botdagi
 * oddiy xabarlar saqlanmaydi va Telegram'ga Cleanet'dan javob yozilmaydi),
 * javobsiz qo'ng'iroqlar, operator urinishlari va ichki izohlar — bitta
 * vaqt chizig'ida, kun bo'yicha. Pastda faqat ichki izoh; mijoz bilan
 * gaplashish — yuqoridagi «Qo'ng'iroq qilish».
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
  const telegram = request.source === 'telegram' || request.source === 'bot_chat';
  const { data: chat } = useBotChat(telegram ? request.id : null);
  const { data: notes } = useOrderRequestNotes(request.id);
  const addNote = useAddOrderRequestNote();
  const [text, setText] = useState('');
  const listRef = useRef<HTMLDivElement>(null);
  const open = request.status === 'pending';

  const entries: Entry[] = [
    { kind: 'opened' as const, at: request.createdAt },
    ...(request.source === 'missed_call' && request.lastMissedCallAt
      ? [{ kind: 'missed' as const, at: request.lastMissedCallAt, count: request.missedCalls ?? 1 }]
      : []),
    ...(chat ?? []).flatMap((m): Entry[] => [
      { kind: 'ask', at: m.at, text: m.question },
      m.answer
        ? { kind: 'answer', at: m.at, text: m.answer }
        : { kind: 'aiFailed', at: m.at, outcome: m.outcome },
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
      await addNote.mutateAsync({ id: request.id, text: body });
      setText('');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err));
    }
  };

  return (
    <div className="flex h-full min-h-0 flex-col gap-2 p-3">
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
              {e.kind === 'ask' ? (
                <Bubble side="in" time={time}>
                  {e.text}
                </Bubble>
              ) : e.kind === 'answer' ? (
                <Bubble side="ai" time={time}>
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

      {telegram && open ? (
        <InfoCallout tone="info">
          {request.customer.phoneNumber
            ? t(`${K}.telegramNoReply`)
            : t(`${K}.telegramNoPhone`)}
        </InfoCallout>
      ) : null}

      {canWork ? (
        <div className="grid gap-2 rounded-xl border border-border bg-background p-2">
          <Textarea
            rows={2}
            value={text}
            maxLength={2000}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                void submit();
              }
            }}
            placeholder={t(`${K}.notePlaceholder`)}
            className="min-h-0 resize-none border-0 bg-amber-50 shadow-none focus-visible:ring-0 dark:bg-amber-500/10"
          />
          <div className="flex justify-end">
            <Button size="sm" onClick={() => void submit()} disabled={!text.trim() || addNote.isPending}>
              <Send className="size-4" />
              {t(`${K}.saveNote`)}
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
  side: 'in' | 'ai';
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
          : 'justify-self-end rounded-br-sm bg-primary/15',
      )}
    >
      <p className="whitespace-pre-wrap break-words">{children}</p>
      <p className="mt-0.5 flex items-center justify-end gap-1 text-[10px] text-muted-foreground">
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
