import { useRouter } from 'expo-router';
import {
  Banknote,
  Lock,
  Send,
  TrendingDown,
  Unlock,
} from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';
import { moneyPlaceLabel, sortMoneyPlaces, type MoneyPlaceKind } from '@/modules/money';
import {
  useCashClose,
  useReopenCashClose,
  useSaveCashClose,
} from '@/modules/reports';
import {
  Button,
  Card,
  CardHeader,
  Callout,
  ConfirmSheet,
  DateField,
  Divider,
  NumberField,
  Screen,
  ScreenHeader,
  SegmentedControl,
  Select,
  SkeletonList,
  StatRow,
  Text,
  TextField,
} from '~/components/ui';
import { useFormatDate, useLabels, useTranslation } from '~/i18n';
import { formatMoney, toNumberValue } from '~/lib/format';
import { toBusinessDateKey } from '~/lib/format-date';
import { useCurrentUser } from '~/stores/auth-store';

type DetailTab = 'payments' | 'expenses' | 'salary' | 'transfers' | 'pending';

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
  // Har kassa o'z kunini yopadi (web bilan bir xil). Bo'sh — o'z kassasi.
  const [placeId, setPlaceId] = useState<string | undefined>(undefined);
  const router = useRouter();
  const isAdmin = useCurrentUser()?.role === 'company_admin';

  const { data, isLoading, refetch, isRefetching } = useCashClose(date, placeId);
  const save = useSaveCashClose();
  const reopen = useReopenCashClose();
  const canClose = Boolean(data?.canClose);
  const placeName = (p: { kind: MoneyPlaceKind; userName: string | null; name?: string | null }) => {
    const l = moneyPlaceLabel(p);
    return t(l.key, l.params);
  };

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
        {data && data.places.length > 1 ? (
          <Select
            label={t('finance.cashClose.placeLabel')}
            value={data.place.id}
            onChange={(v) => {
              setPlaceId(v);
              setCounted('');
              setNote('');
            }}
            options={sortMoneyPlaces(data.places.map((p) => ({ ...p, mine: !!p.mine }))).map((p) => ({
              value: p.id,
              label: placeName(p),
            }))}
          />
        ) : null}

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
                {record?.difference != null && Number(record.difference) !== 0 ? (
                  <Text variant="caption" tone="muted" className="mt-2">
                    {t('finance.cashClose.diffRecorded')}
                  </Text>
                ) : null}
              </Card>
            ) : null}

            <Card>
              <CardHeader
                title={data ? placeName(data.place) : t('finance.cashClose.formulaTitle')}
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
              {Number(data?.transfersIn ?? 0) > 0 ? (
                <StatRow
                  label={t('finance.cashClose.transfersIn')}
                  value={`+ ${formatMoney(data?.transfersIn ?? 0)}`}
                  tone="success"
                />
              ) : null}
              {Number(data?.transfersOut ?? 0) > 0 ? (
                <StatRow
                  label={t('finance.cashClose.transfersOut')}
                  value={`− ${formatMoney(data?.transfersOut ?? 0)}`}
                  tone="destructive"
                />
              ) : null}
              {Number(data?.refunds ?? 0) > 0 ? (
                <StatRow
                  label={t('finance.cashClose.refunds')}
                  value={`− ${formatMoney(data?.refunds ?? 0)}`}
                  tone="destructive"
                />
              ) : null}
              <View className="mt-2 border-t border-divider pt-2">
                <StatRow
                  label={t('finance.cashClose.netCash')}
                  value={formatMoney(expected)}
                  tone={expected < -0.005 ? 'destructive' : 'primary'}
                />
              </View>
              {expected < -0.005 ? (
                <View className="mt-3">
                  <Callout tone="warning" title={t('finance.cashClose.negativeExpected')} />
                </View>
              ) : null}
            </Card>

            <Card>
              <NumberField
                label={t('finance.cashClose.countedLabel')}
                hint={t('finance.cashClose.countedHint')}
                value={counted}
                onChangeValue={setCounted}
                editable={!isClosed && canClose}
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
                editable={!isClosed && canClose}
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
                      value: 'transfers',
                      label: t('finance.cashClose.tabTransfers'),
                      count: data.transfers.length,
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

                  {detailTab === 'transfers' ? (
                    <DetailList
                      rows={data.transfers.map((row) => ({
                        id: row.id,
                        title: `${row.direction === 'in' ? '+' : '−'}${formatMoney(row.amount)}`,
                        subtitle: [
                          `${placeName(row.from)} → ${placeName(row.to)}`,
                          row.createdByName,
                          row.resolvedAt ? formatDateTime(row.resolvedAt) : null,
                        ]
                          .filter(Boolean)
                          .join(' · '),
                      }))}
                      empty={t('finance.cashClose.noTransfers')}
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

            {!canClose && !isClosed ? (
              <Callout tone="info" title={t('finance.cashClose.viewOnly')} />
            ) : null}

            {isClosed ? (
              isAdmin ? (
              <Button
                label={t('finance.cashClose.reopen')}
                icon={Unlock}
                variant="outline"
                size="lg"
                fullWidth
                onPress={() => setConfirmReopen(true)}
              />
              ) : null
            ) : canClose ? (
              <View className="gap-2">
                {/* Pulni topshirish — «Kassalar» da (ikki tomonlama). */}
                <Button
                  label={t('cashboxes.send')}
                  icon={Send}
                  variant="outline"
                  fullWidth
                  onPress={() => router.push('/finance/cashboxes')}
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
                      placeId: data?.place.id,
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
            ) : null}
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
              placeId: data?.place.id,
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
          reopen.mutate(
            { date, placeId: data?.place.id },
            { onSuccess: () => setConfirmReopen(false) },
          )
        }
      />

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
