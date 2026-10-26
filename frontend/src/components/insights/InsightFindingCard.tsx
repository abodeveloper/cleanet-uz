import { Link } from 'react-router-dom';
import { AlertTriangle, CheckCircle2, Eye, Info, Sparkles } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { useFormatDate, useTranslation } from '@/i18n';
import { cn } from '@/lib/utils';
import { findingAgeDays, type InsightFinding } from '@/modules/insights';

const SEVERITY_STYLE: Record<
  InsightFinding['severity'],
  { stripe: string; icon: typeof AlertTriangle; badge: 'danger' | 'warning' | 'info' }
> = {
  critical: { stripe: 'border-l-red-500', icon: AlertTriangle, badge: 'danger' },
  warning: { stripe: 'border-l-amber-500', icon: AlertTriangle, badge: 'warning' },
  info: { stripe: 'border-l-sky-500', icon: Info, badge: 'info' },
};

/**
 * Bitta topilma: nima (sarlavha), isboti (raqamlar), nima qilish kerak va
 * qachondan beri. «Ko'rdim» — ertalabki xabarda takrorlanmaydi; «AI'dan
 * so'rash» — yordamchi aynan shu muammoni sababi bilan tushuntiradi.
 */
export function InsightFindingCard({
  finding,
  onAcknowledge,
  acknowledging,
  onAsk,
}: {
  finding: InsightFinding;
  onAcknowledge?: () => void;
  acknowledging?: boolean;
  onAsk?: () => void;
}) {
  const { t } = useTranslation();
  const { formatDate } = useFormatDate();
  const style = SEVERITY_STYLE[finding.severity];
  const Icon = style.icon;
  const resolved = finding.status === 'resolved';
  const age = findingAgeDays(finding.firstSeenAt);

  return (
    <Card className={cn('border-l-4', resolved ? 'border-l-emerald-500' : style.stripe)}>
      <CardContent className="space-y-3 p-4">
        <div className="flex items-start gap-3">
          <span
            className={cn(
              'mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full',
              resolved
                ? 'bg-emerald-100 text-emerald-600 dark:bg-emerald-950/40 dark:text-emerald-400'
                : finding.severity === 'critical'
                  ? 'bg-red-100 text-red-600 dark:bg-red-950/40 dark:text-red-400'
                  : 'bg-amber-100 text-amber-600 dark:bg-amber-950/40 dark:text-amber-400',
            )}
          >
            {resolved ? <CheckCircle2 className="size-4" /> : <Icon className="size-4" />}
          </span>
          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <p className="font-medium leading-snug">{finding.title}</p>
              {!resolved && (
                <Badge variant={style.badge}>
                  {t(`insights.severity.${finding.severity}`)}
                </Badge>
              )}
            </div>
            <p className="text-xs text-muted-foreground">
              {resolved
                ? t('insights.finding.resolvedOn', {
                    date: formatDate(finding.resolvedAt ?? finding.lastSeenAt),
                  })
                : age > 0
                  ? t('insights.finding.openForDays', { days: age })
                  : t('insights.finding.openToday')}
              {' · '}
              {t(`insights.area.${finding.area}`)}
            </p>
          </div>
        </div>

        {finding.facts.length > 0 && (
          <ul className="space-y-1 pl-11 text-sm text-muted-foreground">
            {finding.facts.map((fact) => (
              <li key={fact} className="list-disc">
                {fact}
              </li>
            ))}
          </ul>
        )}

        {!resolved && finding.action && (
          <p className="pl-11 text-sm">
            <span className="font-medium">{t('insights.finding.whatToDo')}</span>{' '}
            {finding.action}
          </p>
        )}

        {!resolved && (
          <div className="flex flex-wrap items-center gap-2 pl-11">
            {onAsk && (
              <Button type="button" size="sm" variant="outline" onClick={onAsk}>
                <Sparkles className="size-4" />
                {t('insights.finding.ask')}
              </Button>
            )}
            {finding.href && (
              <Button asChild size="sm" variant="ghost">
                <Link to={finding.href}>{t('insights.finding.open')}</Link>
              </Button>
            )}
            <span className="flex-1" />
            {finding.acknowledgedAt ? (
              <span className="flex items-center gap-1 text-xs text-muted-foreground">
                <Eye className="size-3.5" />
                {t('insights.finding.seenBy', {
                  name: finding.acknowledgedByName ?? '—',
                  date: formatDate(finding.acknowledgedAt),
                })}
              </span>
            ) : (
              onAcknowledge && (
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  disabled={acknowledging}
                  onClick={onAcknowledge}
                >
                  <Eye className="size-4" />
                  {t('insights.finding.acknowledge')}
                </Button>
              )
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
