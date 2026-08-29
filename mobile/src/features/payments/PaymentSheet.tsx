import { useEffect, useState } from 'react';
import { View } from 'react-native';
import type { CompletePaymentFormData } from '@/modules/orders';
import { useWaiverSettings } from '@/modules/companies/hooks/useCompanyBranding';
import { useLabels, useTranslation } from '~/i18n';
import { formatMoney, toNumberValue } from '~/lib/format';
import {
  Button,
  DatetimeField,
  ImagePickerField,
  NumberField,
  SegmentedControl,
  Sheet,
  StatRow,
  Text,
  TextField,
} from '~/components/ui';

type Method = 'cash' | 'click' | 'terminal';

/**
 * To'lov qabul qilish varag'i — yetkazishda ham, ofisda yopishda ham.
 *
 * Mobilda aralash tender (bir necha usul bir vaqtda) kamdan-kam kerak bo'ladi
 * va ekranda chalkash ko'rinadi, shuning uchun bitta usul tanlanadi.
 * Payload web bilan bir xil shaklda ketadi (`lines`), ya'ni backend uchun
 * hech qanday farq yo'q.
 */
export function PaymentSheet({
  visible,
  onClose,
  onSubmit,
  amountDue,
  loading,
  title,
}: {
  visible: boolean;
  onClose: () => void;
  onSubmit: (data: CompletePaymentFormData) => void;
  amountDue: number;
  loading?: boolean;
  title?: string;
}) {
  const { t } = useTranslation();
  const labels = useLabels();
  const waiver = useWaiverSettings();

  const [method, setMethod] = useState<Method>('cash');
  const [amount, setAmount] = useState('');
  const [waiveAmount, setWaiveAmount] = useState('');
  const [waiveReason, setWaiveReason] = useState('');
  const [receipts, setReceipts] = useState<string[]>([]);
  /** Qolgan summa qarzga yozilsa — qachon to'lanishi (ixtiyoriy). */
  const [debtDueAt, setDebtDueAt] = useState('');

  useEffect(() => {
    if (!visible) return;
    setMethod('cash');
    setAmount(amountDue > 0 ? String(amountDue) : '');
    setWaiveAmount('');
    setWaiveReason('');
    setReceipts([]);
    setDebtDueAt('');
  }, [visible, amountDue]);

  const paid = toNumberValue(amount) ?? 0;
  const waived = toNumberValue(waiveAmount) ?? 0;
  const remaining = Math.max(0, amountDue - paid - waived);
  const waiveNeedsReason =
    waived > waiver.commentThreshold + 0.01 && !waiveReason.trim();
  const waiveTooBig = waiver.enabled && waived > waiver.maxAmount;

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title={title ?? t('tasks.onSite.paymentDialog.title')}
      subtitle={t('tasks.onSite.paymentDialog.description', {
        amount: formatMoney(amountDue),
      })}
      scrollable
    >
      <SegmentedControl<Method>
        value={method}
        onChange={setMethod}
        options={[
          { value: 'cash', label: labels.payment.cash },
          { value: 'click', label: labels.payment.click },
          { value: 'terminal', label: labels.payment.terminal },
        ]}
      />

      <NumberField
        label={t('common.fields.paymentAmount')}
        value={amount}
        onChangeValue={setAmount}
        hint={method === 'cash' ? t('tasks.onSite.cashHandoverHint') : undefined}
      />

      {method !== 'cash' ? (
        <ImagePickerField
          label={t('tasks.driver.receiptLabel')}
          hint={t('tasks.driver.receiptHint')}
          value={receipts}
          onChange={setReceipts}
          max={1}
        />
      ) : null}

      {waiver.enabled ? (
        <>
          <NumberField
            label={t('waiver.amountLabel')}
            value={waiveAmount}
            onChangeValue={setWaiveAmount}
            hint={t('waiver.hint', {
              threshold: formatMoney(waiver.commentThreshold),
            })}
            error={
              waiveTooBig
                ? t('waiver.exceeds', { max: formatMoney(waiver.maxAmount) })
                : undefined
            }
          />
          {waived > 0 ? (
            <TextField
              label={t('waiver.reasonLabel')}
              placeholder={t('waiver.reasonPlaceholder')}
              value={waiveReason}
              onChangeText={setWaiveReason}
              multiline
              required={waiveNeedsReason}
            />
          ) : null}
        </>
      ) : null}

      <View className="rounded-xl bg-muted p-3">
        <StatRow
          label={t('tasks.onSite.amountDue')}
          value={formatMoney(amountDue)}
        />
        <StatRow label={t('common.fields.paid')} value={formatMoney(paid)} />
        {waived > 0 ? (
          <StatRow
            label={t('common.fields.waived')}
            value={formatMoney(waived)}
          />
        ) : null}
        <StatRow
          label={t('common.fields.remaining')}
          value={formatMoney(remaining)}
          tone={remaining > 0 ? 'destructive' : 'success'}
        />
      </View>

      {/* Web'dagi «qarzga qoldirish» — pulni hozir olmay yopish. Muddat
          qo'yilsa qarzdorlar ro'yxatida shu sana bo'yicha eskiradi. */}
      <Button
        label={t('orderDetail.paymentDialog.deferAll')}
        variant="ghost"
        onPress={() => {
          setAmount('');
          setWaiveAmount('');
        }}
      />

      {remaining > 0 ? (
        <>
          <Text variant="caption" tone="warning">
            {t('orderDetail.paymentDialog.willBeDebt', {
              amount: formatMoney(remaining),
            })}
          </Text>
          <DatetimeField
            label={t('orderDetail.paymentDialog.dueDateLabel')}
            value={debtDueAt}
            onChange={setDebtDueAt}
          />
        </>
      ) : null}

      <Button
        label={t('common.actions.confirm')}
        size="lg"
        fullWidth
        haptic="success"
        loading={loading}
        disabled={waiveNeedsReason || waiveTooBig}
        onPress={() =>
          onSubmit({
            debtDueAt: debtDueAt || undefined,
            lines:
              paid > 0
                ? [
                    {
                      paymentMethod: method,
                      amount: String(paid),
                      receiptUrl: method !== 'cash' ? receipts[0] : undefined,
                    },
                  ]
                : [],
            waiveAmount: waived > 0 ? String(waived) : undefined,
            waiveReason: waiveReason.trim() || undefined,
          })
        }
      />
    </Sheet>
  );
}
