import {
  Minus,
  Plus,
  Wallet,
} from 'lucide-react-native';
import { useEffect, useState } from 'react';
import {
  defaultMoneySource,
  moneyPlaceLabel,
  sortMoneyPlaces,
  useMoneyPlaces,
} from '@/modules/money';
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
  splitSalaryPayment,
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
  SegmentedControl,
  Select,
  Sheet,
  SkeletonList,
  Text,
  TextField,
} from '~/components/ui';
import { AccountStatementList } from '~/features/payroll/AccountStatementList';
import { useFormatDate, useTranslation } from '~/i18n';
import { formatMoney, toNumberValue } from '~/lib/format';
import { fromPickedDate } from '~/lib/format-date';
import { useCurrentRole } from '~/stores/auth-store';

/**
 * Xodim kartasining «Hisob» tabi (mobil, `/users/:id?tab=account`): oylik
 * ko'chirma (web bilan bir xil) va yozuv amallari. Ilgari alohida ekran
 * edi (`/payroll/accounts/:id`) — eski manzil shu tabga yo'naltiriladi.
 */
export function EmployeeAccountView({ workerId }: { workerId: string }) {
  const { t } = useTranslation();
  const [month, setMonth] = useState<string | undefined>(undefined);

  const { data, isLoading } = useAccountStatement(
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

  if (isLoading) return <SkeletonList count={3} />;

  if (!data) return <EmptyState title={t('common.error.generic')} />;

  return (
    <>
      <View className="gap-3">
          {/* Pul amallari — ko'chirma ustida (xodim kartasi ichida footer yo'q). */}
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
              label={t('payroll.accounts.recordPayment')}
              icon={Wallet}
              fullWidth
              haptic="medium"
              onPress={() => setSheet('payment')}
            />
          </View>
        <AccountStatementList
          statement={data}
          plan={plan}
          onMonthChange={setMonth}
          // Xato kiritilgan to'lov yoki tuzatishni faqat rahbar o'chiradi.
          onDelete={isAdmin ? setRemoveTarget : undefined}
          // Muhrlangan oy / tizim yozgan mukofot-jarima — sabab bilan bekor.
          onCancel={isAdmin ? setCancelTarget : undefined}
        />
      </View>

      <PaymentSheet
        workerId={workerId ?? ''}
        workerName={data.workerName}
        balance={data.balance}
        payout={data.payout}
        leftOn={data.leftOn ?? null}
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
  leftOn,
  reimbursable,
  visible,
  onClose,
}: {
  workerId: string;
  workerName: string;
  balance: number;
  payout: AccountStatement['payout'];
  /** Ishdan ketgan — qoldiq yakuniy hisob, avans yo'q (web bilan bir xil). */
  leftOn: string | null;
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
  const kinds = allowedPaymentKinds({ payout, reimbursable, leftOn });
  const final = !!leftOn;
  const [rawType, setType] = useState<PaymentType>(defaultPaymentKind(kinds));
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [paidAt, setPaidAt] = useState(new Date());

  // Ro'yxat o'zgarsa (xarajat qaytarildi, boshqa xodim) tanlov undan
  // tushib qolishi mumkin — to'g'rilash RENDER paytida, effektda emas:
  // effektda `setState` qo'shimcha render bosqichini keltirib chiqaradi
  // va bir lahza mavjud bo'lmagan tur tanlangan bo'lib turardi.
  const type = kinds.includes(rawType) ? rawType : defaultPaymentKind(kinds);
  // Oylikchida «Oylik» chegarasi — o'tgan oy uchun qolgani. Ortig'ini
  // server avans qilib yozadi; bu yerda faqat OLDINDAN aytiladi (web bilan
  // bir xil qoida, `splitSalaryPayment`).
  const due =
    !final && payout?.salaried && payout.due != null ? Math.max(0, payout.due) : null;

  // Yakuniy hisobda summa — butun qoldiq (varaq har ochilganda).
  useEffect(() => {
    if (visible && final && balance > 0) setAmount(String(Math.round(balance)));
  }, [visible, final, balance]);
  const amountNum = toNumberValue(amount) ?? 0;
  // Pul QAYERDAN — o'z kassasi, karta yoki bank (web bilan bir xil qoida).
  const { data: places } = useMoneyPlaces(visible);
  const sources = sortMoneyPlaces((places ?? []).filter((p) => p.canSend && p.kind !== 'click'));
  const [sourcePick, setSourcePick] = useState<string | null>(null);
  const source = sources.find((p) => p.id === sourcePick) ?? defaultMoneySource(sources);
  const placeName = (p: (typeof sources)[number]) => {
    const l = moneyPlaceLabel(p);
    return t(l.key, l.params);
  };
  // Naqd kassadan berilsa — bo'sh puli yetmasa OLDINDAN aytiladi, to'silmaydi.
  const isCashSource = source?.kind === 'cash_drawer' || source?.kind === 'owner_cash';
  const cashAvailable = source?.available != null ? Number(source.available) : null;
  const cashShort =
    isCashSource && cashAvailable != null && amountNum > 0 && amountNum > cashAvailable + 0.01;
  const split =
    type === 'settlement' && due !== null && amountNum > 0
      ? splitSalaryPayment(amountNum, due)
      : null;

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
          label:
            final && value === 'settlement'
              ? t('payroll.accounts.kindFinal')
              : t(`payroll.accounts.${value}`),
        }))}
      />
      <Text variant="caption" tone="muted">
        {final && type === 'settlement'
          ? `${t('payroll.accounts.payDialog.finalSub')} · ${t('payroll.accounts.payDialog.finalNote')}`
          : type === 'advance' && !kinds.includes('settlement') && payout?.nextDay
            ? t('payroll.accounts.payDialog.advanceOnlyHint', {
                date: formatDate(payout.nextDay),
              })
            : t(`payroll.accounts.kindHint.${type}`)}
      </Text>

      {sources.length > 1 ? (
        <Select
          label={t('payroll.accounts.payDialog.source')}
          value={source?.id ?? null}
          onChange={setSourcePick}
          options={sources.map((p) => ({ value: p.id, label: placeName(p) }))}
        />
      ) : null}
      <NumberField
        label={t('common.fields.paymentAmount')}
        value={amount}
        onChangeValue={setAmount}
      />
      {type === 'settlement' && due !== null && due > 0 ? (
        <Text variant="caption" tone="muted">
          {`${t('payroll.accounts.payDialog.dueFill')}: ${formatMoney(due)}`}
        </Text>
      ) : null}
      {split && split.advance > 0 ? (
        <Text variant="caption" tone="warning">
          {split.salary > 0
            ? t('payroll.accounts.payDialog.splitHint', {
                salary: formatMoney(split.salary),
                advance: formatMoney(split.advance),
              })
            : t('payroll.accounts.payDialog.allAdvanceHint')}
        </Text>
      ) : null}
      {cashShort ? (
        <Text variant="caption" tone="warning">
          {t('payroll.accounts.payDialog.cashShort', {
            cash: formatMoney(Math.max(0, cashAvailable ?? 0)),
          })}
        </Text>
      ) : null}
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
              sourcePlaceId: source?.id,
            },
            {
              onSuccess: () => {
                setAmount('');
                setNote('');
                setSourcePick(null);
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
