import { useState } from 'react';
import { Check, Copy, CornerDownRight, RotateCw, ThumbsDown, ThumbsUp } from 'lucide-react';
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
  /** Javobni qayta yaratish — faqat oxirgi javobda. */
  onRegenerate?: () => void;
};

/**
 * AI javobi ostidagi qator (ChatGPT/Claude naqshi): avval amallar —
 * nusxa olish va baho (👍/👎 — jurnalga, sifatni o'lchash uchun), ostida
 * taklif savollar (bosilsa yuboriladi). Eski javoblarda amallar faqat
 * sichqoncha ustiga kelganda ko'rinadi (telefonda — doim). Baho xatosi
 * xodimni bezovta qilmaydi: belgi qoladi, keyingi bosishda qayta yuboriladi.
 */
export function AssistantMessageFooter({
  message,
  isLast,
  busy,
  onAsk,
  onRegenerate,
}: Props) {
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

  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(message.text.replace(/\*\*/g, ''));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      /* brauzer ruxsat bermadi — jim */
    }
  };

  const iconButton =
    'flex size-7 items-center justify-center rounded-md transition-colors hover:bg-muted hover:text-foreground';

  return (
    <div className="mt-2 space-y-3">
      <div
        className={cn(
          '-ml-1.5 flex items-center gap-0.5 text-muted-foreground transition-opacity',
          // Eski javoblarda — faqat ustiga kelganda (sichqonchali qurilmada).
          !isLast &&
            '[@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover:opacity-100 [@media(hover:hover)]:focus-within:opacity-100',
        )}
      >
        {message.text.trim() && (
        <HintTooltip label={t(copied ? 'assistant.feedback.copied' : 'assistant.feedback.copy')}>
          <button
            type="button"
            aria-label={t('assistant.feedback.copy')}
            onClick={() => void copy()}
            className={iconButton}
          >
            {copied ? (
              <Check className="size-3.5 text-emerald-600 dark:text-emerald-400" />
            ) : (
              <Copy className="size-3.5" />
            )}
          </button>
        </HintTooltip>
        )}
        {onRegenerate && !busy && (
          <HintTooltip label={t('assistant.feedback.regenerate')}>
            <button
              type="button"
              aria-label={t('assistant.feedback.regenerate')}
              onClick={onRegenerate}
              className={iconButton}
            >
              <RotateCw className="size-3.5" />
            </button>
          </HintTooltip>
        )}
        {logId &&
          ([1, -1] as const).map((rating) => {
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
                    iconButton,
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
      {suggestions.length > 0 && (
        <div className="flex flex-col items-start gap-1.5">
          {suggestions.map((q) => (
            <button
              key={q}
              type="button"
              disabled={busy}
              onClick={() => onAsk(q)}
              // Oq, ramkali, o'qli — kulrang savol pufagidan farq qilsin
              // (kulrangda foydalanuvchi yozgan savolga o'xshab qolardi).
              className="inline-flex max-w-full items-start gap-1.5 rounded-xl border border-border bg-card px-3 py-1.5 text-left text-[13px] leading-snug text-foreground transition-colors hover:border-primary/40 hover:bg-primary/5 disabled:opacity-50"
            >
              <CornerDownRight className="mt-0.5 size-3.5 shrink-0 text-muted-foreground" />
              <span>{q}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
