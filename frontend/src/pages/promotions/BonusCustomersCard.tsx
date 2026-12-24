import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight, Search, UsersRound } from 'lucide-react';
import { BonusTile } from '@/components/bonus/BonusTile';
import { LoadingState } from '@/components/common';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { useTranslation } from '@/i18n';
import { formatMoney, formatNumber } from '@/lib/number-format';
import { formatPhoneDisplay } from '@/lib/phone';
import { cn } from '@/lib/utils';
import { BONUS_EXPIRING_DAYS, useBonusCustomers, type BonusCustomerRow } from '@/modules/bonus';
import { BonusEmptyRow } from './BonusEmptyRow';
import { BonusMore } from './BonusMore';
import { BonusSectionHead } from './BonusSectionHead';
import { LoadFailed } from './LoadFailed';
import { usePromotionText } from './promotion-text';

const K = 'bonus.page';
/** Ustunlar KARTA eniga qarab (container query) — tor kartada qator ustma-ust. */
const COLS =
  '@3xl:grid @3xl:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_minmax(0,1.1fr)_8rem_1rem] @3xl:items-center @3xl:gap-6';

/** Kimda qancha bonus bor — ko'pi tepada; qator mijoz sahifasiga olib boradi. */
export function BonusCustomersCard() {
  const { t } = useTranslation();
  const [search, setSearch] = useState('');
  const [now] = useState(() => Date.now());
  const term = useDebouncedValue(search.trim());
  const list = useBonusCustomers(term);
  const rows = list.data?.pages.flatMap((p) => p.data) ?? [];
  const total = list.data?.pages[0]?.meta.total ?? 0;
  const empty = !rows.length && !term;

  return (
    <Card className="@container gap-0 overflow-hidden py-0">
      <BonusSectionHead
        icon={UsersRound}
        title={t(`${K}.people`)}
        hint={rows.length && !term ? t(`${K}.peopleHint`, { count: formatNumber(total) }) : undefined}
        action={
          empty ? null : (
            <span className="relative block w-full sm:w-64">
              <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
              <Input
                className="pl-9"
                value={search}
                placeholder={t(`${K}.search`)}
                aria-label={t(`${K}.search`)}
                onChange={(e) => setSearch(e.target.value)}
              />
            </span>
          )
        }
      />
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
          icon={term ? Search : UsersRound}
          title={t(`${K}.${term ? 'notFound' : 'peopleNone'}`)}
          text={term ? undefined : t(`${K}.peopleEmpty`)}
        />
      ) : (
        <>
          <div aria-hidden className={cn('hidden border-y bg-muted/40 px-5 py-3 text-xs font-medium text-muted-foreground', COLS)}>
            <span>{t(`${K}.colCustomer`)}</span>
            <span>{t(`${K}.colLast`)}</span>
            <span>{t(`${K}.colTerm`)}</span>
            <span className="text-right">{t(`${K}.title`)}</span>
          </div>
          <ul className="divide-y divide-border/70 border-t @3xl:border-t-0">
            {rows.map((r) => (
              <CustomerRow key={r.customerId} row={r} now={now} />
            ))}
          </ul>
          <BonusMore list={list} left={total - rows.length} label="more" />
        </>
      )}
    </Card>
  );
}

function CustomerRow({ row: r, now }: { row: BonusCustomerRow; now: number }) {
  const { t } = useTranslation();
  const { day } = usePromotionText();
  const soon = Date.parse(r.nextExpiry.at) - now <= BONUS_EXPIRING_DAYS * 86_400_000;
  const kind =
    r.lastKind === 'manual'
      ? t(`${K}.staffGift`)
      : r.lastKind === 'kabinet'
        ? t(`${K}.ruleKabinet`)
        : t(`bonus.kind.${r.lastKind}`);
  return (
    <li>
      <Link
        to={`/customers/${r.customerId}`}
        className={cn(
          'group flex flex-col gap-1 px-5 py-3.5 text-sm transition-colors hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring',
          COLS,
        )}
      >
        <span className="flex items-baseline justify-between gap-3 @3xl:block">
          <span className="min-w-0">
            <span className="block break-words font-medium">{r.name ?? t('customers.unknownName')}</span>
            <span className="block text-muted-foreground">{formatPhoneDisplay(r.phone)}</span>
          </span>
          <span className="shrink-0 text-base font-semibold tabular-nums @3xl:hidden">{formatMoney(r.balance)}</span>
        </span>
        <span className="flex min-w-0 items-center gap-2 text-muted-foreground">
          <BonusTile kind={r.lastKind} size="sm" />
          <span className="min-w-0">
            <span className="block text-foreground">{kind}</span>
            <span className="block">{day(r.lastAt)}</span>
          </span>
        </span>
        <span className={soon ? 'text-amber-700 dark:text-amber-400' : 'text-muted-foreground'}>
          {soon
            ? t('bonus.customer.expires', { amount: formatMoney(r.nextExpiry.amount), date: day(r.nextExpiry.at) })
            : t('bonus.gift.until', { date: day(r.nextExpiry.at) })}
        </span>
        <span className="hidden text-right font-semibold tabular-nums @3xl:block">{formatMoney(r.balance)}</span>
        <ChevronRight
          className="hidden size-4 text-muted-foreground transition-transform group-hover:translate-x-0.5 @3xl:block"
          aria-hidden
        />
      </Link>
    </li>
  );
}
