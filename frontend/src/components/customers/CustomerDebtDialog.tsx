import { useEffect, useState } from 'react';
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { MoneyInput } from '@/components/ui/money-input';
import { Textarea } from '@/components/ui/textarea';
import { cn, formatMoney } from '@/lib/utils';
import { useTranslation, useFormatDate } from '@/i18n';
import { useLabels } from '@/i18n/useLabels';
import { useRepayDebt, useDebtPayments } from '@/modules/payments';
import { useWaiverSettings } from '@/modules/companies';
import { useUpdateDebtDue } from '@/modules/customers';
import { toDatetimeLocalValue, fromDatetimeLocalValue } from '@/lib/format-date';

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
  const repay = useRepayDebt(customerId);
  const updateDue = useUpdateDebtDue(customerId);
  const { data: history } = useDebtPayments(customerId, open);
  const waiverSettings = useWaiverSettings();

  const initialDue = toDatetimeLocalValue(debtDueAt ?? null);
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState('cash');
  const [due, setDue] = useState(initialDue);
  const [waiveAmount, setWaiveAmount] = useState('');
  const [waiveReason, setWaiveReason] = useState('');

  // Dialog ochilganda maydonlarni joriy holatga tiklaymiz
  useEffect(() => {
    if (open) {
      setAmount('');
      setMethod('cash');
      setDue(toDatetimeLocalValue(debtDueAt ?? null));
      setWaiveAmount('');
      setWaiveReason('');
    }
  }, [open, debtDueAt]);

  const numAmount = Number(amount) || 0;
  const numWaive = Number(waiveAmount) || 0;
  const leftover = Math.max(0, debt - numAmount);
  const waiveCap = Math.min(waiverSettings.maxAmount, leftover);
  const remainingAfter = leftover - numWaive;
  // Qarz to'liq yopilmasa (qoldiq bo'lsa) — qaytarish sanasi ko'rsatiladi
  const showDue = remainingAfter > 0.01;
  const dueChanged = due !== initialDue;

  // Kechish bloki: yoqilgan va to'lovdan keyin qoldiq bo'lsa
  const showWaiver = waiverSettings.enabled && leftover > 0.01;
  const waiveExceeds = numWaive > waiveCap + 0.01;
  const waiveNeedsReason =
    numWaive > waiverSettings.commentThreshold + 0.01 && !waiveReason.trim();

  const amountValid = numAmount >= 0 && numAmount + numWaive <= debt + 0.01;
  const canSubmit =
    amountValid &&
    !waiveExceeds &&
    !waiveNeedsReason &&
    (numAmount > 0 || numWaive > 0 || dueChanged) &&
    !repay.isPending &&
    !updateDue.isPending;

  const submit = async () => {
    if (!canSubmit) return;
    if (numAmount > 0 || numWaive > 0) {
      await repay.mutateAsync({
        amount: numAmount,
        paymentMethod: method,
        waiveAmount: numWaive > 0 ? numWaive : undefined,
        waiveReason: numWaive > 0 ? waiveReason.trim() || undefined : undefined,
      });
    }
    // Qoldiq qarz bo'lsa va sana o'zgargan bo'lsa — birga saqlaymiz
    if (showDue && dueChanged) {
      await updateDue.mutateAsync(fromDatetimeLocalValue(due) ?? null);
    }
    onOpenChange(false);
  };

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
            <MoneyInput
              value={amount}
              onChange={setAmount}
            />
            <button
              type="button"
              onClick={() => setAmount(String(debt))}
              className="text-xs text-primary hover:underline"
            >
              {t('customers.debt.payFull')}
            </button>
          </div>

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

          {/* Qoldiqni kechish (write-off) — yoqilgan va qoldiq bo'lsa */}
          {showWaiver && (
            <div className="space-y-2 rounded-md border border-dashed border-border/70 p-3">
              <div>
                <p className="text-sm font-medium">{t('waiver.title')}</p>
                <p className="text-xs text-muted-foreground">
                  {t('waiver.hint', {
                    threshold: formatMoney(waiverSettings.commentThreshold),
                  })}
                </p>
              </div>
              <MoneyInput
                value={waiveAmount}
                onChange={setWaiveAmount}
              />
              {waiveExceeds && (
                <p className="text-xs text-destructive">
                  {t('waiver.exceeds', { max: formatMoney(waiveCap) })}
                </p>
              )}
              {numWaive > waiverSettings.commentThreshold + 0.01 && (
                <Textarea
                  rows={2}
                  value={waiveReason}
                  onChange={(e) => setWaiveReason(e.target.value)}
                  placeholder={t('waiver.reasonPlaceholder')}
                />
              )}
            </div>
          )}

          {/* Qaytarish va'da sanasi — faqat qarz to'liq to'lanmaganda */}
          {showDue && (
            <div className="space-y-1.5 border-t pt-3">
              <label className="text-xs font-medium text-muted-foreground">
                {t('customers.debt.dueDateHint')}
              </label>
              <Input
                type="datetime-local"
                value={due}
                onChange={(e) => setDue(e.target.value)}
              />
            </div>
          )}

          {!!history?.length && (
            <div className="space-y-1.5 border-t pt-3">
              <p className="text-xs font-medium text-muted-foreground">
                {t('customers.debt.history')}
              </p>
              <ul className="max-h-40 space-y-1 overflow-y-auto text-sm">
                {history.map((p) => (
                  <li key={p.id} className="flex items-center justify-between gap-2">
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
            {t('customers.debt.confirmPay')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
