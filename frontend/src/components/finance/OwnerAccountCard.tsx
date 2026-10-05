import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowDownToLine, ArrowUpFromLine, ChevronRight, Loader2, Pencil, PiggyBank } from 'lucide-react';
import { HeroChip, MoneyHero, heroPrimaryButton, heroSecondaryButton } from '@/components/finance/MoneyHero';
import { InfoCallout } from '@/components/common';
import { OwnerMovementDialog } from '@/components/finance/OwnerMovementDialog';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { MoneyInput } from '@/components/ui/money-input';
import { useOnValueChange } from '@/hooks/useOnValueChange';
import { useTranslation } from '@/i18n';
import { cn, formatMoney } from '@/lib/utils';
import { useFinanceSummary } from '@/modules/reports';
import {
  useOwnerSummary,
  useSetOwnerReserve,
  type MoneyPlace,
  type OwnerMovementKind,
} from '@/modules/money';

/**
 * «Qancha olish mumkin» — rahbar sahifasining asosiy kartasi.
 *
 * Raqam FOYDADAN emas, BO'SH PULDAN: qo'ldagi pul − xodimlarga
 * to'lanadigan − tasdiqlanmagan chiqim − zaxira. Hisob-kitob ustun bo'lib
 * ochiq yozilgan — har qator qayerdan kelgani ko'rinsin va bosilsa
 * manbasiga olib borsin. Ilgari «shu oy foydasi» edi: ish haqi ritmi
 * kalendar oyga to'g'ri kelmagani uchun raqam sakrar va hech narsani
 * aytmasdi (foydalanuvchi: «juda chalkash»).
 */
export function OwnerAccountCard({ places }: { places: MoneyPlace[] }) {
  const { t } = useTranslation();
  const [dialog, setDialog] = useState<OwnerMovementKind | null>(null);
  const [reserveOpen, setReserveOpen] = useState(false);
  const { data } = useOwnerSummary();
  const n = (v?: string) => Number(v ?? 0);
  const shortfall = n(data?.shortfall);
  // Ma'lumot uchun: hali qo'lda emas, shuning uchun hisobga kirmaydi.
  const customerDebt = Number(useFinanceSummary().data?.totalDebt ?? 0);

  return (
    <div className="space-y-4">
      <MoneyHero
        icon={PiggyBank}
        label={t('cashboxes.owner.freeTitle')}
        amount={data ? formatMoney(n(data.available)) : '—'}
        amountTone={shortfall > 0 ? 'warn' : 'default'}
        subtitle={t('cashboxes.owner.calcHint')}
        meta={
          <>
            {customerDebt > 0 ? (
              <HeroChip label={t('cashboxes.debts.fromCustomers')} value={formatMoney(customerDebt)} />
            ) : null}
            {n(data?.click) > 0 ? <HeroChip label="Click" value={formatMoney(n(data?.click))} /> : null}
          </>
        }
        actions={
          <>
            <Button type="button" variant="outline" className={heroSecondaryButton} onClick={() => setDialog('contribution')}>
              <ArrowDownToLine className="size-4" />
              {t('cashboxes.owner.contribute')}
            </Button>
            <Button type="button" className={heroPrimaryButton} onClick={() => setDialog('draw')}>
              <ArrowUpFromLine className="size-4" />
              {t('cashboxes.owner.draw')}
            </Button>
          </>
        }
      />

      {shortfall > 0 ? (
        <InfoCallout tone="warning">{t('cashboxes.owner.shortfall', { amount: formatMoney(shortfall) })}</InfoCallout>
      ) : null}

      <Card>
        <CardContent className="space-y-4 p-5 sm:p-6">
          <h2 className="text-base font-semibold">{t('cashboxes.owner.calcTitle')}</h2>
          <dl className="divide-y divide-border/60 rounded-xl border border-border/60">
            <Line to="/finance/cashboxes" label={t('cashboxes.owner.money')} hint={t('cashboxes.owner.moneyHint')} value={data ? formatMoney(n(data.money)) : '—'} />
            <Line sign="−" to="/payroll/accounts" label={t('cashboxes.owner.owedToStaff')} value={data ? formatMoney(n(data.owedToStaff)) : '—'} />
            {n(data?.pendingExpenses) > 0 ? (
              <Line sign="−" to="/finance/expenses?tab=queue" label={t('cashboxes.owner.pendingExpenses')} value={formatMoney(n(data?.pendingExpenses))} />
            ) : null}
            <Line
              sign="−"
              label={t('cashboxes.owner.reserve')}
              hint={t('cashboxes.owner.reserveHint')}
              value={data ? formatMoney(n(data.reserve)) : '—'}
              action={
                <Button type="button" variant="ghost" size="icon" className="size-7" onClick={() => setReserveOpen(true)} aria-label={t('cashboxes.owner.reserveEdit')}>
                  <Pencil className="size-3.5" />
                </Button>
              }
            />
            <div className="flex items-baseline justify-between gap-3 rounded-b-xl bg-primary/10 px-4 py-3.5">
              <dt className="text-sm font-semibold">{t('cashboxes.owner.freeTitle')}</dt>
              <dd className="text-xl font-bold tabular-nums tracking-tight">{data ? formatMoney(n(data.available)) : '—'}</dd>
            </div>
          </dl>
        </CardContent>
      </Card>

      <OwnerMovementDialog
        kind={dialog}
        onClose={() => setDialog(null)}
        places={places}
        available={data ? n(data.available) : null}
      />
      <ReserveDialog open={reserveOpen} current={n(data?.reserve)} onClose={() => setReserveOpen(false)} />
    </div>
  );
}

