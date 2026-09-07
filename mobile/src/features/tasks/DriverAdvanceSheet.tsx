import { useEffect, useState } from 'react';
import {
  useCancelAdvance,
  useCollectAdvance,
  useUpdateAdvance,
} from '@/modules/payments';
import {
  Button,
  ConfirmSheet,
  ImagePickerField,
  NumberField,
  SegmentedControl,
  Sheet,
} from '~/components/ui';
import { useLabels, useTranslation } from '~/i18n';
import { toNumberValue } from '~/lib/format';

type Method = 'cash' | 'click' | 'terminal';

/**
 * Avans — mijozdan olib kelishda (haydovchi yo‘lda yoki sex stolida) oldindan to‘lov.
 *
 * Bitta buyurtmaga bir marta olinadi; kassada tasdiqlangunicha yig‘uvchi
 * uni tuzatishi yoki bekor qilishi mumkin.
 */
export function DriverAdvanceSheet({
  task,
  visible,
  onClose,
}: {
  task: {
    id: string;
    pendingAdvance?: {
      id: string;
      amount: string;
      paymentMethod: string;
      receiptUrl?: string | null;
    } | null;
  };
  visible: boolean;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const labels = useLabels();
  const collect = useCollectAdvance();
  const update = useUpdateAdvance();
  const cancel = useCancelAdvance();

  const pending = task.pendingAdvance ?? null;
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState<Method>('cash');
  const [receipts, setReceipts] = useState<string[]>([]);
  const [confirmCancel, setConfirmCancel] = useState(false);

  useEffect(() => {
    if (!visible) return;
    setAmount(pending?.amount ?? '');
    setMethod((pending?.paymentMethod as Method) ?? 'cash');
    setReceipts(pending?.receiptUrl ? [pending.receiptUrl] : []);
  }, [visible, pending]);

  const value = toNumberValue(amount) ?? 0;
  const receipt = method !== 'cash' ? receipts[0] : undefined;

  return (
    <>
      <Sheet
        visible={visible}
        onClose={onClose}
        title={
          pending
            ? t('tasks.driver.editAdvance')
            : t('tasks.driver.collectAdvance')
        }
        subtitle={t('tasks.driver.advanceHint')}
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

        <Button
          label={t('common.actions.save')}
          size="lg"
          fullWidth
          haptic="success"
          loading={collect.isPending || update.isPending}
          disabled={value <= 0}
          onPress={() => {
            const done = { onSuccess: onClose };
            if (pending) {
              update.mutate(
                {
                  paymentId: pending.id,
                  amount: value,
                  paymentMethod: method,
                  receiptUrl: receipt,
                },
                done,
              );
            } else {
              collect.mutate(
                {
                  orderId: task.id,
                  amount: value,
                  paymentMethod: method,
                  receiptUrl: receipt,
                },
                done,
              );
            }
          }}
        />

        {pending ? (
          <Button
            label={t('tasks.driver.cancelAdvance')}
            variant="ghost"
            fullWidth
            onPress={() => setConfirmCancel(true)}
          />
        ) : null}
      </Sheet>

      <ConfirmSheet
        visible={confirmCancel}
        onClose={() => setConfirmCancel(false)}
        title={t('tasks.driver.cancelAdvanceTitle')}
        description={t('tasks.driver.cancelAdvanceDesc')}
        destructive
        loading={cancel.isPending}
        onConfirm={() =>
          pending &&
          cancel.mutate(pending.id, {
            onSuccess: () => {
              setConfirmCancel(false);
              onClose();
            },
          })
        }
      />
    </>
  );
}
