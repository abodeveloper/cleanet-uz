import { useLocalSearchParams } from 'expo-router';
import {
  Ban,
  CalendarClock,
  CalendarPlus,
  Pause,
  Pencil,
  Play,
  Receipt,
} from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import type {
  RenewSubscriptionFormData,
  SubscriptionInvoice,
  SubscriptionPaymentMethod,
} from '@/modules/subscription';
import {
  RENEW_DAY_PRESETS,
  RENEW_MONTH_PRESETS,
  useCancelInvoice,
  useCompanySubscription,
  useRenewSubscription,
  useUpdateInvoice,
  useResumeSubscription,
  useSuspendSubscription,
  useUpdateSubscription,
} from '@/modules/subscription';
import {
  Badge,
  Button,
  Callout,
  Card,
  CardHeader,
  ConfirmSheet,
  DateField,
  Divider,
  EmptyState,
  NumberField,
  Screen,
  ScreenHeader,
  SegmentedControl,
  Select,
  Sheet,
  SkeletonList,
  StatRow,
  Switch,
  Text,
  TextField,
} from '~/components/ui';
import { useFormatDate, useLabels, useTranslation } from '~/i18n';
import { formatMoney, toNumberValue } from '~/lib/format';
import { fromPickedDate } from '~/lib/format-date';

const METHODS: SubscriptionPaymentMethod[] = [
  'cash',
  'card',
  'bank_transfer',
  'payme',
  'click',
  'other',
];

/**
 * Korxona obunasi (super admin): muddat qo'shish, shartlarni tuzatish,
 * to'xtatish/tiklash va to'lovlar tarixi.
 *
 * Muddat «qo'shiladi» — mavjud tugash sanasi ustiga (backend qoidasi),
 * shuning uchun tugmalar «+1 oy» ko'rinishida.
 */
