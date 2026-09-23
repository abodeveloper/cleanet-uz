import { useLocalSearchParams } from 'expo-router';
import {
  Minus,
  Plus,
  Wallet,
} from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';
import type {
  AccountStatement,
  AdjustmentType,
  PaymentType,
  StatementRow,
} from '@/modules/payroll';
import {
  allowedPaymentKinds,
  defaultPaymentKind,
  useAccountStatement,
  useCompensationPlan,
  useCancelAdjustment,
  useDeleteAdjustment,
  useDeletePayment,
  useRecordAdjustment,
  useRecordPayment,
} from '@/modules/payroll';
import {
  manualPenaltyTypesForRole,
  type PenaltyTypeId,
} from '@/modules/payroll/penalty-type-ids';
import {
  Button,
  ConfirmSheet,
  DateField,
  EmptyState,
  NumberField,
  Screen,
  ScreenHeader,
  SegmentedControl,
  Sheet,
  SkeletonList,
  Text,
  TextField,
} from '~/components/ui';
import { AccountStatementList } from '~/features/payroll/AccountStatementList';
import { useFormatDate, useLabels, useTranslation } from '~/i18n';
import { formatMoney, toNumberValue } from '~/lib/format';
import { fromPickedDate } from '~/lib/format-date';
import { useCurrentRole } from '~/stores/auth-store';

/**
 * Xodim hisobi: oylik ko'chirma (web bilan bir xil) va yozuv amallari.
 */
export default function EmployeeAccountScreen() {
  const { workerId } = useLocalSearchParams<{ workerId: string }>();
  const { t } = useTranslation();
  const labels = useLabels();
  const [month, setMonth] = useState<string | undefined>(undefined);

  const { data, isLoading, refetch, isRefetching } = useAccountStatement(
    workerId,
    month,
  );
  const { data: plan } = useCompensationPlan(workerId);

  const [sheet, setSheet] = useState<
    null | 'payment' | 'bonus' | 'penalty'
  >(null);
  const [removeTarget, setRemoveTarget] = useState<StatementRow | null>(null);
  const role = useCurrentRole();
  const isAdmin = role === 'company_admin';
  const deletePayment = useDeletePayment();
  const deleteAdjustment = useDeleteAdjustment();
  const cancelAdjustment = useCancelAdjustment();
  const [cancelTarget, setCancelTarget] = useState<StatementRow | null>(null);
  const [cancelReason, setCancelReason] = useState('');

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
        <AccountStatementList
          statement={data}
          plan={plan}
          onMonthChange={setMonth}
          // Xato kiritilgan to'lov yoki tuzatishni faqat rahbar o'chiradi.
          onDelete={isAdmin ? setRemoveTarget : undefined}
          // Muhrlangan oy / tizim yozgan mukofot-jarima — sabab bilan bekor.
          onCancel={isAdmin ? setCancelTarget : undefined}
        />
      </Screen>

      <PaymentSheet
        workerId={workerId ?? ''}
        workerName={data.workerName}
        balance={data.balance}
        payout={data.payout}
        reimbursable={data.reimbursable}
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

      <Sheet
        visible={cancelTarget !== null}
        onClose={() => {
          setCancelTarget(null);
          setCancelReason('');
        }}
        title={
          cancelTarget?.kind === 'bonus'
            ? t('payroll.cancelAdjustment.titleBonus')
            : t('payroll.cancelAdjustment.titlePenalty')
        }
        subtitle={
          cancelTarget
            ? cancelTarget.kind === 'bonus'
              ? t('payroll.cancelAdjustment.descBonus', {
                  amount: formatMoney(cancelTarget.amount),
                })
              : t('payroll.cancelAdjustment.descPenalty', {
                  amount: formatMoney(cancelTarget.amount),
                })
            : undefined
        }
        scrollable
      >
        <TextField
          label={t('payroll.cancelAdjustment.reasonLabel')}
          placeholder={t('payroll.cancelAdjustment.reasonPlaceholder')}
          value={cancelReason}
          onChangeText={setCancelReason}
          multiline
          required
        />
        <Button
          label={t('payroll.cancelAdjustment.confirm')}
          variant="destructive"
          size="lg"
          fullWidth
          haptic="success"
          loading={cancelAdjustment.isPending}
          disabled={cancelReason.trim().length < 3}
          onPress={() => {
            if (!cancelTarget?.id) return;
            cancelAdjustment.mutate(
              { id: cancelTarget.id, reason: cancelReason.trim() },
              {
                onSuccess: () => {
                  setCancelTarget(null);
                  setCancelReason('');
                },
              },
            );
          }}
        />
      </Sheet>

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
              ? removeTarget.paidOut
                ? t('payroll.adjustment.deleteDescBonusPaid', {
                    amount: formatMoney(removeTarget.amount),
                  })
                : t('payroll.adjustment.deleteDescBonus', {
                    amount: formatMoney(removeTarget.amount),
                  })
              : removeTarget.kind === 'penalty'
                ? t('payroll.adjustment.deleteDescPenalty', {
                    amount: formatMoney(removeTarget.amount),
                  })
                : t('payroll.accounts.deletePaymentDesc', {
                    type: t('payroll.statement.rows.payout'),
                    amount: formatMoney(removeTarget.amount),
                  })
            : undefined
        }
        destructive
        loading={deletePayment.isPending || deleteAdjustment.isPending}
        onConfirm={() => {
          if (!removeTarget?.id) return;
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
  payout,
  reimbursable,
  visible,
  onClose,
}: {
  workerId: string;
  workerName: string;
  balance: number;
  payout: AccountStatement['payout'];
  reimbursable: number;
  visible: boolean;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const { formatDate } = useFormatDate();
  const record = useRecordPayment();

  // Tanlov YAGONA qoidadan — web va server ham shunga bo'ysunadi.
  // Ilgari bu yerda uchala tur doim ko'rsatilar va odatiysi «Avans» edi:
  // kunlik xodimga avans tushunchasi yo'q (uning qoldig'i ishlab topilgan
  // pul), server esa endi bunday yozuvni rad etadi — ya'ni ro'yxat
  // to'g'rilanmasa kassir tugmani bosib xato oynasiga tushardi.
  const kinds = allowedPaymentKinds({ payout, reimbursable });
  const [rawType, setType] = useState<PaymentType>(defaultPaymentKind(kinds));
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [paidAt, setPaidAt] = useState(new Date());

  // Ro'yxat o'zgarsa (xarajat qaytarildi, boshqa xodim) tanlov undan
  // tushib qolishi mumkin — to'g'rilash RENDER paytida, effektda emas:
  // effektda `setState` qo'shimcha render bosqichini keltirib chiqaradi
  // va bir lahza mavjud bo'lmagan tur tanlangan bo'lib turardi.
  const type = kinds.includes(rawType) ? rawType : defaultPaymentKind(kinds);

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
        options={kinds.map((value) => ({
          value,
          label: t(`payroll.accounts.${value}`),
        }))}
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
