import { useEffect, useState } from 'react';
import { useRefundPayment } from '@/modules/payments';
import { Button, NumberField, Sheet, Text, TextField } from '~/components/ui';
import { useTranslation } from '~/i18n';
import { formatMoney, toNumberValue } from '~/lib/format';

/**
 * To'lovni qaytarish — web `RefundDialog` bilan bir xil shartnoma.
 * Faqat kassa tasdiqlash huquqi bor rollar ochadi (`canManageCashHandover`).
 */
export function RefundSheet({
  visible,
  onClose,
  payment,
}: {
  visible: boolean;
  onClose: () => void;
  payment: { id: string; amount: string } | null;
}) {
  const { t } = useTranslation();
  const refund = useRefundPayment();
  const full = Number(payment?.amount ?? 0);

  const [amount, setAmount] = useState('');
  const [reason, setReason] = useState('');

  useEffect(() => {
    if (!visible || !payment) return;
    setAmount(String(full));
    setReason('');
  }, [visible, payment, full]);

  const value = toNumberValue(amount) ?? 0;
  const validAmount = value > 0 && value <= full + 0.01;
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
      { onSuccess: onClose },
    );
  };

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title={t('orderDetail.pricing.refundTitle')}
      subtitle={t('orderDetail.pricing.refundDesc')}
      scrollable
    >
      <NumberField
        label={t('orderDetail.pricing.refundAmountLabel')}
        value={amount}
        onChangeValue={setAmount}
      />
      <Text variant="caption" tone="muted">
        {t('orderDetail.pricing.refundFullHint', {
          amount: formatMoney(String(full)),
        })}
      </Text>

      <TextField
        label={t('orderDetail.pricing.refundReasonLabel')}
        placeholder={t('orderDetail.pricing.refundReasonPlaceholder')}
        value={reason}
        onChangeText={setReason}
        multiline
      />

      <Button
        label={t('orderDetail.pricing.refund')}
        size="lg"
        fullWidth
        variant="destructive"
        loading={refund.isPending}
        disabled={!valid || refund.isPending}
        onPress={submit}
      />
    </Sheet>
  );
}
