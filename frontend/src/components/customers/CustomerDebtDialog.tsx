import { useState } from 'react';
import { CalendarClock, Eraser } from 'lucide-react';
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { useOnValueChange } from '@/hooks/useOnValueChange';
import { Button } from '@/components/ui/button';
import { MoneyInput } from '@/components/ui/money-input';
import { cn, formatMoney } from '@/lib/utils';
import { useTranslation, useFormatDate } from '@/i18n';
import { useLabels } from '@/i18n/useLabels';
import { useRepayDebt, useDebtPayments } from '@/modules/payments';
import { useWaiverSettings } from '@/modules/companies';
import { useUpdateDebtDue } from '@/modules/customers';
import { toDatetimeLocalValue, fromDatetimeLocalValue } from '@/lib/format-date';
import { useAuthStore } from '@/stores/auth-store';
import {
  WAIVER_TYPE_MANUAL_IDS,
  WAIVER_TYPE_META,
  type WaiverTypeId,
} from '@/lib/waiver-types';

type LeftoverMode = 'debt' | 'waive';

interface CustomerDebtDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  customerId: string;
  debt: number;
  debtDueAt?: string | null;
}

export function CustomerDebtDialog({
  open,
  onOpenChange,
  customerId,
  debt,
  debtDueAt,
}: CustomerDebtDialogProps) {
  const { t } = useTranslation();
  const { formatDateTime } = useFormatDate();
  const { paymentMethods } = useLabels();
  const role = useAuthStore((s) => s.user?.role);
  const isAdmin = role === 'company_admin';
  const repay = useRepayDebt(customerId);
  const updateDue = useUpdateDebtDue(customerId);
  const { data: history } = useDebtPayments(customerId, open);
  const waiverSettings = useWaiverSettings();

  const initialDue = toDatetimeLocalValue(debtDueAt ?? null);
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState('cash');
  const [due, setDue] = useState(initialDue);
  const [leftoverMode, setLeftoverMode] = useState<LeftoverMode>('debt');
  const [waiveType, setWaiveType] = useState<WaiverTypeId | ''>('');
  const [waiveReason, setWaiveReason] = useState('');

  // Dialog ochilganda forma tozalanadi.
  useOnValueChange(open, (isOpen) => {
    if (!isOpen) return;
    setAmount('');
    setMethod('cash');
    setDue(toDatetimeLocalValue(debtDueAt ?? null));
    setLeftoverMode('debt');
    setWaiveType('');
    setWaiveReason('');
  });

  const numAmount = Number(amount) || 0;
  const leftover = Math.max(0, debt - numAmount);

  // Admin: har qanday qoldiqni kechira oladi; kassir: buyurtma limiti ichida
  const canWaiveLeftover =
    leftover > 0.01 &&
    (isAdmin ||
      (waiverSettings.enabled && leftover <= waiverSettings.maxAmount + 0.01));

  const effectiveMode: LeftoverMode =
    leftover > 0.01 && leftoverMode === 'waive' && canWaiveLeftover
      ? 'waive'
      : 'debt';

  const numWaive = effectiveMode === 'waive' ? leftover : 0;
  const remainingAfter = Math.max(0, leftover - numWaive);
  const dueChanged = due !== initialDue;

  const waiveNeedsType = numWaive > 0.01 && !waiveType;
  const waiveNeedsReason =
    numWaive > 0.01 && waiveType === 'other' && !waiveReason.trim();

  const amountValid = numAmount >= 0 && numAmount + numWaive <= debt + 0.01;
  const canSubmit =
    amountValid &&
    !waiveNeedsType &&
    !waiveNeedsReason &&
    (numAmount > 0.01 || numWaive > 0.01 || dueChanged) &&
    !repay.isPending &&
    !updateDue.isPending;

  const selectLeftover = (next: LeftoverMode) => {
    if (next === 'waive' && !canWaiveLeftover) return;
    setLeftoverMode(next);
    if (next === 'debt') {
      setWaiveType('');
      setWaiveReason('');
    }
  };

  /** Tezkor: to‘lovsiz butun qarzni kechish. */
  const waiveAll = () => {
    if (
      !(
        isAdmin ||
        (waiverSettings.enabled && debt <= waiverSettings.maxAmount + 0.01)
      )
    ) {
      return;
    }
    setAmount('');
    setLeftoverMode('waive');
  };

  const submit = async () => {
    if (!canSubmit) return;
    if (numAmount > 0.01 || numWaive > 0.01) {
      await repay.mutateAsync({
        amount: numAmount,
        paymentMethod: numAmount > 0.01 ? method : undefined,
        waiveAmount: numWaive > 0.01 ? numWaive : undefined,
        waiveType: numWaive > 0.01 ? (waiveType as WaiverTypeId) : undefined,
        waiveReason:
          numWaive > 0.01 ? waiveReason.trim() || undefined : undefined,
      });
    }
    if (remainingAfter > 0.01 && dueChanged) {
      await updateDue.mutateAsync(fromDatetimeLocalValue(due) ?? null);
    }
    onOpenChange(false);
  };

  const leftoverOptions = [
    {
      id: 'debt' as const,
      icon: CalendarClock,
      title: t('payment.leftover.asDebt'),
      note: t('payment.leftover.asDebtHint'),
      disabled: false,
    },
    {
      id: 'waive' as const,
      icon: Eraser,
      title: t('payment.leftover.asWaiver'),
      note: canWaiveLeftover
        ? isAdmin
          ? t('customers.debt.modeWaiveHintAdmin', {
              amount: formatMoney(leftover),
            })
          : t('payment.leftover.asWaiverHint', {
              amount: formatMoney(leftover),
            })
        : waiverSettings.enabled
          ? t('payment.leftover.waiverTooLarge', {
              max: formatMoney(waiverSettings.maxAmount),
              room: formatMoney(waiverSettings.maxAmount),
            })
          : t('payment.leftover.waiverDisabled'),
      disabled: !canWaiveLeftover,
    },
  ] as const;

  const canWaiveAllShortcut =
    isAdmin ||
    (waiverSettings.enabled && debt <= waiverSettings.maxAmount + 0.01);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('customers.debt.repayTitle')}</DialogTitle>
          <DialogDescription>
            {t('customers.debt.currentDebt')}:{' '}
            <span className="font-semibold text-amber-600">{formatMoney(debt)}</span>
          </DialogDescription>
        </DialogHeader>

        <DialogBody className="space-y-3">
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-muted-foreground">
              {t('customers.debt.amount')}
            </label>
            <MoneyInput value={amount} onChange={setAmount} />
            <div className="flex flex-wrap gap-x-3 gap-y-1">
              <button
                type="button"
                onClick={() => setAmount(String(debt))}
                className="text-xs text-primary hover:underline"
              >
                {t('customers.debt.payFull')}
              </button>
              {canWaiveAllShortcut ? (
                <button
                  type="button"
                  onClick={waiveAll}
                  className="text-xs text-primary hover:underline"
                >
                  {t('customers.debt.waiveAll')}
                </button>
              ) : null}
            </div>
          </div>

          {numAmount > 0.01 ? (
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-muted-foreground">
                {t('common.fields.paymentMethod')}
              </label>
              <div className="flex flex-wrap gap-1.5">
                {paymentMethods.map((m) => (
                  <button
                    key={m.value}
                    type="button"
                    onClick={() => setMethod(m.value)}
                    className={cn(
                      'rounded-full border px-3 py-1 text-xs transition-colors',
                      method === m.value
                        ? 'border-primary bg-primary text-primary-foreground'
                        : 'border-border bg-background hover:bg-muted',
                    )}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>
          ) : null}

          {leftover > 0.01 ? (
            <div className="space-y-3">
              <div>
                <p className="text-sm font-medium">
                  {t('payment.leftover.title', {
                    amount: formatMoney(leftover),
                  })}
                </p>
                <p className="text-xs text-muted-foreground">
                  {t('payment.leftover.choose')}
                </p>
              </div>

              <div className="grid gap-2.5 sm:grid-cols-2">
                {leftoverOptions.map(
                  ({ id, icon: Icon, title, note, disabled }) => {
                    const active = effectiveMode === id;
                    return (
                      <button
                        key={id}
                        type="button"
                        disabled={disabled}
                        onClick={() => selectLeftover(id)}
                        className={cn(
                          'flex items-start gap-3 rounded-2xl border p-4 text-left transition-all',
                          active
                            ? 'border-primary bg-primary/6 shadow-sm ring-1 ring-primary'
                            : 'border-border/70 hover:border-border hover:bg-muted/35',
                          disabled &&
                            'cursor-not-allowed opacity-50 hover:border-border/70 hover:bg-transparent',
                        )}
                      >
                        <span
                          className={cn(
                            'flex size-9 shrink-0 items-center justify-center rounded-xl',
                            active
                              ? 'bg-primary text-primary-foreground'
                              : 'bg-muted text-muted-foreground',
                          )}
                        >
                          <Icon className="size-4" />
                        </span>
                        <span className="min-w-0 pt-0.5">
                          <span className="block text-sm font-semibold text-foreground">
                            {title}
                          </span>
                          <span className="mt-0.5 block text-[13px] leading-relaxed text-muted-foreground">
                            {note}
                          </span>
                        </span>
                      </button>
                    );
                  },
                )}
              </div>

              {effectiveMode === 'debt' ? (
                <div className="space-y-1">
                  <label className="text-xs text-muted-foreground">
                    {t('customers.debt.dueDateHint')}
                  </label>
                  <input
                    type="datetime-local"
                    value={due}
                    onChange={(e) => setDue(e.target.value)}
                    className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
                  />
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-muted-foreground">
                      {t('customers.debt.waiveType')}
                    </label>
                    <div className="grid gap-1.5">
                      {WAIVER_TYPE_MANUAL_IDS.map((id) => {
                        const Icon = WAIVER_TYPE_META[id].icon;
                        const active = waiveType === id;
                        return (
                          <button
                            key={id}
                            type="button"
                            onClick={() => setWaiveType(id)}
                            className={cn(
                              'flex items-start gap-3 rounded-xl border px-3 py-2.5 text-left text-sm transition-colors',
                              active
                                ? 'border-primary bg-primary/6 ring-1 ring-primary'
                                : 'border-border/70 hover:bg-muted/40',
                            )}
                          >
                            <span
                              className={cn(
                                'flex size-8 shrink-0 items-center justify-center rounded-lg',
                                active
                                  ? 'bg-primary text-primary-foreground'
                                  : 'bg-muted text-muted-foreground',
                              )}
                            >
                              <Icon className="size-4" />
                            </span>
                            <span className="min-w-0 pt-0.5">
                              <span className="block font-medium">
                                {t(`waiver.types.${id}`)}
                              </span>
                              <span className="mt-0.5 block text-xs text-muted-foreground">
                                {t(`waiver.typeHints.${id}`)}
                              </span>
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {(waiveType === 'other' ||
                    (waiveType &&
                      numWaive > waiverSettings.commentThreshold + 0.01)) && (
                    <div className="space-y-1">
                      <label className="text-xs text-muted-foreground">
                        {t('waiver.reasonLabel')}
                        {waiveType === 'other' ? ' *' : ''}
                      </label>
                      <textarea
                        rows={2}
                        value={waiveReason}
                        onChange={(e) => setWaiveReason(e.target.value)}
                        placeholder={t('waiver.reasonPlaceholder')}
                        className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                      />
                    </div>
                  )}
                </div>
              )}
            </div>
          ) : null}

          {!!history?.length && (
            <div className="space-y-1.5 border-t pt-3">
              <p className="text-xs font-medium text-muted-foreground">
                {t('customers.debt.history')}
              </p>
              <ul className="max-h-40 space-y-1 overflow-y-auto text-sm">
                {history.map((p) => (
                  <li
                    key={p.id}
                    className="flex items-center justify-between gap-2"
                  >
                    <span className="text-muted-foreground">
                      {formatDateTime(p.createdAt)}
                    </span>
                    <span className="font-medium tabular-nums">
                      {formatMoney(p.amount)}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </DialogBody>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            {t('common.actions.cancel')}
          </Button>
          <Button onClick={submit} disabled={!canSubmit}>
            {numWaive > 0.01 && numAmount <= 0.01
              ? t('customers.debt.confirmWaive')
              : t('customers.debt.confirmPay')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
