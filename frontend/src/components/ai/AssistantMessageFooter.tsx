import { ThumbsDown, ThumbsUp } from 'lucide-react';
import { HintTooltip } from '@/components/common';
import { useTranslation } from '@/i18n';
import { aiAssistantApi } from '@/modules/ai-assistant/api';
import { cn } from '@/lib/utils';
import {
  useAssistantUiStore,
  type AssistantChatMessage,
} from '@/stores/assistant-ui-store';

type Props = {
  message: AssistantChatMessage;
  /** Faqat oxirgi javob ostida taklif savollar chiqadi (eskisi eskirgan). */
  isLast: boolean;
  /** Javob hali yozilmoqda yoki yangi savol ketgan — tugmalar o'chiq. */
  busy: boolean;
  onAsk: (question: string) => void;
};

/**
 * AI javobi ostidagi qator: taklif savollar (bosilsa yuboriladi) va baho
 * (👍/👎 — jurnalga, sifatni o'lchash uchun). Baho xatosi xodimni
 * bezovta qilmaydi: belgi qoladi, keyingi bosishda qayta yuboriladi.
 */
export function AssistantMessageFooter({ message, isLast, busy, onAsk }: Props) {
  const { t } = useTranslation();
  const patchMessage = useAssistantUiStore((s) => s.patchMessage);
  const suggestions = isLast ? (message.suggestions ?? []) : [];
  const logId = message.logId;

  const rate = (rating: 1 | -1) => {
    if (!logId) return;
    const next = message.feedback === rating ? undefined : rating;
    patchMessage(message.id, { feedback: next });
    if (next) void aiAssistantApi.feedback(logId, next).catch(() => undefined);
  };

  if (!logId && suggestions.length === 0) return null;

  return (
    <div className="mt-2 space-y-2">
      {suggestions.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {suggestions.map((q) => (
            <button
              key={q}
              type="button"
              disabled={busy}
              onClick={() => onAsk(q)}
              className="rounded-full border border-border/80 bg-background px-2.5 py-1 text-left text-xs leading-snug text-foreground transition-colors hover:border-primary/40 hover:bg-muted/60 disabled:opacity-50"
            >
              {q}
            </button>
          ))}
        </div>
      )}
      {logId && (
        <div className="flex items-center gap-0.5 text-muted-foreground">
          {([1, -1] as const).map((rating) => {
            const active = message.feedback === rating;
            const label = t(
              rating === 1 ? 'assistant.feedback.up' : 'assistant.feedback.down',
            );
            const Icon = rating === 1 ? ThumbsUp : ThumbsDown;
            return (
              <HintTooltip key={rating} label={label}>
                <button
                  type="button"
                  aria-label={label}
                  aria-pressed={active}
                  onClick={() => rate(rating)}
                  className={cn(
                    'flex size-7 items-center justify-center rounded-md transition-colors hover:bg-muted hover:text-foreground',
                    active &&
                      (rating === 1
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-destructive'),
                  )}
                >
                  <Icon className={cn('size-3.5', active && 'fill-current')} />
                </button>
              </HintTooltip>
            );
          })}
          {message.feedback && (
            <span className="ml-1 text-[11px]">{t('assistant.feedback.thanks')}</span>
          )}
        </div>
      )}
    </div>
  );
}
