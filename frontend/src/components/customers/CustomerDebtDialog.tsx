import { useState } from 'react';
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
import { TenderLinesInput } from '@/components/orders/TenderLinesInput';
import { LeftoverWaiveFields } from '@/components/payments/LeftoverWaiveFields';
import { formatMoney } from '@/lib/utils';
import { useTranslation, useFormatDate } from '@/i18n';
import { useRepayDebt, useDebtPayments } from '@/modules/payments';
import { useWaiverSettings } from '@/modules/companies';
import { useUpdateDebtDue } from '@/modules/customers';
import { toDateLocalValue, fromDateLocalValue } from '@/lib/format-date';
import { splitLeftover } from '@/modules/payments/utils/leftover-math';
import type { WaiverTypeId } from '@/lib/waiver-types';
import type { TenderLineData } from '@/modules/orders';
import { nonCashTenderMissingReceipt } from '@/modules/payments/utils/tender-receipt';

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
  const repay = useRepayDebt(customerId);
  const updateDue = useUpdateDebtDue(customerId);
  const { data: history } = useDebtPayments(customerId, open);
  const { autoLimit } = useWaiverSettings();

  const initialDue = toDateLocalValue(debtDueAt ?? null);
  const [lines, setLines] = useState<TenderLineData[]>([]);
  const [due, setDue] = useState(initialDue);
  const [waiveAmount, setWaiveAmount] = useState('');
  const [waiveType, setWaiveType] = useState<WaiverTypeId | ''>('');
  const [waiveReason, setWaiveReason] = useState('');
  const [validationAttempted, setValidationAttempted] = useState(false);

  useOnValueChange(open, (isOpen) => {
    if (!isOpen) return;
    setValidationAttempted(false);
    setLines(
      debt > 0.01
        ? [{ paymentMethod: 'cash', amount: String(debt), receiptUrl: null }]
        : [],
    );
    setDue(toDateLocalValue(debtDueAt ?? null));
    setWaiveAmount('');
    setWaiveType('');
    setWaiveReason('');
  });

  const numAmount = lines.reduce((s, l) => s + (Number(l.amount) || 0), 0);
  const leftover = Math.max(0, debt - numAmount);
  const { waive: numWaive, debt: remainingAfter } = splitLeftover(
    leftover,
    waiveAmount,
  );
  const dueChanged = due !== initialDue;
  const tenderOver = numAmount > debt + 0.01;

  const waiveNeedsType = numWaive > 0.01 && !waiveType;
  const waiveNeedsReason =
    numWaive > 0.01 &&
    waiveType === 'other' &&
    !waiveReason.trim();
  const waiveNeedsLimitReason =
    numWaive > 0.01 &&
    Boolean(waiveType) &&
    waiveType !== 'other' &&
    numWaive > autoLimit + 0.01 &&
    !waiveReason.trim();

  const typeError =
    validationAttempted && waiveNeedsType
      ? t('waiver.typeRequired')
      : undefined;
  const reasonError =
    validationAttempted && (waiveNeedsReason || waiveNeedsLimitReason)
      ? t('waiver.reasonRequired')
      : undefined;

  const receiptMissing = nonCashTenderMissingReceipt(lines);
  const amountValid = numAmount >= 0 && numAmount + numWaive <= debt + 0.01;
  const canSubmit =
    amountValid &&
    !tenderOver &&
    !receiptMissing &&
    !waiveNeedsType &&
    !waiveNeedsReason &&
    !waiveNeedsLimitReason &&
    (numAmount > 0.01 || numWaive > 0.01 || dueChanged) &&
    !repay.isPending &&
    !updateDue.isPending;

  const submit = async () => {
    setValidationAttempted(true);
    if (!canSubmit) return;

    const tenderLines = lines
      .filter((l) => (Number(l.amount) || 0) > 0.01)
      .map((l) => ({
        paymentMethod: l.paymentMethod,
        amount: Number(l.amount),
        receiptUrl: l.receiptUrl ?? undefined,
        placeId: l.paymentMethod === 'click' ? l.placeId || undefined : undefined,
      }));

    if (numAmount > 0.01 || numWaive > 0.01) {
      await repay.mutateAsync({
        ...(tenderLines.length > 0
          ? { lines: tenderLines }
          : { amount: 0 }),
        waiveAmount: numWaive > 0.01 ? numWaive : undefined,
        waiveType: numWaive > 0.01 ? (waiveType as WaiverTypeId) : undefined,
        waiveReason:
          numWaive > 0.01 ? waiveReason.trim() || undefined : undefined,
      });
    }
    if (remainingAfter > 0.01 && dueChanged) {
      await updateDue.mutateAsync(fromDateLocalValue(due) ?? null);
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
            <span className="font-semibold text-amber-600">
              {formatMoney(debt)}
            </span>
          </DialogDescription>
        </DialogHeader>

        <DialogBody className="space-y-3">
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-muted-foreground">
              {t('common.fields.paymentMethod')}
            </label>
            <TenderLinesInput
              value={lines}
              onChange={setLines}
              remaining={debt}
              disabled={repay.isPending || updateDue.isPending}
              showReceiptErrors={validationAttempted}
            />
          </div>

          <LeftoverWaiveFields
            variant="debt"
            leftover={leftover}
            waiveAmount={waiveAmount}
            onWaiveAmountChange={setWaiveAmount}
            waiveType={waiveType}
            onWaiveTypeChange={setWaiveType}
            waiveReason={waiveReason}
            onWaiveReasonChange={setWaiveReason}
            debtDueAt={due}
            onDebtDueAtChange={setDue}
            disabled={repay.isPending || updateDue.isPending}
            typeError={typeError}
            reasonError={reasonError}
          />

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
          <Button onClick={submit} disabled={repay.isPending || updateDue.isPending}>
            {numWaive > 0.01 && numAmount <= 0.01
              ? t('customers.debt.confirmWaive')
              : t('customers.debt.confirmPay')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