function Line({
  label,
  hint,
  value,
  sign,
  to,
  action,
}: {
  label: string;
  hint?: string;
  value: string;
  sign?: '−';
  to?: string;
  action?: React.ReactNode;
}) {
  const body = (
    <>
      <dt className="flex min-w-0 items-baseline gap-2">
        <span className={cn('w-3 shrink-0 text-center font-semibold', sign && 'text-red-600 dark:text-red-400')}>{sign ?? ''}</span>
        <span className="min-w-0">
          <span className="block text-sm">{label}</span>
          {hint ? <span className="block text-xs text-muted-foreground">{hint}</span> : null}
        </span>
      </dt>
      <dd className="flex shrink-0 items-center gap-1 text-sm font-semibold tabular-nums">
        {value}
        {action}
        {to ? <ChevronRight className="size-4 text-muted-foreground" /> : null}
      </dd>
    </>
  );
  const cls = 'flex items-center justify-between gap-3 px-4 py-3';
  return to ? (
    <Link to={to} className={cn(cls, 'transition-colors hover:bg-muted/40')}>{body}</Link>
  ) : (
    <div className={cls}>{body}</div>
  );
}

function ReserveDialog({ open, current, onClose }: { open: boolean; current: number; onClose: () => void }) {
  const { t } = useTranslation();
  const save = useSetOwnerReserve();
  const [amount, setAmount] = useState('');
  useOnValueChange(open, (o) => {
    if (o) setAmount(current > 0 ? String(current) : '');
  });
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('cashboxes.owner.reserveTitle')}</DialogTitle>
          <DialogDescription>{t('cashboxes.owner.reserveDesc')}</DialogDescription>
        </DialogHeader>
        <DialogBody>
          <MoneyInput value={amount} onChange={setAmount} autoFocus className="h-11 text-lg font-semibold tabular-nums" />
        </DialogBody>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose} disabled={save.isPending}>
            {t('common.actions.cancel')}
          </Button>
          <Button type="button" disabled={save.isPending} onClick={() => save.mutate(Number(amount) || 0, { onSuccess: onClose })}>
            {save.isPending && <Loader2 className="size-4 animate-spin" />}
            {t('common.actions.save')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
