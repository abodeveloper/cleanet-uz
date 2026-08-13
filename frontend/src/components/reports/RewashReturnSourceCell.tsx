import { Badge } from '@/components/ui/badge';
import { useTranslation } from '@/i18n';
import { useLabels } from '@/i18n/useLabels';
import { cn } from '@/lib/utils';

/** Qayta yuvish — kim ochgani (sex: mijoz/sex; joyida: ochgan xodim). */
export function RewashReturnSourceCell({
  returnSource,
  returnedByRole,
  returnedByName,
  variant = 'workshop',
  className,
}: {
  returnSource?: 'client' | 'shop' | null;
  returnedByRole?: string | null;
  returnedByName?: string | null;
  variant?: 'workshop' | 'on_site';
  className?: string;
}) {
  const { t } = useTranslation();
  const { roles } = useLabels();

  const whoParts: string[] = [];
  if (returnedByName) whoParts.push(returnedByName);
  if (returnedByRole) {
    whoParts.push(roles[returnedByRole] ?? returnedByRole);
  }
  const who = whoParts.join(' · ');

  if (variant === 'on_site') {
    const roleLabel = returnedByRole
      ? (roles[returnedByRole] ?? returnedByRole)
      : t('reports.workforce.returnOpenedOnSite');
    return (
      <div className={cn('min-w-[10rem] space-y-1', className)}>
        <Badge
          variant="warning"
          className="h-auto max-w-full whitespace-normal rounded-md px-2 py-0.5 text-left font-normal leading-snug"
        >
          {roleLabel}
        </Badge>
        {returnedByName ? (
          <p className="text-[11px] leading-snug break-words text-muted-foreground">
            {t('reports.workforce.openedBy', { who: returnedByName })}
          </p>
        ) : null}
      </div>
    );
  }

  const source = returnSource ?? 'client';
  const sourceLabel =
    source === 'shop'
      ? t('reports.workforce.returnFromShop')
      : t('reports.workforce.returnFromClient');

  return (
    <div className={cn('min-w-[10rem] space-y-1', className)}>
      <Badge
        variant={source === 'shop' ? 'muted' : 'warning'}
        className="h-auto max-w-full whitespace-normal rounded-md px-2 py-0.5 text-left font-normal leading-snug"
      >
        {sourceLabel}
      </Badge>
      {who ? (
        <p className="text-[11px] leading-snug break-words text-muted-foreground">
          {t('reports.workforce.returnedBy', { who })}
        </p>
      ) : null}
    </div>
  );
}
