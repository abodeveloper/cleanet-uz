import { useState } from 'react';
import {
  Check,
  Copy,
  CornerDownRight,
  Loader2,
  Pause,
  RotateCw,
  ThumbsDown,
  ThumbsUp,
  Volume2,
} from 'lucide-react';
import { HintTooltip } from '@/components/common';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useTranslation } from '@/i18n';
import { aiAssistantApi } from '@/modules/ai-assistant/api';
import { useAssistantSpeak } from '@/modules/ai-assistant/use-assistant-speak';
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
 * nusxa olish, tinglash (TTS), baho (👍/👎), ostida taklif savollar.
 */
export function AssistantMessageFooter({
  message,
  isLast,
  busy,
  onAsk,
  onRegenerate,
}: Props) {
  const { t, locale } = useTranslation();
  const patchMessage = useAssistantUiStore((s) => s.patchMessage);
  const suggestions = isLast ? (message.suggestions ?? []) : [];
  const logId = message.logId;
  const speak = useAssistantSpeak(locale, Boolean(message.text.trim()));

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

  const speaking = speak.phase === 'playing' || speak.phase === 'loading';

  return (
    <div className="mt-2 space-y-3">
      <div
        className={cn(
          '-ml-1.5 flex flex-wrap items-center gap-0.5 text-muted-foreground transition-opacity',
          // Eski javoblarda — faqat ustiga kelganda (sichqonchali qurilmada).
          !isLast &&
            '[@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover:opacity-100 [@media(hover:hover)]:focus-within:opacity-100',
        )}
      >
        {message.text.trim() && (
          <HintTooltip
            label={t(copied ? 'assistant.feedback.copied' : 'assistant.feedback.copy')}
          >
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
        {speak.ttsReady && message.text.trim() && (
          <>
            <HintTooltip
              label={t(
                speaking
                  ? 'assistant.voice.speakStop'
                  : speak.phase === 'error'
                    ? 'assistant.voice.speakFailed'
                    : 'assistant.voice.speak',
              )}
            >
              <button
                type="button"
                aria-label={t(
                  speaking
                    ? 'assistant.voice.speakStop'
                    : 'assistant.voice.speak',
                )}
                disabled={busy}
                onClick={() => {
                  speak.clearError();
                  speak.toggle(message.text);
                }}
                className={cn(iconButton, speaking && 'text-primary')}
              >
                {speak.phase === 'loading' ? (
                  <Loader2 className="size-3.5 animate-spin" />
                ) : speaking ? (
                  <Pause className="size-3.5" />
                ) : (
                  <Volume2 className="size-3.5" />
                )}
              </button>
            </HintTooltip>
            <Select value={speak.voice} onValueChange={speak.setVoice}>
              <SelectTrigger
                aria-label={t('assistant.voice.speakVoice')}
                className="h-7 w-auto gap-1 border-0 bg-transparent px-1.5 text-[11px] shadow-none hover:bg-muted"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {speak.voices.map((v) => (
                  <SelectItem key={v} value={v}>
                    {v.includes('Madina')
                      ? t('assistant.voice.speakMadina')
                      : v.includes('Sardor')
                        ? t('assistant.voice.speakSardor')
                        : v}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </>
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
