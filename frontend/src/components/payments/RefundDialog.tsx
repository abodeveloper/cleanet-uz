import { useState } from 'react';
import { Loader2 } from 'lucide-react';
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
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { useRefundPayment } from '@/modules/payments';
import { useTranslation } from '@/i18n';
import { formatMoney } from '@/lib/utils';

interface RefundDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  payment: { id: string; amount: string } | null;
}

/** To'lovni qaytarish (to'liq yoki qisman) — sabab majburiy. */
export function RefundDialog({ open, onOpenChange, payment }: RefundDialogProps) {
  const { t } = useTranslation();
  const refund = useRefundPayment();
  const full = Number(payment?.amount ?? 0);
  const [amount, setAmount] = useState('');
  const [reason, setReason] = useState('');

  // Dialog ochilganda summa to'liqqa tenglashadi.
  useOnValueChange(open, (isOpen) => {
    if (!isOpen || !payment) return;
    setAmount(String(full));
    setReason('');
  });

  const value = Number(amount);
  const validAmount = Number.isFinite(value) && value > 0 && value <= full + 0.01;
  const valid = validAmount && reason.trim().length > 0;

  const submit = () => {
    if (!payment || !valid) return;
    const isFull = value >= full - 0.001;
    refund.mutate(
      {
        paymentId: payment.id,
        amount: isFull ? undefined : value,
        reason: reason.trim(),
      },
      { onSuccess: () => onOpenChange(false) },
    );
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('orderDetail.pricing.refundTitle')}</DialogTitle>
          <DialogDescription>
            {t('orderDetail.pricing.refundDesc')}
          </DialogDescription>
        </DialogHeader>

        <DialogBody className="space-y-3">
          <div>
            <Label className="mb-1.5 block">
              {t('orderDetail.pricing.refundAmountLabel')}
            </Label>
            <MoneyInput
              value={amount}
              onChange={setAmount}
              className="h-11 text-lg font-semibold tabular-nums"
            />
            <p className="mt-1 text-xs text-muted-foreground">
              {t('orderDetail.pricing.refundFullHint', {
                amount: formatMoney(String(full)),
              })}
            </p>
          </div>
          <div>
            <Label className="mb-1.5 block">
              {t('orderDetail.pricing.refundReasonLabel')}
            </Label>
            <Textarea
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder={t('orderDetail.pricing.refundReasonPlaceholder')}
              rows={2}
            />
          </div>
        </DialogBody>

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={refund.isPending}
          >
            {t('common.actions.cancel')}
          </Button>
          <Button
            type="button"
            variant="destructive"
            onClick={submit}
            disabled={!valid || refund.isPending}
          >
            {refund.isPending && <Loader2 className="size-4 animate-spin" />}
            {t('orderDetail.pricing.refund')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