export default function CompanySubscriptionScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useTranslation();
  const labels = useLabels();
  const { formatDate } = useFormatDate();

  const { data, isLoading, refetch, isRefetching } = useCompanySubscription(id);
  const suspend = useSuspendSubscription(id ?? '');
  const resume = useResumeSubscription(id ?? '');

  const [sheet, setSheet] = useState<null | 'renew' | 'billing'>(null);
  const [confirm, setConfirm] = useState<null | 'suspend' | 'resume'>(null);
  const [editInvoice, setEditInvoice] = useState<SubscriptionInvoice | null>(
    null,
  );
  const [cancelInvoiceTarget, setCancelInvoiceTarget] =
    useState<SubscriptionInvoice | null>(null);
  const cancelInvoice = useCancelInvoice(id ?? '');

  if (isLoading) {
    return (
      <>
        <ScreenHeader title={t('nav.companies')} />
        <Screen>
          <SkeletonList count={3} />
        </Screen>
      </>
    );
  }

  if (!data) {
    return (
      <>
        <ScreenHeader title={t('nav.companies')} />
        <Screen>
          <EmptyState title={t('companies.detail.notFound')} />
        </Screen>
      </>
    );
  }

  const state = data.snapshot?.state ?? data.status;

  return (
    <>
      <ScreenHeader
        title={t('nav.companies')}
        subtitle={data.companyName}
      />

      <Screen
        onRefresh={() => void refetch()}
        refreshing={isRefetching}
        footer={
          <Button
            label={t('subscription.detail.addTime')}
            icon={CalendarPlus}
            size="lg"
            fullWidth
            haptic="medium"
            onPress={() => setSheet('renew')}
          />
        }
      >
        <Card tone={state === 'expired' ? 'destructive' : 'primary'}>
          <View className="flex-row items-center justify-between gap-2">
            <Text variant="label" tone="muted">
              {t('common.fields.subscriptionStatus')}
            </Text>
            <Badge
              label={labels.subscriptionState[state] ?? state}
              tone={
                state === 'active' || state === 'trial'
                  ? 'success'
                  : state === 'expiring_soon' || state === 'grace'
                    ? 'warning'
                    : 'destructive'
              }
            />
          </View>
          <Text variant="title" adjustsFontSizeToFit numberOfLines={2}>
            {data.isUnlimited
              ? t('subscription.detail.noExpiry')
              : data.expiresAt
                ? formatDate(data.expiresAt)
                : t('subscription.detail.setTimeHint')}
          </Text>
        </Card>

        <Card>
          <CardHeader
            title={t('companies.detail.billingTitle')}
            icon={Receipt}
            right={
              <Button
                label={t('common.actions.edit')}
                variant="ghost"
                size="sm"
                onPress={() => setSheet('billing')}
              />
            }
          />
          <StatRow
            label={t('subscription.fields.monthlyFee')}
            value={
              data.monthlyFee ? formatMoney(data.monthlyFee) : t('common.notSet')
            }
          />
          <StatRow
            label={t('subscription.fields.totalPaid')}
            value={formatMoney(data.totalPaid ?? 0)}
          />
          {data.startedAt ? (
            <StatRow
              label={t('subscription.fields.startedAt')}
              value={formatDate(data.startedAt)}
            />
          ) : null}
          {data.billingNote ? (
            <StatRow
              label={t('companies.detail.billingNote')}
              value={data.billingNote}
            />
          ) : null}
        </Card>

        <Card>
          <CardHeader title={t('subscription.detail.actions')} />
          {data.status === 'suspended' ? (
            <Button
              label={t('subscription.actions.resume')}
              icon={Play}
              variant="outline"
              fullWidth
              onPress={() => setConfirm('resume')}
            />
          ) : (
            <Button
              label={t('subscription.actions.suspend')}
              icon={Pause}
              variant="outline"
              fullWidth
              onPress={() => setConfirm('suspend')}
            />
          )}
        </Card>

        <Card padded={false}>
          <View className="p-4 pb-2">
            <CardHeader
              title={t('subscription.detail.invoices')}
              icon={CalendarClock}
            />
          </View>
          {(data.invoices ?? []).length === 0 ? (
            <View className="p-4">
              <Text variant="body" tone="muted">
                {t('subscription.detail.noInvoices')}
              </Text>
            </View>
          ) : (
            (data.invoices ?? []).map((invoice, index) => (
              <View key={invoice.id}>
                {index > 0 ? <Divider /> : null}
                <View className="flex-row items-start justify-between gap-3 px-4 py-3">
                  <View className="flex-1 gap-1">
                    <Text variant="bodyStrong">
                      {formatMoney(invoice.amount)}
                    </Text>
                    <Text variant="caption" tone="muted">
                      {invoice.paidAt ? formatDate(invoice.paidAt) : '—'} ·{' '}
                      {t(`subscription.methods.${invoice.method}`)}
                    </Text>
                    {invoice.note ? (
                      <Text variant="caption" tone="muted">
                        {invoice.note}
                      </Text>
                    ) : null}
                  </View>
                  <Badge
                    label={
                      invoice.status === 'cancelled'
                        ? t('subscription.invoice.cancelled')
                        : invoice.status === 'pending'
                          ? t('finance.income.status.pending')
                          : t('finance.income.status.completed')
                    }
                    tone={
                      invoice.status === 'paid'
                        ? 'success'
                        : invoice.status === 'cancelled'
                          ? 'destructive'
                          : 'warning'
                    }
                  />
                </View>

                {/* Xato kiritilgan to'lovni tuzatish yoki bekor qilish —
                    obuna muddati shu yozuvdan hisoblanadi, shuning uchun
                    tuzatish imkoni platformada bo'lishi shart. */}
                {invoice.status !== 'cancelled' ? (
                  <View className="flex-row gap-2 px-4 pb-3">
                    <Button
                      label={t('subscription.invoice.edit')}
                      icon={Pencil}
                      variant="outline"
                      size="sm"
                      onPress={() => setEditInvoice(invoice)}
                    />
                    <Button
                      label={t('subscription.invoice.cancel')}
                      icon={Ban}
                      variant="ghost"
                      size="sm"
                      onPress={() => setCancelInvoiceTarget(invoice)}
                    />
                  </View>
                ) : null}
              </View>
            ))
          )}
        </Card>
      </Screen>

      <RenewSheet
        companyId={id ?? ''}
        visible={sheet === 'renew'}
        onClose={() => setSheet(null)}
      />
      <BillingSheet
        companyId={id ?? ''}
        monthlyFee={data.monthlyFee}
        graceDays={data.graceDays}
        billingNote={data.billingNote}
        isUnlimited={data.isUnlimited}
        visible={sheet === 'billing'}
        onClose={() => setSheet(null)}
      />

      <ConfirmSheet
        visible={confirm !== null}
        onClose={() => setConfirm(null)}
        loading={suspend.isPending || resume.isPending}
        destructive={confirm === 'suspend'}
        title={t(
          confirm === 'suspend'
            ? 'subscription.confirm.suspend.title'
            : 'subscription.confirm.resume.title',
        )}
        description={t(
          confirm === 'suspend'
            ? 'subscription.confirm.suspend.description'
            : 'subscription.confirm.resume.description',
        )}
        confirmLabel={t(
          confirm === 'suspend'
            ? 'subscription.confirm.suspend.confirm'
            : 'subscription.confirm.resume.confirm',
        )}
        onConfirm={() => {
          const done = { onSuccess: () => setConfirm(null) };
          if (confirm === 'suspend') suspend.mutate(undefined, done);
          else resume.mutate(undefined, done);
        }}
      />

      <EditInvoiceSheet
        companyId={id ?? ''}
        invoice={editInvoice}
        onClose={() => setEditInvoice(null)}
      />

      <ConfirmSheet
        visible={cancelInvoiceTarget !== null}
        onClose={() => setCancelInvoiceTarget(null)}
        title={t('subscription.invoice.cancelTitle')}
        description={
          cancelInvoiceTarget
            ? t('subscription.invoice.cancelDescription', {
                amount: formatMoney(cancelInvoiceTarget.amount),
                date: formatDate(cancelInvoiceTarget.periodStart),
              })
            : undefined
        }
        confirmLabel={t('subscription.invoice.cancelConfirm')}
        destructive
        loading={cancelInvoice.isPending}
        onConfirm={() =>
          cancelInvoiceTarget &&
          cancelInvoice.mutate(cancelInvoiceTarget.id, {
            onSuccess: () => setCancelInvoiceTarget(null),
          })
        }
      />
    </>
  );
}

