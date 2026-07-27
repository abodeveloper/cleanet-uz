import { Badge } from '@/components/ui/badge';
import { useTranslation } from '@/i18n';
import { useLabels } from '@/i18n/useLabels';
import { cn } from '@/lib/utils';

/** Qayta yuvish — mijozdan yoki sexda (kim qaytargan). */
export function RewashReturnSourceCell({
  returnSource,
  returnedByRole,
  returnedByName,
  className,
}: {
  returnSource?: 'client' | 'shop' | null;
  returnedByRole?: string | null;
  returnedByName?: string | null;
  className?: string;
}) {
  const { t } = useTranslation();
  const { roles } = useLabels();

  const source = returnSource ?? 'client';
  const sourceLabel =
    source === 'shop'
      ? t('reports.workforce.returnFromShop')
      : t('reports.workforce.returnFromClient');

  const whoParts: string[] = [];
  if (returnedByName) whoParts.push(returnedByName);
  if (returnedByRole) {
    whoParts.push(roles[returnedByRole] ?? returnedByRole);
  }
  const who = whoParts.join(' · ');

  return (
    <div className={cn('min-w-0 space-y-0.5', className)}>
      <Badge
        variant={source === 'shop' ? 'muted' : 'warning'}
        className="rounded-md px-2 py-0.5 font-normal"
      >
        {sourceLabel}
      </Badge>
      {who ? (
        <p className="truncate text-[11px] text-muted-foreground" title={who}>
          {t('reports.workforce.returnedBy', { who })}
        </p>
      ) : null}
    </div>
  );
}
