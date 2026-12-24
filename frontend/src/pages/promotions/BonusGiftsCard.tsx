import { Link } from 'react-router-dom';
import { Gift } from 'lucide-react';
import { BonusTile } from '@/components/bonus/BonusTile';
import { GIFT_REASON_ICON, giftLook } from '@/components/bonus/bonus-look';
import { LoadingState } from '@/components/common';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { useTranslation } from '@/i18n';
import { formatMoney } from '@/lib/number-format';
import { cn } from '@/lib/utils';
import { giftTitle, useGivenGifts, type GivenGiftRow } from '@/modules/bonus';
import { BonusEmptyRow } from './BonusEmptyRow';
import { BonusMore } from './BonusMore';
import { BonusSectionHead } from './BonusSectionHead';
import { LoadFailed } from './LoadFailed';
import { usePromotionText } from './promotion-text';

const K = 'bonus.page';
const COLS =
  '@3xl:grid @3xl:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)_minmax(0,1fr)_minmax(0,1fr)_11rem] @3xl:items-center @3xl:gap-6';

const MUTED = 'bg-muted text-muted-foreground';
const STATUS: Record<GivenGiftRow['status'], string> = {
  waiting: 'bg-sky-100 text-sky-800 dark:bg-sky-500/15 dark:text-sky-300',
  in_order: 'bg-sky-100 text-sky-800 dark:bg-sky-500/15 dark:text-sky-300',
  bonus: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300',
  used: MUTED,
  expired: MUTED,
  revoked: MUTED,
};

/**
 * Xodimlar kimga, nima va nima uchun sovg'a bergani — hammasi bir joyda.
 * Ilgari buni faqat har mijozning o'z sahifasidan bilish mumkin edi.
 */
export function BonusGiftsCard({ onGive }: { onGive?: () => void }) {
  const { t } = useTranslation();
  const list = useGivenGifts();
  const rows = list.data?.pages.flatMap((p) => p.data) ?? [];
  const total = list.data?.pages[0]?.meta.total ?? 0;
  return (
    <Card className="@container gap-0 overflow-hidden py-0">
      <BonusSectionHead icon={Gift} title={t(`${K}.gifts`)} hint={rows.length ? t(`${K}.giftsHint`) : undefined} />
      {list.isLoading ? (
        <LoadingState />
      ) : !list.data ? (
        <LoadFailed
          title={t('bonus.program.loadTitle')}
          text={t('bonus.program.loadText')}
          busy={list.isFetching}
          onRetry={() => void list.refetch()}
        />
      ) : !rows.length ? (
        <BonusEmptyRow
          icon={Gift}
          title={t(`${K}.giftsNone`)}
          text={t(`${K}.giftsEmpty`)}
          action={
            onGive ? (
              <Button variant="outline" size="sm" onClick={onGive}>
                <Gift className="size-4" />
                {t('bonus.gift.give')}
              </Button>
            ) : null
          }
        />
      ) : (
        <>
          <div aria-hidden className={cn('hidden border-y bg-muted/40 px-5 py-3 text-xs font-medium text-muted-foreground', COLS)}>
            <span>{t(`${K}.colCustomer`)}</span>
            <span>{t(`${K}.colGift`)}</span>
            <span>{t(`${K}.colReason`)}</span>
            <span>{t(`${K}.colBy`)}</span>
            <span>{t(`${K}.colState`)}</span>
          </div>
          <ul className="divide-y divide-border/70 border-t @3xl:border-t-0">
            {rows.map((g) => (
              <GiftRow key={g.id} gift={g} />
            ))}
          </ul>
          <BonusMore list={list} left={total - rows.length} label="giftsMore" />
        </>
      )}
    </Card>
  );
}

function GiftRow({ gift: g }: { gift: GivenGiftRow }) {
  const { t } = useTranslation();
  const { day } = usePromotionText();
  const Reason = GIFT_REASON_ICON[g.reason];
  return (
    <li>
      <Link
        to={`/customers/${g.customerId}`}
        className={cn(
          'flex flex-col gap-1 px-5 py-3.5 text-sm transition-colors hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring',
          COLS,
        )}
      >
        <span className="min-w-0 break-words font-medium">{g.customerName ?? t('customers.unknownName')}</span>
        <span className="flex min-w-0 items-center gap-2">
          <BonusTile kind={giftLook(g)} size="sm" />
          <span className="min-w-0">{giftTitle(g, t, formatMoney)}</span>
        </span>
        <span className="min-w-0">
          <span className="flex items-center gap-1.5 text-muted-foreground">
            <Reason className="size-4 shrink-0" aria-hidden />
            {t(`bonus.gift.reason.${g.reason}`)}
          </span>
          {g.note ? <span className="block break-words text-muted-foreground">{t('bonus.gift.noteShort', { note: g.note })}</span> : null}
        </span>
        <span className="min-w-0">
          {g.givenByName ? <span className="block break-words">{g.givenByName}</span> : null}
          <span className="block text-muted-foreground">
            {g.givenByRole ? `${t(`roles.${g.givenByRole}`)}, ` : null}
            <span className="whitespace-nowrap">{day(g.createdAt)}</span>
          </span>
        </span>
        <span>
          <span className={cn('inline-flex rounded-full px-2 py-0.5 text-xs font-medium', STATUS[g.status])}>
            {t(`bonus.gift.status.${g.status}`, { number: g.usedOrderNumber ?? '' })}
          </span>
        </span>
      </Link>
    </li>
  );
}