/**
 * To'lov yozuvini tuzatish. Davr o'zgartirilmaydi — u obuna muddatiga
 * bog'langan; davr xato bo'lsa yozuvni bekor qilib qaytadan kiritiladi.
 */
function EditInvoiceSheet({
  companyId,
  invoice,
  onClose,
}: {
  companyId: string;
  invoice: SubscriptionInvoice | null;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const { formatDate } = useFormatDate();
  const update = useUpdateInvoice(companyId);

  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState<SubscriptionPaymentMethod>('cash');
  const [paidAt, setPaidAt] = useState('');
  const [note, setNote] = useState('');

  useEffect(() => {
    if (!invoice) return;
    setAmount(String(Number(invoice.amount)));
    setMethod(invoice.method);
    setPaidAt(invoice.paidAt ? String(invoice.paidAt).slice(0, 10) : '');
    setNote(invoice.note ?? '');
  }, [invoice]);

  return (
    <Sheet
      visible={invoice !== null}
      onClose={onClose}
      title={t('subscription.invoice.editTitle')}
      subtitle={
        invoice
          ? `${formatDate(invoice.periodStart)} — ${formatDate(invoice.periodEnd)}`
          : undefined
      }
      scrollable
    >
      <Callout tone="info" title={t('subscription.invoice.periodLocked')} />

      <NumberField
        label={t('subscription.fields.amount')}
        value={amount}
        onChangeValue={setAmount}
      />
      <Select
        label={t('common.fields.paymentMethod')}
        value={method}
        onChange={(value) => setMethod(value as SubscriptionPaymentMethod)}
        options={METHODS.map((value) => ({
          value,
          label: t(`subscription.methods.${value}`),
        }))}
      />
      <TextField
        label={t('subscription.fields.paidAt')}
        placeholder="YYYY-MM-DD"
        value={paidAt}
        onChangeText={setPaidAt}
        keyboardType="numbers-and-punctuation"
      />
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
        loading={update.isPending}
        disabled={!invoice || (toNumberValue(amount) ?? -1) < 0}
        onPress={() =>
          invoice &&
          update.mutate(
            {
              invoiceId: invoice.id,
              data: { amount, method, paidAt, note },
            },
            { onSuccess: onClose },
          )
        }
      />
    </Sheet>
  );
}

function RenewSheet({
  companyId,
  visible,
  onClose,
}: {
  companyId: string;
  visible: boolean;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const { formatDate } = useFormatDate();
  const renew = useRenewSubscription(companyId);

  const [mode, setMode] = useState<'period' | 'date'>('period');
  const [unit, setUnit] = useState<'day' | 'month'>('month');
  const [count, setCount] = useState('1');
  const [expiresAt, setExpiresAt] = useState(new Date());
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState<SubscriptionPaymentMethod>('cash');
  const [note, setNote] = useState('');

  const presets = unit === 'month' ? RENEW_MONTH_PRESETS : RENEW_DAY_PRESETS;

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title={t('subscription.detail.addTime')}
      subtitle={t('subscription.detail.addTimeHint')}
      scrollable
    >
      <SegmentedControl<'period' | 'date'>
        value={mode}
        onChange={setMode}
        options={[
          { value: 'period', label: t('subscription.renew.period') },
          { value: 'date', label: t('subscription.renew.customDate') },
        ]}
      />

      {mode === 'period' ? (
        <>
          <SegmentedControl<'day' | 'month'>
            value={unit}
            onChange={setUnit}
            options={[
              { value: 'month', label: t('subscription.renew.monthsRow') },
              { value: 'day', label: t('subscription.renew.daysRow') },
            ]}
          />
          <View className="flex-row flex-wrap gap-2">
            {presets.map((preset) => (
              <Button
                key={`${preset.unit}-${preset.count}`}
                label={t(`subscription.renew.plus_${preset.unit}`, {
                  count: preset.count,
                })}
                variant={
                  String(preset.count) === count ? 'primary' : 'outline'
                }
                size="sm"
                onPress={() => setCount(String(preset.count))}
              />
            ))}
          </View>
          <NumberField
            label={t('subscription.renew.period')}
            value={count}
            onChangeValue={setCount}
          />
        </>
      ) : (
        <>
          <DateField value={expiresAt} onChange={setExpiresAt} />
        </>
      )}

      <NumberField
        label={t('subscription.fields.amount')}
        value={amount}
        onChangeValue={setAmount}
      />
      <Select<SubscriptionPaymentMethod>
        label={t('common.fields.paymentMethod')}
        value={method}
        onChange={setMethod}
        options={METHODS.map((value) => ({
          value,
          label: t(`subscription.methods.${value}`),
        }))}
      />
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
        loading={renew.isPending}
        disabled={(toNumberValue(amount) ?? -1) < 0}
        onPress={() => {
          const payload: RenewSubscriptionFormData = {
            mode,
            unit,
            count,
            expiresAt:
              mode === 'date' ? (fromPickedDate(expiresAt) ?? '') : '',
            amount,
            method,
            note,
          };
          renew.mutate(payload, { onSuccess: onClose });
        }}
      />
    </Sheet>
  );
}

function BillingSheet({
  companyId,
  monthlyFee,
  graceDays,
  billingNote,
  isUnlimited,
  visible,
  onClose,
}: {
  companyId: string;
  monthlyFee: string | null;
  graceDays: number | null;
  billingNote: string | null;
  isUnlimited: boolean;
  visible: boolean;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const update = useUpdateSubscription(companyId);

  const [fee, setFee] = useState('');
  const [grace, setGrace] = useState('');
  const [note, setNote] = useState('');
  const [unlimited, setUnlimited] = useState(false);

  useEffect(() => {
    if (!visible) return;
    setFee(monthlyFee ?? '');
    setGrace(graceDays != null ? String(graceDays) : '');
    setNote(billingNote ?? '');
    setUnlimited(isUnlimited);
  }, [visible, monthlyFee, graceDays, billingNote, isUnlimited]);

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title={t('companies.detail.billingEditTitle')}
      subtitle={t('companies.detail.billingEditHint')}
      scrollable
    >
      <NumberField
        label={t('subscription.fields.monthlyFee')}
        value={fee}
        onChangeValue={setFee}
      />
      <NumberField
        label={t('companies.overview.graceDays')}
        value={grace}
        onChangeValue={setGrace}
      />
      <TextField
        label={t('companies.detail.billingNote')}
        value={note}
        onChangeText={setNote}
        multiline
      />

      <View className="flex-row items-center justify-between py-1">
        <View className="flex-1 pr-3">
          <Text variant="body">{t('subscription.states.active')}</Text>
          <Text variant="caption" tone="muted">
            {t('subscription.detail.noExpiry')}
          </Text>
        </View>
        <Switch value={unlimited} onValueChange={setUnlimited} />
      </View>

      <Button
        label={t('common.actions.save')}
        size="lg"
        fullWidth
        haptic="success"
        loading={update.isPending}
        onPress={() =>
          update.mutate(
            {
              unlimited,
              monthlyFee: fee ? (toNumberValue(fee) ?? null) : null,
              graceDays: grace ? Number(grace) : null,
              billingNote: note.trim(),
            },
            { onSuccess: onClose },
          )
        }
      />
    </Sheet>
  );
}
