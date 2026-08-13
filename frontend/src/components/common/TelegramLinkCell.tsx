import { cn } from '@/lib/utils';
import { formatPhoneOrDash } from '@/lib/phone';
import { Badge } from '@/components/ui/badge';
import { useTranslation } from '@/i18n';

type TelegramLinkCellProps = {
  linked: boolean;
  username?: string | null;
  linkedPhone?: string | null;
  className?: string;
};

export function TelegramLinkCell({
  linked,
  username,
  linkedPhone,
  className,
}: TelegramLinkCellProps) {
  const { t } = useTranslation();
  const handle = username?.replace(/^@/, '').trim() || null;

  if (!linked) {
    return (
      <Badge
        variant="muted"
        className={cn('w-max shrink-0 whitespace-nowrap font-normal', className)}
      >
        {t('settings.telegram.notLinked')}
      </Badge>
    );
  }

  return (
    <div className={cn('flex flex-col items-start gap-1', className)}>
      <Badge
        variant="success"
        className="w-max shrink-0 whitespace-nowrap font-normal"
      >
        {t('settings.telegram.linked')}
      </Badge>
      {handle ? (
        <a
          href={`https://t.me/${handle}`}
          target="_blank"
          rel="noopener noreferrer"
          className="whitespace-nowrap text-xs text-muted-foreground hover:text-foreground hover:underline"
          onClick={(e) => e.stopPropagation()}
        >
          @{handle}
        </a>
      ) : null}
      {linkedPhone ? (
        <span className="whitespace-nowrap text-[11px] text-muted-foreground">
          {formatPhoneOrDash(linkedPhone)}
        </span>
      ) : null}
    </div>
  );
}
