import { useLocalSearchParams } from 'expo-router';
import {
  HandCoins,
  Minus,
  Plus,
  Receipt,
  Trash2,
  Wallet,
} from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';
import type {
  AccountTransaction,
  AdjustmentType,
  PaymentType,
} from '@/modules/payroll';
import {
  useDeleteAdjustment,
  useDeletePayment,
  useEmployeeAccount,
  useRecordAdjustment,
  useRecordPayment,
} from '@/modules/payroll';
import {
  manualPenaltyTypesForRole,
  type PenaltyTypeId,
} from '@/modules/payroll/penalty-type-ids';
import {
  Badge,
  Button,
  Card,
  CardHeader,
  ConfirmSheet,
  DateField,
  Divider,
  EmptyState,
  IconButton,
  NumberField,
  Screen,
  ScreenHeader,
  SegmentedControl,
  Sheet,
  SkeletonList,
  StatRow,
  Text,
  TextField,
} from '~/components/ui';
import { useFormatDate, useLabels, useTranslation } from '~/i18n';
import { formatMoney, toNumberValue } from '~/lib/format';
import { fromPickedDate } from '~/lib/format-date';
import { useCurrentRole } from '~/stores/auth-store';

/** To'lov va tuzatish turlari — faqat shular o'chirilishi mumkin. */
const PAYMENT_KINDS = ['advance', 'settlement', 'reimbursement'];
const ADJUSTMENT_KINDS = ['bonus', 'penalty'];

/** Hisobga kredit sifatida tushadigan turlar — qolgani debet (to'lov). */
const CREDIT_KINDS = ['accrual', 'expense_due', 'bonus'];

/**
 * Xodim hisobi: qoldiq, jurnal va yozuv amallari.
 *
 * Qoldiq = hisoblangan (yopilgan) ± mukofot/jarima + qoplanadigan − berilgan.
 * Ish haqi yopilishi bu yerda emas — «Ish haqi → Davrni yopish»da.
 */
