import { Star } from 'lucide-react';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import { TextWithMark } from '@/components/common/HintedLabel';
import { useTranslation } from '@/i18n';
import { cn } from '@/lib/utils';
import {
  normalizeTeamShareMembers,
  type TeamShareMemberInput,
} from '@/modules/orders/utils/team-share-display';

/** Asosiy yuvuvchi/qadoqlovchi — task kartadagi yulduzcha. */
export function LeadStar({
  label,
  className,
}: {
  label?: string;
  className?: string;
}) {
  const { t } = useTranslation();
  const tooltip = label ?? t('operations.workshop.lead');
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          className={cn(
            'tap inline-flex size-3.5 shrink-0 items-center justify-center rounded-sm text-amber-600 outline-none hover:text-amber-700 focus-visible:ring-2 focus-visible:ring-amber-500/40 dark:text-amber-400 dark:hover:text-amber-300',
            className,
          )}
          aria-label={tooltip}
        >
          <Star className="size-3 fill-current" />
        </button>
      </TooltipTrigger>
      <TooltipContent side="top">{tooltip}</TooltipContent>
    </Tooltip>
  );
}

export function TeamShareList({
  members,
  fallbackName,
  leadTooltip,
  className,
  emptyLabel = '—',
}: {
  members?: TeamShareMemberInput[];
  fallbackName?: string | null;
  leadTooltip?: string;
  className?: string;
  emptyLabel?: string;
}) {
  const { t } = useTranslation();
  const tooltip = leadTooltip ?? t('operations.workshop.lead');
  const rows = normalizeTeamShareMembers(members, fallbackName);

  if (!rows.length) {
    return (
      <span className={cn('text-muted-foreground', className)}>
        {emptyLabel}
      </span>
    );
  }

  return (
    <ul className={cn('space-y-1.5', className)}>
      {rows.map((member) => (
        <li
          key={member.key}
          className="flex min-w-0 items-center gap-1.5 leading-snug"
        >
          <span
            className={cn(
              'min-w-0 break-words',
              member.isLead
                ? 'font-medium text-foreground'
                : 'text-muted-foreground',
            )}
          >
            {member.isLead ? (
              <TextWithMark text={member.name}>
                <LeadStar label={tooltip} className="ml-1.5 align-[-0.1em]" />
              </TextWithMark>
            ) : (
              member.name
            )}
          </span>
          {member.shareLabel ? (
            <span className="ml-auto shrink-0 tabular-nums text-xs text-muted-foreground">
              {member.shareLabel}
            </span>
          ) : null}
        </li>
      ))}
    </ul>
  );
}
