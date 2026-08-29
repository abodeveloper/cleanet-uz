import {
  Banknote,
  Lock,
  TrendingDown,
  Unlock,
} from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';
import {
  useCashClose,
  useRecordEncashment,
  useReopenCashClose,
  useSaveCashClose,
} from '@/modules/reports';
import {
  Button,
  Card,
  CardHeader,
  ConfirmSheet,
  DateField,
  Divider,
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
import { toBusinessDateKey } from '~/lib/format-date';

type DetailTab = 'payments' | 'expenses' | 'salary' | 'pending';

/**
 * Kunlik kassa yopish. Faqat NAQD hisoblanadi — click/terminal kassaga
 * tushmaydi (web'dagi bilan bir xil qoida, izoh ham shuni takrorlaydi).
 */
export default function CashCloseScreen() {
  const { t } = useTranslation();
  const { formatDate, formatDateTime } = useFormatDate();
  const labels = useLabels();

  const [date, setDate] = useState(() => toBusinessDateKey(new Date()));
  const [counted, setCounted] = useState('');
  const [note, setNote] = useState('');
  const [confirmClose, setConfirmClose] = useState(false);
  const [confirmReopen, setConfirmReopen] = useState(false);
  const [detailTab, setDetailTab] = useState<DetailTab>('payments');
  const [encashOpen, setEncashOpen] = useState(false);
  const [encashAmount, setEncashAmount] = useState('');
  const [encashNote, setEncashNote] = useState('');

  const { data, isLoading, refetch, isRefetching } = useCashClose(date);
  const save = useSaveCashClose();
  const reopen = useReopenCashClose();
  const encash = useRecordEncashment(date);

  const record = data?.record;
  const isClosed = Boolean(record?.isClosed);
  const expected = Number(data?.netCashExpected ?? 0);
  const countedValue = toNumberValue(counted) ?? 0;
  const diff = countedValue - expected;

  return (
    <>
      <ScreenHeader
        title={t('finance.cashClose.title')}
        subtitle={t('finance.cashClose.description')}
      />

      <Screen onRefresh={() => void refetch()} refreshing={isRefetching}>
        <DateField
          value={new Date(`${date}T12:00:00Z`)}
          onChange={(picked) => setDate(toBusinessDateKey(picked))}
        />

        {isLoading ? (
          <SkeletonList count={3} />
        ) : (
          <>
            {isClosed ? (
              <Card tone="primary">
                <View className="flex-row items-center gap-2">
                  <Lock size={18} color="#14d34b" />
                  <Text variant="bodyStrong">
                    {t('finance.cashClose.closedBanner', {
                      name: record?.closedByName ?? '—',
                      time: record?.closedAt
                        ? formatDateTime(record.closedAt)
                        : '—',
                    })}
                  </Text>
                </View>
              </Card>
            ) : null}

            <Card>
              <CardHeader
                title={t('finance.cashClose.formulaTitle')}
                subtitle={t('finance.cashClose.formulaHint')}
                icon={Banknote}
              />
              <StatRow
                label={t('finance.cashClose.openingBalance')}
                value={formatMoney(data?.openingBalance ?? 0)}
              />
              <StatRow
                label={t('finance.cashClose.cashIn')}
                value={`+ ${formatMoney(data?.cashIn ?? 0)}`}
                tone="success"
              />
              <StatRow
                label={t('finance.cashClose.expenses')}
                value={`− ${formatMoney(data?.expensesTotal ?? 0)}`}
                tone="destructive"
              />
              <StatRow
                label={t('finance.cashClose.salaryPaid')}
                value={`− ${formatMoney(data?.salaryPaid ?? 0)}`}
                tone="destructive"
              />
              <StatRow
                label={t('finance.cashClose.encashmentTotal')}
                value={`− ${formatMoney(data?.encashmentTotal ?? 0)}`}
              />
              <View className="mt-2 border-t border-divider pt-2">
                <StatRow
                  label={t('finance.cashClose.netCash')}
                  value={formatMoney(expected)}
                  tone="primary"
                />
              </View>
            </Card>

            <Card>
              <NumberField
                label={t('finance.cashClose.countedLabel')}
                hint={t('finance.cashClose.countedHint')}
                value={counted}
                onChangeValue={setCounted}
                editable={!isClosed}
              />
              {/* Farq faqat summa kiritilgach ma'noga ega — aks holda
                  uzun ko'rsatma qiymat ustuniga sig'may ketardi. */}
              {counted ? (
                <StatRow
                  label={t('finance.cashClose.diffLabel')}
                  value={formatMoney(diff)}
                  tone={Math.abs(diff) < 0.01 ? 'success' : 'destructive'}
                />
              ) : (
                <Text variant="caption" tone="muted" className="py-1.5">
                  {t('finance.cashClose.diffEmpty')}
                </Text>
              )}
              <TextField
                label={t('finance.cashClose.noteLabel')}
                placeholder={t('finance.cashClose.notePlaceholder')}
                value={note}
                onChangeText={setNote}
                editable={!isClosed}
                multiline
              />
            </Card>

            {data?.pending.count ? (
              <Card tone="warning">
                <CardHeader
                  title={t('dashboard.attention.pendingHandover')}
                  subtitle={formatMoney(data.pending.total)}
                  icon={TrendingDown}
                  iconTone="warning"
                />
              </Card>
            ) : null}

            {/* Tafsilotlar: jamlanma raqam ortidagi yozuvlar. Kassir
                farqni izlaganda aynan shu ro'yxatlar kerak bo'ladi. */}
            {data ? (
              <>
                <SegmentedControl<DetailTab>
                  value={detailTab}
                  onChange={setDetailTab}
                  options={[
                    {
                      value: 'payments',
                      label: t('finance.cashClose.tabPayments'),
                      count: data.payments.length,
                    },
                    {
                      value: 'expenses',
                      label: t('finance.cashClose.tabExpenses'),
                      count: data.expenses.length,
                    },
                    {
                      value: 'salary',
                      label: t('finance.cashClose.tabSalary'),
                      count: data.salaryPayments.length,
                    },
                    {
                      value: 'pending',
                      label: t('finance.cashClose.tabPending'),
                      count: data.pending.count,
                    },
                  ]}
                />

                <Card padded={false}>
                  {detailTab === 'payments' ? (
                    <DetailList
                      rows={data.payments.map((row) => ({
                        id: row.id,
                        title: `#${row.orderNumber} · ${formatMoney(row.amount)}`,
                        subtitle: [
                          row.customerName,
                          labels.payment[row.paymentMethod] ??
                            row.paymentMethod,
                          formatDateTime(row.createdAt),
                        ]
                          .filter(Boolean)
                          .join(' · '),
                      }))}
                      empty={t('finance.cashClose.noPayments')}
                    />
                  ) : null}

                  {detailTab === 'expenses' ? (
                    <DetailList
                      rows={data.expenses.map((row) => ({
                        id: row.id,
                        title: `${labels.expenseCategories.find((c) => c.value === row.category)?.label ?? row.category} · ${formatMoney(row.amount)}`,
                        subtitle: [
                          row.note,
                          row.createdByName,
                          formatDateTime(row.spentAt),
                        ]
                          .filter(Boolean)
                          .join(' · '),
                      }))}
                      empty={t('finance.cashClose.noExpenses')}
                    />
                  ) : null}

                  {detailTab === 'salary' ? (
                    <DetailList
                      rows={data.salaryPayments.map((row) => ({
                        id: row.id,
                        title: `${row.workerName} · ${formatMoney(row.amount)}`,
                        subtitle: [
                          t(`payroll.accounts.${row.type}`),
                          row.note,
                          formatDateTime(row.paidAt),
                        ]
                          .filter(Boolean)
                          .join(' · '),
                      }))}
                      empty={t('finance.cashClose.noSalary')}
                    />
                  ) : null}

                  {detailTab === 'pending' ? (
                    <DetailList
                      rows={(data.pendingPayments ?? []).map((row) => ({
                        id: row.id,
                        title: `#${row.orderNumber} · ${formatMoney(row.amount)}`,
                        subtitle: [
                          row.collectedByName,
                          labels.payment[row.paymentMethod] ??
                            row.paymentMethod,
                          formatDateTime(row.createdAt),
                        ]
                          .filter(Boolean)
                          .join(' · '),
                      }))}
                      empty={t('finance.cashClose.noPending')}
                    />
                  ) : null}
                </Card>
              </>
            ) : null}

            {isClosed ? (
              <Button
                label={t('finance.cashClose.reopen')}
                icon={Unlock}
                variant="outline"
                size="lg"
                fullWidth
                onPress={() => setConfirmReopen(true)}
              />
            ) : (
              <View className="gap-2">
                <Button
                  label={t('finance.cashClose.encashBtn')}
                  variant="outline"
                  fullWidth
                  onPress={() => setEncashOpen(true)}
                />
                <Button
                  label={t('finance.cashClose.saveDraft')}
                  variant="secondary"
                  fullWidth
                  loading={save.isPending}
                  disabled={!counted}
                  onPress={() =>
                    save.mutate({
                      date,
                      countedCash: countedValue,
                      note: note.trim() || undefined,
                    })
                  }
                />
                <Button
                  label={t('finance.cashClose.closeDay')}
                  icon={Lock}
                  size="lg"
                  fullWidth
                  haptic="medium"
                  disabled={!counted}
                  onPress={() => setConfirmClose(true)}
                />
              </View>
            )}
          </>
        )}
      </Screen>

      <ConfirmSheet
        visible={confirmClose}
        onClose={() => setConfirmClose(false)}
        loading={save.isPending}
        title={t('finance.cashClose.confirmCloseTitle')}
        description={t('finance.cashClose.confirmCloseDesc', {
          date: formatDate(`${date}T12:00:00Z`),
          counted: formatMoney(countedValue),
          diff: formatMoney(diff),
        })}
        confirmLabel={t('finance.cashClose.closeDay')}
        onConfirm={() =>
          save.mutate(
            {
              date,
              countedCash: countedValue,
              note: note.trim() || undefined,
              close: true,
            },
            { onSuccess: () => setConfirmClose(false) },
          )
        }
      />

      <ConfirmSheet
        visible={confirmReopen}
        onClose={() => setConfirmReopen(false)}
        loading={reopen.isPending}
        title={t('finance.cashClose.confirmReopenTitle')}
        description={t('finance.cashClose.confirmReopenDesc', {
          date: formatDate(`${date}T12:00:00Z`),
        })}
        confirmLabel={t('finance.cashClose.reopen')}
        onConfirm={() =>
          reopen.mutate(date, { onSuccess: () => setConfirmReopen(false) })
        }
      />

      <Sheet
        visible={encashOpen}
        onClose={() => setEncashOpen(false)}
        title={t('finance.cashClose.encashTitle')}
        subtitle={t('finance.cashClose.encashDesc')}
      >
        <NumberField
          label={t('finance.cashClose.encashAmountLabel')}
          value={encashAmount}
          onChangeValue={setEncashAmount}
        />
        <TextField
          label={t('finance.cashClose.encashNoteLabel')}
          placeholder={t('finance.cashClose.encashNotePlaceholder')}
          value={encashNote}
          onChangeText={setEncashNote}
        />
        <Button
          label={t('finance.cashClose.encashConfirm')}
          size="lg"
          fullWidth
          haptic="medium"
          loading={encash.isPending}
          disabled={(toNumberValue(encashAmount) ?? 0) <= 0}
          onPress={() =>
            encash.mutate(
              {
                amount: toNumberValue(encashAmount) ?? 0,
                note: encashNote.trim() || undefined,
              },
              {
                onSuccess: () => {
                  setEncashAmount('');
                  setEncashNote('');
                  setEncashOpen(false);
                },
              },
            )
          }
        />
      </Sheet>
    </>
  );
}


/** Kassa tafsiloti — bir xil ko'rinishdagi qatorlar ro'yxati. */
function DetailList({
  rows,
  empty,
}: {
  rows: { id: string; title: string; subtitle: string }[];
  empty: string;
}) {
  if (rows.length === 0) {
    return (
      <View className="p-4">
        <Text variant="body" tone="muted">
          {empty}
        </Text>
      </View>
    );
  }

  return (
    <>
      {rows.map((row, index) => (
        <View key={row.id}>
          {index > 0 ? <Divider /> : null}
          <View className="gap-0.5 px-4 py-3">
            <Text variant="bodyStrong">{row.title}</Text>
            {row.subtitle ? (
              <Text variant="caption" tone="muted">
                {row.subtitle}
              </Text>
            ) : null}
          </View>
        </View>
      ))}
    </>
  );
}
