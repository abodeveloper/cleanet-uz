import { UserRound } from 'lucide-react';
import { UserAvatar } from '@/components/common';
import { Badge } from '@/components/ui/badge';
import { useTranslation } from '@/i18n';
import { formatTimeOfDay } from '@/lib/format-date';
import { cn } from '@/lib/utils';
import {
  itemDueText,
  itemPlaceText,
  itemStateText,
  itemWhoText,
  orderStateBadge,
  type WorkshopItemRow,
} from '@/modules/operations';
import { useItemFormat } from './use-item-text';

/** Buyumning to'rt fakti — jadval, telefon kartasi va buyum sahifasi ulashadi. */

const SMALL = 'text-[13px] text-muted-foreground';

export function ItemWhere({ item }: { item: WorkshopItemRow }) {
  const { t } = useTranslation();
  const place = itemPlaceText(item, t);
  return (
    <div className="min-w-0">
      <p className="font-medium">{itemStateText(item, useItemFormat(), t)}</p>
      {place ? (
        <p className={cn(SMALL, place.missing && 'font-medium text-amber-700 dark:text-amber-400')}>{place.text}</p>
      ) : null}
    </div>
  );
}

export function ItemWho({ item, avatar = 'size-8' }: { item: WorkshopItemRow; avatar?: string }) {
  const { t } = useTranslation();
  const who = itemWhoText(item, useItemFormat(), t);
  return (
    <div className="flex min-w-0 items-center gap-2.5">
      {who.person ? (
        <UserAvatar
          fullName={who.person.name}
          avatarUrl={who.person.avatarUrl}
          className={cn('shrink-0', avatar)}
          fallbackClassName="text-xs font-medium"
        />
      ) : item.who ? (
        <span className={cn('flex shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground', avatar)}>
          <UserRound className="size-4" aria-hidden />
        </span>
      ) : null}
      <div className="min-w-0">
        <p>{who.name}</p>
        {who.detail ? <p className={SMALL}>{who.detail}</p> : null}
      </div>
    </div>
  );
}

export function ItemDue({ item }: { item: WorkshopItemRow }) {
  const { t } = useTranslation();
  const due = itemDueText(item, useItemFormat(), t);
  if (!due) return <span className="text-muted-foreground">—</span>;
  return <span className={cn(due.late && 'font-semibold text-red-700 dark:text-red-400')}>{due.text}</span>;
}

export function ItemBadges({ item }: { item: WorkshopItemRow }) {
  const { t, locale } = useTranslation();
  const ready = item.group === 'ready';
  const { text, tone } = orderStateBadge(item, (iso) => formatTimeOfDay(iso, locale), t);
  return (
    <div className="flex flex-wrap gap-1.5">
      {item.isUrgent ? <Badge variant="danger">{t('itemWorks.urgent')}</Badge> : null}
      <Badge variant={ready ? 'success' : tone}>{ready ? t('workshopItems.state.ready') : text}</Badge>
    </div>
  );
}
