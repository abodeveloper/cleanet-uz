import {
  Ban,
  CircleAlert,
  Clock,
  Gauge,
  Hourglass,
  KeyRound,
  RotateCw,
  ServerCrash,
  WifiOff,
  type LucideIcon,
} from 'lucide-react';
import { useTranslation } from '@/i18n';
import {
  limitMessageKey,
  type AskErrorKind,
  type AskErrorView,
} from '@/modules/ai-assistant/ask-error';
import { cn } from '@/lib/utils';
import { AiUsageLink } from './AssistantLimitNotice';

const ICON: Record<AskErrorKind, LucideIcon> = {
  limit: Gauge,
  disabled: Ban,
  ownKey: KeyRound,
  timeout: Hourglass,
  network: WifiOff,
  busy: Clock,
  paused: Clock,
  server: ServerCrash,
  generic: CircleAlert,
};

/** Kutish bilan hal bo'ladiganlari — sariq; qolgani — qizil. */
const WAIT_KINDS: AskErrorKind[] = ['limit', 'busy', 'paused', 'timeout'];

type Props = {
  /** Xato turi; eski yozuvlarda yo'q — umumiy xato bo'lib ko'rsatiladi. */
  error?: AskErrorView;
  /** Eski yozuvlardagi xom matn. */
  text: string;
  /** «Qayta urinish» — faqat oxirgi xatoda va foyda beradigan turda. */
  onRetry?: () => void;
  onNavigate?: () => void;
  /** Chegara xatosi, lekin chegara endi to'smaydi (oshirildi / kun almashdi). */
  limitLifted?: boolean;
  /** Sabab va havola yozish maydoni tepasida turibdi — bu yerda takrorlanmaydi. */
  limitShownBelow?: boolean;
};

/**
 * AI javobi o'rnidagi XATO — turiga qarab sarlavha, keyingi qadam va
 * «Qayta urinish». Server aytgan aniq sabab (chegara, kalit) bo'lsa — o'sha.
 */
export function AssistantErrorNotice({
  error,
  text,
  onRetry,
  onNavigate,
  limitLifted,
  limitShownBelow,
}: Props) {
  const { t } = useTranslation();
  const kind = error?.kind ?? 'generic';
  const Icon = ICON[kind];
  // Chegara, kalit va boshqa server xatosida server aniq sababni aytadi.
  // Chegara — kim qo'ygani bo'yicha aniq xabar (son bilan).
  const info = error?.limitInfo;
  const limitKey = info ? limitMessageKey(info) : null;
  const serverText = error ? error.detail : text;
  const body = limitKey
    ? t(`assistant.limit.${limitKey}.body` as 'assistant.limit.monthly.body')
    : (kind === 'limit' || kind === 'ownKey' || kind === 'generic') && serverText
      ? serverText
      : t(`assistant.errors.${kind}.body` as 'assistant.errors.generic.body');
  const title = limitKey
    ? t(`assistant.limit.${limitKey}.title` as 'assistant.limit.monthly.title', {
        limit: info?.limit ?? '',
      })
    : t(`assistant.errors.${kind}.title` as 'assistant.errors.generic.title');

  return (
    <div className="flex gap-3 rounded-lg border border-border bg-muted/40 px-3.5 py-3">
      <span
        className={cn(
          'mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-md',
          WAIT_KINDS.includes(kind)
            ? 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
            : 'bg-destructive/10 text-destructive',
        )}
      >
        <Icon className="size-4" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-[14px] font-medium leading-snug text-foreground">
          {title}
        </p>
        {limitShownBelow ? null : (
          <p className="mt-0.5 text-[13px] leading-relaxed text-muted-foreground">{body}</p>
        )}
        {kind === 'limit' && limitLifted ? (
          <p className="mt-1 text-[13px] font-medium text-foreground">
            {t('assistant.limit.lifted')}
          </p>
        ) : kind === 'limit' && info?.isOwner && !limitShownBelow ? (
          <AiUsageLink onNavigate={onNavigate} />
        ) : null}
        {onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="mt-2 inline-flex items-center gap-1.5 rounded-md border border-border bg-card px-2.5 py-1 text-[13px] font-medium text-foreground transition-colors hover:bg-muted"
          >
            <RotateCw className="size-3.5" />
            {t('assistant.errors.retry')}
          </button>
        )}
      </div>
    </div>
  );
}
