import { Link } from 'react-router-dom';
import { ArrowRight, PackageX } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useFormatDate, useTranslation } from '@/i18n';
import { usefulLossReason } from '@/modules/losses';
import { surfaceDestructive } from '@/lib/semantic-surfaces';
import { cn } from '@/lib/utils';

interface Props {
  lostReason?: string | null;
  lostFromStatus?: string | null;
  lostAt?: string | null;
  statusLabel: string;
  resolution: {
    caseId?: string;
    unresolved: boolean;
  };
}

/**
 * Buyum sahifasidagi YO'QOTISH chizig'i — holat + ish joyiga havola.
 *
 * Tovon/jarima BU YERDA YO'Q: ular `/losses/:id` da. Uzun «mijoz
 * to'lamaydi» matni ham yo'q — belgi va ish sahifasi yetarli.
 */
export function LossResolutionCard({
  lostReason,
  lostFromStatus,
  lostAt,
  statusLabel,
  resolution,
}: Props) {
  const { t } = useTranslation();
  const { formatDateTime } = useFormatDate();
  const reason = usefulLossReason(lostReason);

  return (
    <div className={cn(surfaceDestructive(), 'rounded-xl px-4 py-3.5')}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="flex size-8 items-center justify-center rounded-lg bg-red-500/10 text-red-700 dark:text-red-300">
              <PackageX className="size-4" aria-hidden />
            </span>
            <p className="text-sm font-semibold">
              {t('itemDetail.loss.title')}
            </p>
            {resolution.unresolved ? (
              <Badge variant="warning">{t('itemDetail.loss.unresolved')}</Badge>
            ) : (
              <Badge variant="muted">{t('itemDetail.loss.resolved')}</Badge>
            )}
          </div>

          <dl className="grid gap-x-6 gap-y-1.5 text-sm sm:grid-cols-2">
            {reason ? (
              <div className="sm:col-span-2">
                <dt className="text-xs text-muted-foreground">
                  {t('itemDetail.loss.reason')}
                </dt>
                <dd className="mt-0.5 leading-snug">{reason}</dd>
              </div>
            ) : null}
            {lostFromStatus ? (
              <div>
                <dt className="text-xs text-muted-foreground">
                  {t('itemDetail.loss.lastStage')}
                </dt>
                <dd className="mt-0.5">{statusLabel}</dd>
              </div>
            ) : null}
            {lostAt ? (
              <div>
                <dt className="text-xs text-muted-foreground">
                  {t('itemDetail.loss.at')}
                </dt>
                <dd className="mt-0.5 tabular-nums">{formatDateTime(lostAt)}</dd>
              </div>
            ) : null}
          </dl>
        </div>

        {resolution.caseId ? (
          <Button asChild size="sm" className="shrink-0 gap-1.5">
            <Link to={`/losses/${resolution.caseId}`}>
              {resolution.unresolved
                ? t('itemDetail.loss.openCase')
                : t('itemDetail.loss.openCaseClosed')}
              <ArrowRight className="size-3.5" />
            </Link>
          </Button>
        ) : null}
      </div>
    </div>
  );
}
