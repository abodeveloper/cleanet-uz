import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { CalendarCheck, CheckCircle2, ChevronRight, Lock } from 'lucide-react';
import { HeroChip, MoneyHero, heroPrimaryButton, heroSecondaryButton } from '@/components/finance/MoneyHero';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { useTranslation } from '@/i18n';
import { toDateLocalValue } from '@/lib/format-date';
import { cn, formatMoney } from '@/lib/utils';
import { moneyPlaceLabel } from '@/modules/money';
import { useCashClose } from '@/modules/reports';

/** Bugungi BIZNES kuni (Toshkent) — «Kunlik yopish» sahifasi bilan bir xil. */
function todayIso() {
  return toDateLocalValue(new Date().toISOString());
}

/**
 * «Bugungi kassa» — kassirning kundalik asosiy ishi (kun oxirida sanab,
 * yopish) bir qarashda.
 *
 * - `hero` — kassirga «Kassalar»ning bosh bloki: kassada qancha bo'lishi
 *   kerak va katta «Kunni yopish» tugmasi;
 * - `strip` — rahbarga bir qator: sexdagi kassa bugun yopilganmi.
 *
 * `placeId` bo'sh — server so'rovchining o'z kassasini tanlaydi.
 */
export function TodayCashCard({
  placeId,
  variant,
  extraAction,
}: {
  placeId?: string;
  variant: 'hero' | 'strip';
  /** Hero ichidagi ikkinchi tugma (masalan «Pul topshirish»). */
  extraAction?: ReactNode;
}) {
  const { t } = useTranslation();
  const { data } = useCashClose(todayIso(), placeId);
  if (!data) return null;
  const label = moneyPlaceLabel(data.place);
  const placeName = t(label.key, label.params);
  const record = data.record;
  const closed = !!record?.isClosed;
  const amount = closed ? Number(record?.countedCash ?? 0) : Number(data.netCashExpected);
  const href = `/finance/cash-close?placeId=${data.place.id}`;
  const status = closed
    ? record?.handover
      ? t(`finance.cashClose.handoverStatus.${record.handover.status}`, {
          amount: formatMoney(Number(record.handover.amount)),
        })
      : t('cashboxes.today.closed')
    : // Kunni kassani ushlab turgan kassir yopadi. Rahbarga «sanab, yoping»
      // deyish va «Kunni yopish» tugmasini ko'rsatish bajarib bo'lmaydigan
      // ishga chaqirardi (server rad etadi) — unga faqat holat aytiladi.
      data.canClose
      ? t('cashboxes.today.notClosed')
      : t('cashboxes.today.notClosedWatch');
  const canAct = closed || data.canClose;

  if (variant === 'hero') {
    return (
      <MoneyHero
        icon={CalendarCheck}
        label={`${t('cashboxes.today.title')} · ${placeName}`}
        amount={formatMoney(amount)}
        subtitle={status}
        meta={
          closed ? <HeroChip label={t('cashboxes.today.closed')} value={<CheckCircle2 className="size-4" />} /> : null
        }
        actions={
          <>
            {extraAction}
            {closed ? (
              <Button asChild variant="outline" className={heroSecondaryButton}>
                <Link to={href}>{t('cashboxes.today.open')}</Link>
              </Button>
            ) : data.canClose ? (
              <Button asChild className={heroPrimaryButton}>
                <Link to={href}>
                  <Lock className="size-4" />
                  {t('cashboxes.today.close')}
                </Link>
              </Button>
            ) : null}
          </>
        }
      />
    );
  }

  return (
    <Card>
      <CardContent className="flex flex-wrap items-center gap-x-6 gap-y-3 p-4 sm:px-5">
        <div className="flex min-w-0 flex-1 basis-[16rem] items-center gap-3">
          <span
            className={cn(
              'flex size-10 shrink-0 items-center justify-center rounded-xl',
              closed
                ? 'bg-emerald-100 text-emerald-600 dark:bg-emerald-950/40 dark:text-emerald-400'
                : 'bg-amber-100 text-amber-600 dark:bg-amber-950/40 dark:text-amber-400',
            )}
          >
            {closed ? <CheckCircle2 className="size-5" /> : <CalendarCheck className="size-5" />}
          </span>
          <div className="min-w-0">
            <p className="text-sm font-semibold">{`${t('cashboxes.today.title')} · ${placeName}`}</p>
            <p className="truncate text-sm text-muted-foreground">{status}</p>
          </div>
        </div>
        <p className="flex-1 text-lg font-bold tabular-nums sm:flex-none">{formatMoney(amount)}</p>
        <Button asChild variant={closed || !canAct ? 'outline' : 'default'}>
          <Link to={href}>
            {closed || !canAct ? t('cashboxes.today.open') : t('cashboxes.today.close')}
            <ChevronRight className="size-4" />
          </Link>
        </Button>
      </CardContent>
    </Card>
  );
}