export default function EmployeeAccountScreen() {
  const { workerId } = useLocalSearchParams<{ workerId: string }>();
  const { t } = useTranslation();
  const labels = useLabels();
  const { formatDate } = useFormatDate();

  const { data, isLoading, refetch, isRefetching } =
    useEmployeeAccount(workerId);

  const [sheet, setSheet] = useState<
    null | 'payment' | 'bonus' | 'penalty'
  >(null);
  const [removeTarget, setRemoveTarget] = useState<AccountTransaction | null>(
    null,
  );
  const role = useCurrentRole();
  const isAdmin = role === 'company_admin';
  const deletePayment = useDeletePayment();
  const deleteAdjustment = useDeleteAdjustment();

  if (isLoading) {
    return (
      <>
        <ScreenHeader title={t('payroll.accounts.title')} />
        <Screen>
          <SkeletonList count={3} />
        </Screen>
      </>
    );
  }

  if (!data) {
    return (
      <>
        <ScreenHeader title={t('payroll.accounts.title')} />
        <Screen>
          <EmptyState title={t('common.error.generic')} />
        </Screen>
      </>
    );
  }

  const balance = Number(data.balance ?? 0);

  return (
    <>
      <ScreenHeader
        title={data.workerName}
        subtitle={labels.roles[data.role] ?? data.role}
      />

      <Screen
        onRefresh={() => void refetch()}
        refreshing={isRefetching}
        footer={
          <View className="gap-2">
            <View className="flex-row gap-2">
              <Button
                label={t('payroll.adjustment.openBonus')}
                icon={Plus}
                variant="outline"
                className="flex-1"
                onPress={() => setSheet('bonus')}
              />
              <Button
                label={t('payroll.adjustment.openPenalty')}
                icon={Minus}
                variant="outline"
                className="flex-1"
                onPress={() => setSheet('penalty')}
              />
            </View>
            <Button
              label={t('payroll.accounts.payTitle', { name: '' }).replace(
                ' — ',
                '',
              )}
              icon={Wallet}
              fullWidth
              haptic="medium"
              onPress={() => setSheet('payment')}
            />
          </View>
        }
      >
        <Card tone={balance > 0 ? 'primary' : 'default'}>
          <Text variant="label" tone="muted">
            {t('payroll.accounts.totalOwed')}
          </Text>
          <Text
            variant="display"
            tone={balance > 0 ? 'primary' : 'default'}
            adjustsFontSizeToFit
            numberOfLines={1}
          >
            {formatMoney(balance)}
          </Text>
          <Text variant="caption" tone="muted">
            {t('payroll.accounts.description')}
          </Text>
        </Card>

        <Card>
          <CardHeader title={t('payroll.accounts.title')} icon={HandCoins} />
          <StatRow
            label={t('payBreakdown.accrualTitle')}
            value={formatMoney(data.accrued)}
          />
          <StatRow
            label={t('payroll.accounts.pending')}
            value={formatMoney(data.pending)}
          />
          <StatRow
            label={t('payBreakdown.paidReimbursement')}
            value={formatMoney(data.reimbursable)}
          />
          <StatRow
            label={t('payroll.accounts.totalPaid')}
            value={formatMoney(data.paid)}
            tone="success"
          />
        </Card>

        {(data.unreimbursedExpenses ?? []).length > 0 ? (
          <Card>
            <CardHeader title={t('nav.expenses')} icon={Receipt} />
            {data.unreimbursedExpenses.map((expense) => (
              <StatRow
                key={expense.id}
                label={`${
                  labels.expenseCategories.find(
                    (category) => category.value === expense.category,
                  )?.label ?? expense.category
                } · ${formatDate(expense.spentAt)}`}
                value={formatMoney(expense.amount)}
              />
            ))}
          </Card>
        ) : null}

        <Card padded={false}>
          <View className="p-4 pb-2">
            <CardHeader title={t('payBreakdown.cashTitle')} />
          </View>
          {data.transactions.length === 0 ? (
            <View className="p-4">
              <Text variant="body" tone="muted">
                {t('payroll.history.empty')}
              </Text>
            </View>
          ) : (
            data.transactions.map((transaction, index) => {
              const isCredit = CREDIT_KINDS.includes(transaction.kind);
              // Xato kiritilgan to'lov yoki tuzatishni faqat rahbar
              // o'chira oladi; hisob-kitob shu bilan tiklanadi.
              const removable =
                isAdmin &&
                (PAYMENT_KINDS.includes(transaction.kind) ||
                  ADJUSTMENT_KINDS.includes(transaction.kind));
              return (
                <View key={transaction.id}>
                  {index > 0 ? <Divider /> : null}
                  <View className="flex-row items-start gap-3 px-4 py-3">
                    <View className="flex-1 gap-1">
                      <Text variant="bodyStrong">
                        {t(`payroll.accounts.${transaction.kind}`)}
                      </Text>
                      <Text variant="caption" tone="muted">
                        {formatDate(transaction.date)}
                      </Text>
                      {transaction.kind === 'penalty' && transaction.penaltyType ? (
                        <Text variant="caption" tone="muted">
                          {t(
                            `penaltyTypes.${transaction.penaltyType}` as 'penaltyTypes.other',
                          )}
                        </Text>
                      ) : null}
                      {transaction.note ? (
                        <Text variant="caption" tone="muted">
                          {transaction.note}
                        </Text>
                      ) : null}
                    </View>
                    <Badge
                      label={`${isCredit ? '+' : '−'} ${formatMoney(
                        transaction.amount,
                      )}`}
                      tone={isCredit ? 'success' : 'neutral'}
                    />
                    {removable ? (
                      <IconButton
                        icon={Trash2}
                        accessibilityLabel={t('common.actions.delete')}
                        size={32}
                        onPress={() => setRemoveTarget(transaction)}
                      />
                    ) : null}
                  </View>
                </View>
              );
            })
          )}
        </Card>
      </Screen>

      <PaymentSheet
        workerId={workerId ?? ''}
        workerName={data.workerName}
        balance={balance}
        visible={sheet === 'payment'}
        onClose={() => setSheet(null)}
      />
      <AdjustmentSheet
        workerId={workerId ?? ''}
        workerRole={data.role}
        kind="bonus"
        visible={sheet === 'bonus'}
        onClose={() => setSheet(null)}
      />
      <AdjustmentSheet
        workerId={workerId ?? ''}
        workerRole={data.role}
        kind="penalty"
        visible={sheet === 'penalty'}
        onClose={() => setSheet(null)}
      />

      <ConfirmSheet
        visible={removeTarget !== null}
        onClose={() => setRemoveTarget(null)}
        title={
          removeTarget?.kind === 'bonus'
            ? t('payroll.adjustment.deleteTitleBonus')
            : removeTarget?.kind === 'penalty'
              ? t('payroll.adjustment.deleteTitlePenalty')
              : t('payroll.accounts.deletePaymentTitle')
        }
        description={
          removeTarget
            ? removeTarget.kind === 'bonus'
              ? t('payroll.adjustment.deleteDescBonus', {
                  amount: formatMoney(removeTarget.amount),
                })
              : removeTarget.kind === 'penalty'
                ? t('payroll.adjustment.deleteDescPenalty', {
                    amount: formatMoney(removeTarget.amount),
                  })
                : t('payroll.accounts.deletePaymentDesc', {
                    amount: formatMoney(removeTarget.amount),
                  })
            : undefined
        }
        destructive
        loading={deletePayment.isPending || deleteAdjustment.isPending}
        onConfirm={() => {
          if (!removeTarget) return;
          const done = { onSuccess: () => setRemoveTarget(null) };
          if (removeTarget.kind === 'bonus' || removeTarget.kind === 'penalty') {
            deleteAdjustment.mutate(
              { id: removeTarget.id, kind: removeTarget.kind },
              done,
            );
          } else {
            deletePayment.mutate(removeTarget.id, done);
          }
        }}
      />
    </>
  );
}

