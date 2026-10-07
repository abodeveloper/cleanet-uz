import { BookOpenText } from 'lucide-react-native';
import { MoneyGuideSheet } from '~/features/finance/MoneyGuideSheet';
import { useLocalSearchParams, useRouter } from 'expo-router';
import {
  Banknote,
  Lock,
  Send,
  TrendingDown,
  Unlock,
} from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';
import { moneyPlaceLabel, sortMoneyPlaces, transferLines, type MoneyPlaceKind } from '@/modules/money';
import {
  useCashClose,
  useReopenCashClose,
  useSaveCashClose,
} from '@/modules/reports';
import {
  Button,
  IconButton,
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
import { CashAckCard } from '~/features/finance/CashAckCard';
import { ShiftHandoverCard } from '~/features/finance/ShiftHandoverCard';

type DetailTab = 'payments' | 'expenses' | 'salary' | 'transfers' | 'pending';

/**
 * Kunlik kassa yopish. Faqat NAQD hisoblanadi — click/terminal kassaga
 * tushmaydi (web'dagi bilan bir xil qoida, izoh ham shuni takrorlaydi).
 */
export default function CashCloseScreen() {
  const { t } = useTranslation();
  const [guideOpen, setGuideOpen] = useState(false);
  const { formatDate, formatDateTime } = useFormatDate();
  const labels = useLabels();

  // «Yopilgan kunlar»dan kelganda — o'sha kun va o'sha kassa ochiladi
  // (ilgari havola e'tiborga olinmas, har doim bugungi kun chiqardi).
  const route = useLocalSearchParams<{ date?: string; placeId?: string }>();
  const [date, setDate] = useState(() =>
    route.date && /^\d{4}-\d{2}-\d{2}$/.test(route.date) ? route.date : toBusinessDateKey(new Date()),
  );
  const [counted, setCounted] = useState('');
  const [note, setNote] = useState('');
  // Rahbarga topshiriladigan summa; `null` — o'zgartirilmagan: hammasi (web bilan bir xil).
  const [confirmClose, setConfirmClose] = useState(false);
  const [confirmReopen, setConfirmReopen] = useState(false);
  const [detailTab, setDetailTab] = useState<DetailTab>('payments');
  // Har kassa o'z kunini yopadi (web bilan bir xil). Bo'sh — o'z kassasi.
  const [placeId, setPlaceId] = useState<string | undefined>(route.placeId || undefined);
  const router = useRouter();
  const role = useCurrentUser()?.role;
  const isAdmin = role === 'company_admin';

  const { data, isLoading, refetch, isRefetching } = useCashClose(date, placeId);
  const staffCashIn = Number(data?.staffCashIn ?? 0);
  const save = useSaveCashClose();
  const reopen = useReopenCashClose();
  const canClose = Boolean(data?.canClose);
  const placeName = (p: { kind: MoneyPlaceKind; userName: string | null; name?: string | null }) => {
    const l = moneyPlaceLabel(p);
    return t(l.key, l.params);
  };

  const record = data?.record;
  const isClosed = Boolean(record?.isClosed);
  // Yopilgan kunda — yopish paytidagi raqam (web bilan bir xil): keyingi
  // harakat alohida izoh bilan, ikkinchi «bo'lishi kerak» summa bo'lib emas.
  const liveExpected = Number(data?.netCashExpected ?? 0);
  const snapshotExpected =
    isClosed && record?.expectedCash != null ? Number(record.expectedCash) : null;
  const expected = snapshotExpected ?? liveExpected;
  const afterCloseMoves = snapshotExpected != null ? liveExpected - snapshotExpected : 0;
  const countedValue = toNumberValue(counted) ?? 0;
  const diff = countedValue - expected;
  // Web bilan bir xil: farq bilan yopishda sabab MAJBURIY (server ham rad etadi).
  const noteRequired = Boolean(counted) && Math.abs(diff) >= 0.01;
  const noteMissing = noteRequired && note.trim().length < 2;


  return (
    <>
      <ScreenHeader
        title={t('finance.cashClose.title')}
        subtitle={t('finance.cashClose.description')}
        right={<IconButton icon={BookOpenText} accessibilityLabel={t('moneyGuide.title')} onPress={() => setGuideOpen(true)} />}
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

            {/* Smena topshirish — faqat BUGUN va umumiy kassada. */}
            {data &&
            date === toBusinessDateKey(new Date()) &&
            data.place.kind === 'cash_drawer' &&
            !data.place.userId ? (
              <ShiftHandoverCard placeId={data.place.id} />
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
              {staffCashIn > 0 ? (
                <>
                  <StatRow
                    label={t('finance.cashClose.cashInDirect')}
                    value={`+ ${formatMoney(Number(data?.cashIn ?? 0) - staffCashIn)}`}
                    tone="success"
                  />
                  <StatRow
                    label={t('finance.cashClose.cashInStaff')}
                    value={`+ ${formatMoney(staffCashIn)}`}
                    tone="success"
                  />
                </>
              ) : (
                <StatRow
                  label={t('finance.cashClose.cashIn')}
                  value={`+ ${formatMoney(data?.cashIn ?? 0)}`}
                  tone="success"
                />
              )}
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
              {/* O'tkazmalar — kimdan / kimga (web bilan bir xil `transferLines`). */}
              {transferLines(data?.transfers ?? [], { in: data?.transfersIn ?? 0, out: data?.transfersOut ?? 0 }).map((l) => (
                <StatRow
                  key={`${l.direction}:${l.counterpart?.id ?? 'other'}`}
                  label={
                    l.counterpart
                      ? t(
                          l.direction === 'in' ? 'finance.cashClose.transferFrom' : 'finance.cashClose.transferTo',
                          { place: placeName(l.counterpart) },
                        )
                      : t(l.direction === 'in' ? 'finance.cashClose.transfersIn' : 'finance.cashClose.transfersOut')
                  }
                  value={`${l.direction === 'in' ? '+' : '−'} ${formatMoney(l.amount)}`}
                  tone={l.direction === 'in' ? 'success' : 'destructive'}
                />
              ))}
              {Number(data?.ownerIn ?? 0) > 0 ? (
                <StatRow
                  label={t('finance.cashClose.ownerIn')}
                  value={`+ ${formatMoney(data?.ownerIn ?? 0)}`}
                  tone="success"
                />
              ) : null}
              {Number(data?.ownerOut ?? 0) > 0 ? (
                <StatRow
                  label={t('finance.cashClose.ownerOut')}
                  value={`− ${formatMoney(data?.ownerOut ?? 0)}`}
                  tone="destructive"
                />
              ) : null}
              {/* Smena topshirishdagi sanoq farqi — kun ichida yozilgan (6-qoida). */}
              {Math.abs(Number(data?.shiftDiff ?? 0)) >= 0.01 ? (
                <StatRow
                  label={t(
                    Number(data?.shiftDiff) > 0
                      ? 'finance.cashClose.shiftSurplus'
                      : 'finance.cashClose.shiftShortage',
                  )}
                  value={`${Number(data?.shiftDiff) > 0 ? '+' : '−'} ${formatMoney(Math.abs(Number(data?.shiftDiff)))}`}
                  tone={Number(data?.shiftDiff) > 0 ? undefined : 'destructive'}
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
              {/* «Kim qancha» — bitta qutida bir nechta odam ishlaganda. */}
              {(data?.byPerson?.length ?? 0) > 1 ? (
                <View className="mt-3 gap-1 border-t border-divider pt-2">
                  <Text variant="bodyStrong">{t('finance.cashClose.byPerson.title')}</Text>
                  {data?.byPerson?.map((p) => (
                    <View key={p.userId ?? 'unknown'} className="gap-0.5 py-1">
                      <Text variant="body">{p.name ?? t('finance.cashClose.byPerson.unknown')}</Text>
                      {/* Sarlavhasiz ikki raqam nima ekani bilinmasdi. */}
                      <Text variant="caption" tone="muted">
                        {`${t('finance.cashClose.byPerson.in')}: ${formatMoney(p.cashIn)} · ${t('finance.cashClose.byPerson.out')}: ${formatMoney(p.cashOut)}`}
                      </Text>
                    </View>
                  ))}
                </View>
              ) : null}
              {Math.abs(afterCloseMoves) >= 0.01 ? (
                <View className="mt-3">
                  <Callout
                    tone="info"
                    title={t('finance.cashClose.afterCloseMoves', {
                      amount: `${afterCloseMoves > 0 ? '+' : '−'}${formatMoney(Math.abs(afterCloseMoves))}`,
                    })}
                  />
                </View>
              ) : null}
              {/* Rahbar yozgan chiqim kassir tasdig'isiz — kun yopilmaydi. */}
              {/* Kassirga sabab yopish kartasi ustidagi blokning o'zida; bu yerda — boshqaga. */}
              {!isClosed && role !== 'cashier' && (data?.cashAckCount ?? 0) > 0 ? (
                <View className="mt-3">
                  <Callout
                    tone="warning"
                    title={t('cashAck.closeBlocked', { count: data?.cashAckCount ?? 0 })}
                  />
                </View>
              ) : null}
              {expected < -0.005 ? (
                <View className="mt-3">
                  <Callout tone="warning" title={t('finance.cashClose.negativeExpected')} />
                </View>
              ) : null}
            </Card>

            {!isClosed ? <CashAckCard enabled={role === 'cashier'} /> : null}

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
                label={t(
                  noteRequired && !isClosed
                    ? 'finance.cashClose.diffReasonLabel'
                    : 'finance.cashClose.noteLabel',
                )}
                placeholder={t(
                  noteRequired && !isClosed
                    ? 'finance.cashClose.diffReasonPlaceholder'
                    : 'finance.cashClose.notePlaceholder',
                )}
                error={
                  noteMissing && !isClosed && canClose
                    ? t('finance.cashClose.diffReasonRequired')
                    : undefined
                }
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

            {/* Keyingi kun yopilgan — bu kunni endi yopib bo'lmaydi (web bilan bir xil). */}
            {!isClosed && data?.laterClosedDate ? (
              <Callout
                tone="info"
                title={t('finance.cashClose.lockedTitle')}
                description={t('finance.cashClose.lockedHint', {
                  date: formatDate(`${data.laterClosedDate}T12:00:00Z`),
                })}
              />
            ) : null}
            {!canClose && !isClosed ? (
              <Callout tone="info" title={t('finance.cashClose.viewOnly')} />
            ) : null}

            {isClosed ? (
              <View className="gap-2">
                {/* Pulni topshirish — yopishdan ALOHIDA amal (web bilan bir xil):
                    kun yopilgach «Kassalar»da topshiriladi. Faqat BUGUNGI kunda:
                    pul kassada hozir bor puldan beriladi. */}
                {canClose && data?.canSendFrom !== false && date === toBusinessDateKey(new Date()) ? (
                  <Button
                    label={t('finance.cashClose.sendAfterClose')}
                    icon={Send}
                    size="lg"
                    fullWidth
                    onPress={() => router.push('/finance/cashboxes')}
                  />
                ) : null}
                {data?.canReopen ? (
                  <Button
                    label={t('finance.cashClose.reopen')}
                    icon={Unlock}
                    variant="outline"
                    size="lg"
                    fullWidth
                    onPress={() => setConfirmReopen(true)}
                  />
                ) : null}
              </View>
            ) : canClose && !data?.laterClosedDate ? (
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
                  disabled={!counted || noteMissing || (data?.cashAckCount ?? 0) > 0}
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
        description={`${t('finance.cashClose.confirmCloseDesc', {
          date: formatDate(`${date}T12:00:00Z`),
          counted: formatMoney(countedValue),
          diff: formatMoney(diff),
        })}`}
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
            {
              onSuccess: () => {
                setConfirmClose(false);
              },
            },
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

      <MoneyGuideSheet visible={guideOpen} onClose={() => setGuideOpen(false)} pathname="/finance/cash-close" />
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
