import { useEffect, useRef, useState } from 'react';
import { Image as ImageIcon, Send, Sparkles } from 'lucide-react';
import { toast } from 'sonner';
import { InfoCallout } from '@/components/common';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { useFormatDate, useTranslation } from '@/i18n';
import { cn } from '@/lib/utils';
import {
  useAttachOrderRequestPhone,
  useInstagramThread,
  useSendInstagramMessage,
  type OrderRequest,
} from '@/modules/order-requests';

/**
 * Murojaatdagi Instagram Direct suhbati: xabarlar Telegram'dagidek (mijoz
 * chapda, korxona o'ngda), pastda javob yozish. Javob faqat Meta oynasida
 * (mijozning oxirgi xabaridan 24 soat) — yopiq bo'lsa sababi aytiladi.
 * Raqami yo'q odamga raqam shu yerda yoziladi: shundan keyin u bazaga
 * qo'shiladi va oddiy oqim (qo'ng'iroq, buyurtma) ishlaydi.
 */
export function InstagramChatPanel({
  request,
  canWork,
}: {
  request: OrderRequest;
  canWork: boolean;
}) {
  const { t } = useTranslation();
  const { formatDateTime } = useFormatDate();
  const { data: thread, isLoading } = useInstagramThread(request.id);
  const send = useSendInstagramMessage();
  const attachPhone = useAttachOrderRequestPhone();
  const [text, setText] = useState('');
  const [phone, setPhone] = useState('');
  const listRef = useRef<HTMLDivElement>(null);
  const open = request.status === 'pending';
  const count = thread?.messages.length ?? 0;
  const typing = !!thread?.aiTyping;
  // Instagram'dagidek: «Ko'rildi» faqat oxirgi chiquvchi xabar ostida.
  const lastOutId = [...(thread?.messages ?? [])]
    .reverse()
    .find((m) => m.direction === 'out')?.id;

  useEffect(() => {
    const el = listRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [count, typing]);

  const submit = async () => {
    const body = text.trim();
    if (!body) return;
    try {
      await send.mutateAsync({ id: request.id, text: body });
      setText('');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err));
    }
  };

  const savePhone = async () => {
    try {
      await attachPhone.mutateAsync({ id: request.id, phone });
      setPhone('');
      toast.success(t('orderRequests.instagram.phoneSaved'));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err));
    }
  };

  return (
    <div className="grid gap-2 rounded-lg border border-border/70 bg-muted/30 p-2.5">
      <div
        ref={listRef}
        className="grid max-h-72 gap-1.5 overflow-y-auto pr-1"
      >
        {isLoading ? (
          <p className="text-xs text-muted-foreground">…</p>
        ) : count === 0 ? (
          <p className="text-xs text-muted-foreground">
            {t('orderRequests.instagram.empty')}
          </p>
        ) : (
          thread!.messages.map((m) => (
            <div
              key={m.id}
              className={cn(
                'max-w-[85%] rounded-2xl px-3 py-1.5 text-sm',
                m.direction === 'in'
                  ? 'justify-self-start rounded-bl-sm bg-background shadow-sm'
                  : 'justify-self-end rounded-br-sm bg-primary text-primary-foreground',
              )}
            >
              {m.text ? (
                <p className="whitespace-pre-wrap break-words">{m.text}</p>
              ) : null}
              {m.attachments.map((a, i) =>
                a.url && a.type === 'image' ? (
                  <a key={i} href={a.url} target="_blank" rel="noreferrer">
                    <img
                      src={a.url}
                      alt=""
                      className="mt-1 max-h-40 rounded-lg object-cover"
                    />
                  </a>
                ) : (
                  <p key={i} className="flex items-center gap-1 text-xs opacity-80">
                    <ImageIcon className="size-3.5" />
                    {t('orderRequests.instagram.attachment')}
                  </p>
                ),
              )}
              <p
                className={cn(
                  'mt-0.5 flex items-center gap-1 text-[10px]',
                  m.direction === 'in'
                    ? 'text-muted-foreground'
                    : 'text-primary-foreground/70',
                )}
              >
                {m.byAi ? (
                  <>
                    <Sparkles className="size-3" />
                    {t('orderRequests.instagram.aiLabel')} ·{' '}
                  </>
                ) : null}
                {formatDateTime(m.sentAt)}
                {m.id === lastOutId && m.readAt ? (
                  <> · {t('orderRequests.instagram.seen')}</>
                ) : null}
              </p>
            </div>
          ))
        )}
        {typing ? (
          <div className="flex items-center gap-1.5 justify-self-end rounded-2xl rounded-br-sm bg-primary/10 px-3 py-2 text-xs text-primary">
            <Sparkles className="size-3.5" />
            {t('orderRequests.instagram.aiTyping')}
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

      {open && thread?.aiActive ? (
        <p className="flex items-start gap-1.5 text-xs text-muted-foreground">
          <Sparkles className="mt-0.5 size-3.5 shrink-0 text-primary" />
          {t('orderRequests.instagram.aiActive')}
        </p>
      ) : null}

      {open && canWork ? (
        thread?.canReply ? (
          <div className="flex items-end gap-2">
            <Textarea
              rows={2}
              value={text}
              maxLength={900}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  void submit();
                }
              }}
              placeholder={t('orderRequests.instagram.placeholder')}
              className="min-h-0 bg-background"
            />
            <Button
              size="icon"
              onClick={() => void submit()}
              disabled={!text.trim() || send.isPending}
              aria-label={t('orderRequests.instagram.send')}
            >
              <Send className="size-4" />
            </Button>
          </div>
        ) : thread ? (
          <InfoCallout tone="info">
            {t('orderRequests.instagram.windowClosed', {
              hours: thread.replyWindowHours,
            })}
          </InfoCallout>
        ) : null
      ) : null}

      {open && canWork && !request.customer.phoneNumber ? (
        <div className="grid gap-1">
          <label className="text-xs font-medium text-muted-foreground">
            {t('orderRequests.instagram.phoneLabel')}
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
              disabled={phone.replace(/\D/g, '').length < 9 || attachPhone.isPending}
            >
              {t('orderRequests.instagram.phoneSave')}
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