function PaymentSheet({
  workerId,
  workerName,
  balance,
  visible,
  onClose,
}: {
  workerId: string;
  workerName: string;
  balance: number;
  visible: boolean;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const { formatDate } = useFormatDate();
  const record = useRecordPayment();

  const [type, setType] = useState<PaymentType>('advance');
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [paidAt, setPaidAt] = useState(new Date());

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title={t('payroll.accounts.payTitle', { name: workerName })}
      subtitle={formatMoney(balance)}
      scrollable
    >
      <SegmentedControl<PaymentType>
        value={type}
        onChange={setType}
        options={[
          { value: 'advance', label: t('payroll.accounts.advance') },
          { value: 'settlement', label: t('payroll.accounts.settlement') },
          {
            value: 'reimbursement',
            label: t('payroll.accounts.reimbursement'),
          },
        ]}
      />
      <Text variant="caption" tone="muted">
        {t(`payroll.accounts.kindHint.${type}`)}
      </Text>

      <NumberField
        label={t('common.fields.paymentAmount')}
        value={amount}
        onChangeValue={setAmount}
      />
      <DateField value={paidAt} onChange={setPaidAt} />
      <TextField
        label={t('common.fields.notes')}
        value={note}
        onChangeText={setNote}
        multiline
      />

      <Button
        label={t('common.actions.save')}
        size="lg"
        fullWidth
        haptic="success"
        loading={record.isPending}
        disabled={(toNumberValue(amount) ?? 0) <= 0}
        onPress={() =>
          record.mutate(
            {
              workerId,
              type,
              amount: toNumberValue(amount) ?? 0,
              note: note.trim() || undefined,
              paidAt: fromPickedDate(paidAt),
            },
            {
              onSuccess: () => {
                setAmount('');
                setNote('');
                onClose();
              },
            },
          )
        }
      />
    </Sheet>
  );
}

function AdjustmentSheet({
  workerId,
  workerRole,
  kind,
  visible,
  onClose,
}: {
  workerId: string;
  workerRole: string;
  kind: AdjustmentType;
  visible: boolean;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const record = useRecordAdjustment();
  const penaltyOptions = manualPenaltyTypesForRole(workerRole);

  const [penaltyType, setPenaltyType] = useState<PenaltyTypeId>(
    penaltyOptions[0] ?? 'other',
  );
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title={
        kind === 'bonus'
          ? t('payroll.adjustment.titleBonus')
          : t('payroll.adjustment.titlePenalty')
      }
      subtitle={
        kind === 'bonus'
          ? t('payroll.adjustment.descriptionBonus')
          : t('payroll.adjustment.descriptionPenalty')
      }
      scrollable
    >
      {kind === 'penalty' ? (
        <SegmentedControl<PenaltyTypeId>
          value={penaltyType}
          onChange={setPenaltyType}
          options={penaltyOptions.map((id) => ({
            value: id,
            label: t(`penaltyTypes.${id}` as 'penaltyTypes.other'),
          }))}
        />
      ) : null}

      <NumberField
        label={t('payroll.adjustment.amount')}
        value={amount}
        onChangeValue={setAmount}
      />
      <TextField
        label={t('payroll.adjustment.note')}
        placeholder={
          kind === 'bonus'
            ? t('payroll.adjustment.notePlaceholderBonus')
            : t('payroll.adjustment.notePlaceholderPenalty')
        }
        hint={t('payroll.adjustment.noteHint')}
        value={note}
        onChangeText={setNote}
        multiline
        required
      />

      <Button
        label={t('common.actions.save')}
        icon={kind === 'bonus' ? Plus : Minus}
        size="lg"
        fullWidth
        haptic="success"
        loading={record.isPending}
        disabled={(toNumberValue(amount) ?? 0) <= 0 || !note.trim()}
        onPress={() =>
          record.mutate(
            {
              workerId,
              type: kind,
              amount: toNumberValue(amount) ?? 0,
              note: note.trim(),
              ...(kind === 'penalty' ? { penaltyType } : {}),
            },
            {
              onSuccess: () => {
                setAmount('');
                setNote('');
                onClose();
              },
            },
          )
        }
      />
    </Sheet>
  );
}
