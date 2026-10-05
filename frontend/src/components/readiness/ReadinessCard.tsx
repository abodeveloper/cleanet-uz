import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertOctagon,
  CheckCircle2,
  ChevronRight,
  CircleDashed,
  ClipboardCheck,
  Sparkles,
} from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { appToast } from '@/lib/app-toast';
import { useTranslation } from '@/i18n';
import {
  READINESS_HREF,
  READINESS_REVIEWABLE,
  readinessMissingText,
  useReadiness,
  useReviewReadiness,
  type ReadinessItem,
} from '@/modules/readiness';

const LEVEL_ORDER = { blocker: 0, review: 1, optional: 2 } as const;

/**
 * Rahbarga korxonaning ISHGA TAYYORLIGI. Hammasi tayyor bo'lsa karta
 * butunlay yo'qoladi — doim turadigan banner shovqinga aylanardi.
 *
 * To'siq darajasidagi bandni «ko'rib chiqdim» bilan yopib bo'lmaydi: u
 * sozlanmaguncha tizim o'sha nuqtada ishni to'xtatadi.
 */
export function ReadinessCard() {
  const { t } = useTranslation();
  const { data } = useReadiness(true);
  const [showDone, setShowDone] = useState(false);

  if (!data || data.done === data.total) return null;

  const items = [...data.items].sort(
    (a, b) => LEVEL_ORDER[a.level] - LEVEL_ORDER[b.level],
  );
  const pending = items.filter((i) => !i.done && i.level !== 'optional');
  const optional = items.filter((i) => !i.done && i.level === 'optional');
  const done = items.filter((i) => i.done);
  const percent = Math.round((data.done / Math.max(1, data.total)) * 100);

  return (
    <Card>
      <CardContent className="space-y-4 p-4 sm:p-5">
        <div className="flex items-start gap-3">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary">
            <ClipboardCheck className="size-5" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-baseline justify-between gap-x-3">
              <h2 className="text-base font-semibold">{t('readiness.title')}</h2>
              <span className="text-sm text-muted-foreground tabular-nums">
                {t('readiness.progress', { done: data.done, total: data.total })}
              </span>
            </div>
            <p className="text-sm text-muted-foreground">
              {data.blockersLeft > 0
                ? t('readiness.subtitleBlocked', { count: data.blockersLeft })
                : t('readiness.subtitle')}
            </p>
            <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-muted">
              <div
                className="h-full rounded-full bg-primary transition-all"
                style={{ width: `${percent}%` }}
              />
            </div>
          </div>
        </div>

        <ul className="divide-y rounded-md border">
          {pending.map((item) => (
            <ReadinessRow key={item.key} item={item} />
          ))}
        </ul>

        {optional.length > 0 && (
          <div className="space-y-2">
            <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
              {t('readiness.level.optional')}
            </p>
            <ul className="divide-y rounded-md border">
              {optional.map((item) => (
                <ReadinessRow key={item.key} item={item} />
              ))}
            </ul>
          </div>
        )}

        {done.length > 0 && (
          <div>
            <button
              type="button"
              className="text-sm text-muted-foreground underline-offset-4 hover:underline"
              onClick={() => setShowDone((v) => !v)}
            >
              {t('readiness.showDone', { count: done.length })}
            </button>
            {showDone && (
              <ul className="mt-2 divide-y rounded-md border">
                {done.map((item) => (
                  <ReadinessRow key={item.key} item={item} />
                ))}
              </ul>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function ReadinessRow({ item }: { item: ReadinessItem }) {
  const { t } = useTranslation();
  const review = useReviewReadiness();
  const canReview = READINESS_REVIEWABLE.includes(item.key);
  const detail = readinessMissingText(item, t);

  const Icon = item.done
    ? CheckCircle2
    : item.level === 'blocker'
      ? AlertOctagon
      : item.level === 'optional'
        ? Sparkles
        : CircleDashed;

  const toggle = (reviewed: boolean) =>
    review.mutate(
      { key: item.key, reviewed },
      { onError: (e) => appToast.fromError(e) },
    );

  return (
    <li className="flex flex-col gap-2 p-3 sm:flex-row sm:items-center sm:gap-3">
      <div className="flex min-w-0 flex-1 items-start gap-2.5">
        <Icon
          className={cn(
            'mt-0.5 size-4 shrink-0',
            item.done
              ? 'text-emerald-600 dark:text-emerald-400'
              : item.level === 'blocker'
                ? 'text-red-600 dark:text-red-400'
                : 'text-muted-foreground',
          )}
        />
        <div className="min-w-0">
          <p className={cn('text-sm font-medium', item.done && 'text-muted-foreground')}>
            {t(`readiness.items.${item.key}.title`)}
            {item.level === 'blocker' && !item.done && (
              <span className="ml-2 text-xs font-normal text-red-600 dark:text-red-400">
                {t('readiness.level.blocker')}
              </span>
            )}
            {item.reviewed && (
              <span className="ml-2 text-xs font-normal text-muted-foreground">
                {t('readiness.reviewed')}
              </span>
            )}
          </p>
          {!item.done && (
            <p className="text-xs text-muted-foreground">
              {t(`readiness.items.${item.key}.hint`)}
            </p>
          )}
          {!item.done && detail && (
            <p className="mt-0.5 text-xs text-foreground/80">{detail}</p>
          )}
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-2 pl-6 sm:pl-0">
        {canReview && !item.done && (
          <Button
            size="sm"
            variant="ghost"
            disabled={review.isPending}
            onClick={() => toggle(true)}
          >
            {t('readiness.actions.review')}
          </Button>
        )}
        {item.reviewed && (
          <Button
            size="sm"
            variant="ghost"
            disabled={review.isPending}
            onClick={() => toggle(false)}
          >
            {t('readiness.actions.unreview')}
          </Button>
        )}
        {!item.done && (
          <Button size="sm" variant="outline" asChild>
            <Link to={READINESS_HREF[item.key]}>
              {t('readiness.actions.open')}
              <ChevronRight className="size-3.5" />
            </Link>
          </Button>
        )}
      </div>
    </li>
  );
}
