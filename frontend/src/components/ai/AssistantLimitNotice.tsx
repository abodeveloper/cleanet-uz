import { Gauge, Settings2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import { InfoCallout } from '@/components/common';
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
 * Chegara tugadi — yozish maydoni ustida. Bitta ko'rinish (`InfoCallout`):
 * sarlavha, NEGA (kim qo'ygan chegara) va rahbarga sarfni ko'rish yo'li.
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
    <InfoCallout tone="warning" size="sm" icon={Gauge}>
      <span className="font-semibold text-foreground">
        {t(`assistant.limit.${key}.title` as 'assistant.limit.monthly.title', {
          limit: info.limit ?? '',
        })}
      </span>
      {' — '}
      {t(`assistant.limit.${key}.body` as 'assistant.limit.monthly.body')}
      {info.isOwner ? (
        <>
          {' '}
          <AiUsageLink onNavigate={onNavigate} inline />
        </>
      ) : null}
    </InfoCallout>
  );
}
