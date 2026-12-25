import { Gauge, Settings2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useTranslation } from '@/i18n';
import { limitMessageKey, type AskLimitInfo } from '@/modules/ai-assistant/ask-error';

/** Rahbar sarf, ulush va chegaralarni shu yerda ko'radi. */
export const AI_USAGE_HREF = '/settings?tab=company-ai';

/** Rahbarga «Sarf va chegaralar» havolasi (xodimga — yo'q: u sozlamani ko'rmaydi). */
export function AiUsageLink({
  onNavigate,
  inline = false,
}: {
  onNavigate?: () => void;
  inline?: boolean;
}) {
  const { t } = useTranslation();
  return (
    <Link
      to={AI_USAGE_HREF}
      onClick={() => onNavigate?.()}
      className={
        inline
          ? 'whitespace-nowrap font-medium text-primary hover:underline'
          : 'mt-1.5 inline-flex items-center gap-1 text-[12.5px] font-medium text-primary hover:underline'
      }
    >
      {inline ? null : <Settings2 className="size-3.5" />}
      {t('assistant.limit.usageLink')}
    </Link>
  );
}

/**
 * Chegara tugadi — yozish maydoni kartasining TEPA qatori (Claude/ChatGPT
 * naqshi): ikonka, nima bo'ldi, nega va qachon; o'ngda rahbarga
 * «Sarf va chegaralar». Rang faqat ikonkada — qator sokin.
 */
export function AssistantLimitNotice({
  info,
  onNavigate,
}: {
  info: AskLimitInfo;
  onNavigate?: () => void;
}) {
  const { t } = useTranslation();
  const key = limitMessageKey(info);
  return (
    <>
      <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-amber-500/15 text-amber-600 dark:text-amber-400">
        <Gauge className="size-4" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-[13.5px] font-semibold leading-snug text-foreground">
          {t(`assistant.limit.${key}.title` as 'assistant.limit.monthly.title', {
            limit: info.limit ?? '',
          })}
        </p>
        <p className="mt-0.5 text-[12.5px] leading-snug text-muted-foreground">
          {t(`assistant.limit.${key}.body` as 'assistant.limit.monthly.body')}
        </p>
        {info.reason === 'user_daily' || info.reason === 'company_monthly' ? (
          <p className="mt-1 text-[12.5px] leading-snug text-foreground">
            {t('assistant.limit.commands')}
          </p>
        ) : null}
      </div>
      {info.isOwner ? (
        <Link
          to={AI_USAGE_HREF}
          onClick={() => onNavigate?.()}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-md border border-border bg-card px-3 py-1.5 text-[12.5px] font-medium text-foreground shadow-xs transition-colors hover:bg-muted"
        >
          <Settings2 className="size-3.5" />
          {t('assistant.limit.usageLink')}
        </Link>
      ) : null}
    </>
  );
}
