import { Lock, PhoneCall, Send } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { useTranslation } from '@/i18n';
import { toTelHref } from '@/lib/phone';
import { cn } from '@/lib/utils';

/**
 * Murojaatdagi BITTA yozish maydoni (2026-11-20): tepada ikki tab —
 * «Mijozga yozish» va «Ichki izoh» (sariq). Tablar doim ko'rinadi; mijozga
 * yozib bo'lmasa (bot ulanmagan, telefon murojaati) «Mijozga yozish» tabida
 * bitta qator sabab va «Qo'ng'iroq qilish». Ilgari rejim tugmalari maydon
 * ostida kichik matn edi va yozib bo'lmaganda jim yo'qolib, ustida alohida
 * izoh bloki chiqardi. Telegram va Instagram bir xil ko'rinishda.
 */
export function ChatComposer({
  mode,
  onMode,
  canReply,
  loading = false,
  cannotReplyText,
  phone,
  text,
  onText,
  onSubmit,
  busy,
  quickReplies = [],
  replyMaxLength = 3500,
  placeholder,
  onKeyDownExtra,
  children,
}: {
  mode: 'reply' | 'note';
  onMode: (m: 'reply' | 'note') => void;
  canReply: boolean;
  /** Yozishma hali yuklanmoqda — «yozib bo'lmaydi» deb aytilmaydi. */
  loading?: boolean;
  cannotReplyText: string;
  phone?: string | null;
  text: string;
  onText: (v: string) => void;
  onSubmit: () => void;
  busy: boolean;
  quickReplies?: { id: string; title: string; text: string }[];
  replyMaxLength?: number;
  placeholder?: string;
  /** Instagram «/» tez javob ro'yxati — Enter'ni o'zi ushlasa `true`. */
  onKeyDownExtra?: (e: React.KeyboardEvent<HTMLTextAreaElement>) => boolean;
  /** Maydon ustida qo'shimcha (masalan «/» tez javoblar ro'yxati). */
  children?: React.ReactNode;
}) {
  const { t } = useTranslation();
  const note = mode === 'note';
  const blocked = !note && !canReply && !loading;
  const tel = toTelHref(phone);

  return (
    <div
      className={cn(
        'grid gap-2 rounded-xl border bg-background p-2',
        note ? 'border-amber-300/70 dark:border-amber-500/40' : 'border-border',
      )}
    >
      <div role="tablist" className="flex gap-1 border-b border-border/60 pb-1.5">
        {(['reply', 'note'] as const).map((m) => (
          <button
            key={m}
            type="button"
            role="tab"
            aria-selected={mode === m}
            onClick={() => onMode(m)}
            className={cn(
              'flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors',
              mode === m
                ? m === 'note'
                  ? 'bg-amber-100 text-amber-900 dark:bg-amber-500/20 dark:text-amber-200'
                  : 'bg-muted text-foreground'
                : 'text-muted-foreground hover:text-foreground',
            )}
          >
            {m === 'note' ? <Lock className="size-3" /> : null}
            {t(`orderRequests.inbox.mode.${m}`)}
          </button>
        ))}
      </div>

      {blocked ? (
        <div className="flex flex-wrap items-center gap-2 px-1 py-1">
          <p className="min-w-0 flex-1 text-sm text-muted-foreground">{cannotReplyText}</p>
          {tel ? (
            <Button size="sm" asChild>
              <a href={tel}>
                <PhoneCall className="size-4" />
                {t('orderRequests.inbox.cannotReply.call')}
              </a>
            </Button>
          ) : null}
        </div>
      ) : (
        <>
          {!note && quickReplies.length ? (
            <div className="flex flex-wrap gap-1.5">
              {quickReplies.map((q) => (
                <button
                  key={q.id}
                  type="button"
                  onClick={() => onText(q.text)}
                  className="rounded-full border border-border bg-muted/50 px-2.5 py-0.5 text-xs hover:bg-muted"
                >
                  {q.title}
                </button>
              ))}
            </div>
          ) : null}
          {children}
          <Textarea
            rows={2}
            value={text}
            maxLength={note ? 2000 : replyMaxLength}
            onChange={(e) => onText(e.target.value)}
            onKeyDown={(e) => {
              if (onKeyDownExtra?.(e)) return;
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                onSubmit();
              }
            }}
            placeholder={
              note
                ? t('orderRequests.inbox.notePlaceholder')
                : (placeholder ?? t('orderRequests.instagram.placeholder'))
            }
            className={cn(
              'min-h-0 resize-none border-0 shadow-none focus-visible:ring-0',
              note && 'bg-amber-50 dark:bg-amber-500/10',
            )}
          />
          <div className="flex justify-end">
            <Button size="sm" onClick={onSubmit} disabled={!text.trim() || busy || (!note && loading)}>
              <Send className="size-4" />
              {note ? t('orderRequests.inbox.saveNote') : t('orderRequests.instagram.send')}
            </Button>
          </div>
        </>
      )}
    </div>
  );
}
