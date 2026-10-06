import { useState } from 'react';
import { View } from 'react-native';
import { ReceiptText } from 'lucide-react-native';
import {
  useCashAckExpense,
  useCashAckExpenses,
  type CashAckExpense,
} from '@/modules/expenses';
import { Button, Card, CardHeader, Sheet, Text, TextField } from '~/components/ui';
import { useFormatDate, useLabels, useTranslation } from '~/i18n';
import { formatMoney } from '~/lib/format';

/**
 * Rahbar kassir ishlaydigan kassadan yozgan chiqimlar — KASSIR «Pul berildi»
 * deydi (web'dagi `CashAckExpenses` bilan bir xil qoida). Kassir ish
 * joyida, telefon bilan turadi — kompyuterga yugurtirish kunni yopishni
 * to'sib qo'yardi.
 */
export function CashAckCard({ enabled = true }: { enabled?: boolean }) {
  const { t } = useTranslation();
  const { data = [] } = useCashAckExpenses(enabled);
  const [rejecting, setRejecting] = useState<CashAckExpense | null>(null);
  const mine = data.filter((e) => e.canAck);
  if (!mine.length) return null;
  return (
    <Card tone="warning">
      <CardHeader
        icon={ReceiptText}
        iconTone="warning"
        title={t('cashAck.title', { count: mine.length })}
        subtitle={t('cashAck.hint')}
      />
      <View className="mt-3 gap-3">
        {mine.map((e) => (
          <CashAckItem key={e.id} expense={e} onReject={() => setRejecting(e)} />
        ))}
      </View>
      <RejectSheet expense={rejecting} onClose={() => setRejecting(null)} />
    </Card>
  );
}

function CashAckItem({ expense: e, onReject }: { expense: CashAckExpense; onReject: () => void }) {
  const { t } = useTranslation();
  const { formatDateTime } = useFormatDate();
  const labels = useLabels();
  const ack = useCashAckExpense();
  const category =
    labels.expenseCategories.find((c) => c.value === e.category)?.label ?? e.category;
  return (
    <View className="gap-2">
      <Text variant="bodyStrong">{formatMoney(Number(e.amount))}</Text>
      <Text variant="body">{[category, e.note].filter(Boolean).join(' · ')}</Text>
      <Text variant="caption" tone="muted">
        {[e.createdByName && t('cashAck.by', { name: e.createdByName }), formatDateTime(e.spentAt)]
          .filter(Boolean)
          .join(' · ')}
      </Text>
      <View className="flex-row gap-2">
        <View className="flex-1">
          <Button label={t('cashAck.reject')} variant="outline" fullWidth onPress={onReject} />
        </View>
        <View className="flex-1">
          <Button
            label={t('cashAck.given')}
            fullWidth
            haptic="medium"
            loading={ack.isPending}
            onPress={() => ack.mutate({ id: e.id, accept: true })}
          />
        </View>
      </View>
    </View>
  );
}

function RejectSheet({ expense, onClose }: { expense: CashAckExpense | null; onClose: () => void }) {
  const { t } = useTranslation();
  const ack = useCashAckExpense();
  const [reason, setReason] = useState('');
  const close = () => {
    setReason('');
    onClose();
  };
  return (
    <Sheet
      visible={!!expense}
      onClose={close}
      title={t('cashAck.rejectTitle')}
      subtitle={
        expense ? t('cashAck.rejectDesc', { amount: formatMoney(Number(expense.amount)) }) : undefined
      }
    >
      <TextField
        placeholder={t('cashAck.reasonPlaceholder')}
        value={reason}
        onChangeText={setReason}
      />
      <Button
        label={t('cashAck.reject')}
        variant="destructive"
        size="lg"
        fullWidth
        loading={ack.isPending}
        disabled={reason.trim().length < 2}
        onPress={() =>
          expense &&
          ack.mutate({ id: expense.id, accept: false, reason: reason.trim() }, { onSuccess: close })
        }
      />
    </Sheet>
  );
}
