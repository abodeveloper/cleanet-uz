import { Clock, MapPin, User, Users } from 'lucide-react';
import { Link } from 'react-router-dom';
import { DeadlineBadge } from '@/components/orders/DeadlineBadge';
import { ItemPhysicalLocationInline } from '@/components/orders/PhysicalLocationList';
import { LeadStar } from '@/components/orders/TeamShareList';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useTranslation } from '@/i18n';
import { surfaceWarning } from '@/lib/semantic-surfaces';
import { formatDurationMinutes } from '@/lib/stage-duration';
import { cn } from '@/lib/utils';
import type { WorkshopItemCard } from '@/modules/operations';
import { formatShortId } from '@/modules/orders';
import { collectItemPhysicalLocations } from '@/modules/orders/utils/physical-locations';
import { DryingStatus } from '@/pages/tasks/DryingStatus';
import { formatItemMeasure } from '@/pages/tasks/task-card.utils';
import { OrderBadges } from '@/pages/tasks/taskCardParts';
import { useAuthStore } from '@/stores/auth-store';

function formatShareValue(share: string) {
  const n = Number(share);
  if (Number.isNaN(n)) return share;
  return n <= 1 ? `${Math.round(n * 100)}%` : share;
}

/** Rahbar doskasidagi buyum: kimniki, qayerda turibdi, qancha vaqtdan beri. */
export function ItemChip({
  item,
  onAssign,
  onManage,
}: {
  item: WorkshopItemCard;
  onAssign: (item: WorkshopItemCard) => void;
  onManage: (item: WorkshopItemCard) => void;
}) {
  const { t } = useTranslation();
  // Tayinlash va jamoa — faqat rahbarda, server ham shunday: operatorga
  // chiqqan tugma doim rad etilardi.
  const owner = useAuthStore((s) => s.user?.role) === 'company_admin';
  const active = item.itemStatus === 'washing' || item.itemStatus === 'packaging';
  const urgent = item.isUrgent;
  const express = item.orderType === 'express';
  const accent =
    item.isStuck || item.isRewash
      ? 'border-l-red-500'
      : urgent
        ? 'border-l-red-600'
        : express
          ? 'border-l-amber-500'
          : 'border-l-border';
  const dueSoon = item.urgency === 'today' || item.urgency === 'overdue';
  const reason = urgent ? item.urgentReason?.trim() : '';
  const hasPlace = collectItemPhysicalLocations(item, { itemStatus: item.itemStatus }).length > 0;
  const since = formatDurationMinutes(item.durationMinutes, t);
  return (
    <div className={cn('flex min-w-0 flex-col overflow-hidden rounded-xl border border-l-[3px] border-border/80 bg-card shadow-sm', accent)}>
      <div className="flex-1 space-y-2.5 px-3.5 py-3">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <Link
              to={`/orders/${item.orderId}`}
              className="block truncate text-sm font-semibold tabular-nums tracking-tight hover:text-primary hover:underline"
            >
              {t('operations.orderNum', { number: item.orderNumber })}
            </Link>
            <p className="text-sm font-medium leading-snug">
              {item.serviceName}
              <span className="ml-1.5 font-normal text-muted-foreground">{formatItemMeasure(item, t).replace(/ /g, '\u00a0')}</span>
            </p>
            <p className="flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground">
              <User className="size-3 shrink-0 opacity-70" />
              <span className="truncate">{item.customerName}</span>
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-1.5 pt-0.5">
            {item.shortId ? (
              <span className="inline-flex rounded-md border border-border/70 bg-muted/50 px-1.5 py-0.5 font-mono text-[11px] font-semibold tabular-nums">
                {formatShortId(item.shortId)}
              </span>
            ) : null}
            {item.isLead ? <LeadStar /> : null}
          </div>
        </div>

        {urgent || express || dueSoon || item.isRewash || item.isStuck ? (
          <div className="flex flex-wrap items-center gap-1">
            <OrderBadges orderType={item.orderType} isUrgent={item.isUrgent} reason={item.urgentReason} />
            <DeadlineBadge
              urgency={item.urgency}
              deliveryScheduledAt={item.deliveryScheduledAt}
              promisedAt={item.promisedAt}
            />
            {item.isRewash ? (
              <Badge variant="danger" className="text-[10px]">
                {t('operations.workshop.rewash')}
              </Badge>
            ) : null}
            {item.isStuck ? (
              <Badge variant="warning" className="text-[10px]">
                {t('linePage.stuck')}
              </Badge>
            ) : null}
          </div>
        ) : null}

        {reason ? (
          <p className={surfaceWarning('truncate px-2 py-1 text-[11px] font-medium')} title={reason}>
            {reason}
          </p>
        ) : null}

        <div className="space-y-1 text-xs text-muted-foreground">
          <p className="flex items-center gap-1.5">
            <Clock className="size-3.5 shrink-0" />
            <span>
              {t(`linePage.since.${active ? item.itemStatus : 'waiting'}`)}:{' '}
              <span className="font-medium text-foreground">{since}</span>
            </span>
          </p>
          {hasPlace ? (
            <p className="flex min-w-0 items-start gap-1.5">
              <MapPin className="mt-px size-3.5 shrink-0" />
              <ItemPhysicalLocationInline item={item} itemStatus={item.itemStatus} />
            </p>
          ) : null}
          {item.share && (item.workerIds?.length ?? 0) > 1 ? (
            <p>{t('operations.workshop.shareLabel', { share: formatShareValue(item.share) })}</p>
          ) : null}
        </div>
        {item.itemStatus === 'washed' ? (
          <DryingStatus item={{ ...item, id: item.itemId }} usualMinutes={item.dryingMinutes} />
        ) : null}
      </div>

      {owner ? (
        <div className="flex items-center justify-end border-t border-border/60 bg-muted/30 px-2 py-1.5">
          <Button type="button" variant="outline" size="sm" onClick={() => (active ? onManage(item) : onAssign(item))}>
            {active ? <Users className="size-3.5" /> : null}
            {t(active ? 'operations.workshop.manageTeam' : 'linePage.assign')}
          </Button>
        </div>
      ) : null}
    </div>
  );
}
