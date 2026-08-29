import { useLocalSearchParams, useRouter } from 'expo-router';
import {
  Coins,
  CreditCard,
  MapPin,
  Pencil,
  Phone,
  ShoppingBag,
} from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Linking, View } from 'react-native';
import { useWaiverSettings } from '@/modules/companies/hooks/useCompanyBranding';
import {
  CUSTOMER_SEGMENTS,
  useCustomer,
  useUpdateCustomer,
  useUpdateDebtDue,
} from '@/modules/customers';
import type { Customer } from '@/modules/customers';
import type { CustomerCallLog } from '@/modules/follow-ups';
import type { Order } from '@/modules/orders';
import { useCustomerPayments, useRepayDebt } from '@/modules/payments';
import { useSubscriptionWriteBlocked } from '@/modules/subscription';
import { queryKeys } from '~/api';
import {
  Avatar,
  Badge,
  Button,
  Card,
  CardHeader,
  DatetimeField,
  Divider,
  EmptyState,
  ListRow,
  NumberField,
  PhoneField,
  Screen,
  ScreenHeader,
  SegmentedControl,
  Select,
  Sheet,
  SkeletonList,
  StatRow,
  statusTone,
  Text,
  TextField,
} from '~/components/ui';
import {
  useFormatDate,
  useLabels,
  useOrderStatusLabel,
  useTranslation,
} from '~/i18n';
import { formatMoney, toNumberValue } from '~/lib/format';
import {
  fromDatetimeLocalValue,
  toDatetimeLocalValue,
} from '~/lib/format-date';
import { WAIVER_TYPE_MANUAL_IDS } from '~/lib/waiver-types';
import { canCreateOrder, canManageCustomers, canRepayDebt } from '~/lib/role-access';
import { useInfiniteList } from '~/lib/use-infinite-list';
import { useCurrentRole } from '~/stores/auth-store';

type Tab = 'profile' | 'orders' | 'payments' | 'calls';

/** Mijoz profili — ma'lumot, qarz va buyurtmalar tarixi. */
export default function CustomerDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useTranslation();
  const labels = useLabels();
  const role = useCurrentRole();
  const router = useRouter();
  const writeBlocked = useSubscriptionWriteBlocked();
  const showCreateOrder = canCreateOrder(role) && !writeBlocked;
  const { formatDate, formatDateTime } = useFormatDate();
  const [tab, setTab] = useState<Tab>('profile');
  const [repayOpen, setRepayOpen] = useState(false);
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState<'cash' | 'click' | 'terminal'>('cash');
  const [leftoverMode, setLeftoverMode] = useState<'debt' | 'waive'>('debt');
  const [waiveType, setWaiveType] = useState('');
  const [waiveReason, setWaiveReason] = useState('');
  const [due, setDue] = useState('');

  const { data: customer, isLoading } = useCustomer(id);
  const repay = useRepayDebt(id ?? '');
  const updateDue = useUpdateDebtDue(id ?? '');
  const waiverSettings = useWaiverSettings();

  // Qarz to'lash / va'da sanasi — rahbar va kassir (moliya), web bilan bir xil.
  const canManageDebt = role === 'company_admin' || role === 'cashier';
  const initialDue = toDatetimeLocalValue(customer?.debtDueAt ?? null);

  useEffect(() => {
    if (!repayOpen) return;
    setAmount('');
    setMethod('cash');
    setLeftoverMode('debt');
    setWaiveType('');
    setWaiveReason('');
    setDue(toDatetimeLocalValue(customer?.debtDueAt ?? null));
  }, [repayOpen, customer?.debtDueAt]);

  const [editOpen, setEditOpen] = useState(false);

  const orders = useInfiniteList<Order>(
    queryKeys.orders.byCustomer(id ?? ''),
    '/orders',
    { params: { customerId: id }, enabled: Boolean(id) && tab === 'orders' },
  );

  const payments = useCustomerPayments(
    id ?? '',
    Boolean(id) && tab === 'payments',
  );

  const calls = useInfiniteList<CustomerCallLog>(
    ['follow-ups', 'customer-logs', id ?? ''],
    `/follow-ups/customer/${id}/logs`,
    { enabled: Boolean(id) && tab === 'calls' },
  );

  if (isLoading) {
    return (
      <>
        <ScreenHeader title={t('customers.detail.title')} />
        <Screen>
          <SkeletonList count={3} />
        </Screen>
      </>
    );
  }

  if (!customer) {
    return (
      <>
        <ScreenHeader title={t('customers.detail.title')} />
        <Screen>
          <EmptyState title={t('common.error.generic')} />
        </Screen>
      </>
    );
  }

  const debt = Number(customer.debtBalance || 0);

  // Qoldiqni kechish: rahbar istalgan summani, kassir korxona limiti ichida.
  const payAmount = toNumberValue(amount) ?? 0;
  const leftover = Math.max(0, debt - payAmount);
  const canWaiveLeftover =
    leftover > 0.01 &&
    (role === 'company_admin' ||
      (waiverSettings.enabled &&
        leftover <= waiverSettings.maxAmount + 0.01));
  const effectiveMode =
    leftover > 0.01 && leftoverMode === 'waive' && canWaiveLeftover
      ? 'waive'
      : 'debt';
  const waiveAmount = effectiveMode === 'waive' ? leftover : 0;
  const waiveNeedsType = waiveAmount > 0.01 && !waiveType;
  const waiveNeedsReason =
    waiveAmount > 0.01 && waiveType === 'other' && !waiveReason.trim();
  const canSubmitRepay =
    !waiveNeedsType &&
    !waiveNeedsReason &&
    payAmount + waiveAmount <= debt + 0.01 &&
    (payAmount > 0.01 || waiveAmount > 0.01 || due !== initialDue);
  const newOrderHref = {
    pathname: '/orders/new' as const,
    params: {
      customerId: customer.id,
      phone: customer.phoneNumber,
    },
  };

  return (
    <>
      <ScreenHeader
        title={customer.fullName}
        subtitle={customer.phoneNumber}
        right={
          <View className="flex-row items-center gap-1">
            {showCreateOrder ? (
              <Button
                label={t('nav.newOrder')}
                icon={ShoppingBag}
                variant="ghost"
                size="sm"
                onPress={() => router.push(newOrderHref)}
              />
            ) : null}
            <Button
              label={t('common.actions.call')}
              icon={Phone}
              variant="ghost"
              size="sm"
              onPress={() => void Linking.openURL(`tel:${customer.phoneNumber}`)}
            />
          </View>
        }
      />

      <Screen>
        <Card>
          <View className="flex-row items-center gap-3">
            <Avatar name={customer.fullName} size={56} />
            <View className="flex-1 gap-1">
              <Text variant="heading" numberOfLines={1}>
                {customer.fullName}
              </Text>
              <View className="flex-row flex-wrap gap-2">
                <Badge label={t(`customerSegment.${customer.segment}`)} />
                <Badge label={t(`customerSource.${customer.source}`)} />
              </View>
            </View>
          </View>
        </Card>

        {showCreateOrder ? (
          <Button
            label={t('nav.newOrder')}
            icon={ShoppingBag}
            size="lg"
            fullWidth
            haptic="medium"
            onPress={() => router.push(newOrderHref)}
          />
        ) : null}

        {debt > 0 ? (
          <Card tone="destructive">
            <CardHeader
              title={t('customers.detail.debt')}
              icon={Coins}
              iconTone="destructive"
            />
            <Text variant="title" tone="destructive">
              {formatMoney(debt)}
            </Text>
            {customer.debtDueAt ? (
              <StatRow
                label={t('debtors.fields.dueDate')}
                value={formatDate(customer.debtDueAt)}
              />
            ) : null}
            {canRepayDebt(role) ? (
              <Button
                label={t('customers.debt.repay')}
                size="lg"
                fullWidth
                haptic="medium"
                className="mt-2"
                onPress={() => {
                  setAmount(String(debt));
                  setRepayOpen(true);
                }}
              />
            ) : null}
          </Card>
        ) : null}

        <SegmentedControl<Tab>
          value={tab}
          onChange={setTab}
          options={[
            { value: 'profile', label: t('customers.tabs.profile') },
            { value: 'orders', label: t('customers.tabs.orders') },
            { value: 'payments', label: t('customers.tabs.payments') },
            { value: 'calls', label: t('customers.tabs.calls') },
          ]}
        />

        {tab === 'profile' ? (
          <Card>
            <CardHeader
              title={t('customers.detail.description')}
              right={
                canManageCustomers(role) ? (
                  <Button
                    label={t('common.actions.edit')}
                    icon={Pencil}
                    variant="ghost"
                    size="sm"
                    onPress={() => setEditOpen(true)}
                  />
                ) : undefined
              }
            />
            <StatRow
              label={t('common.fields.phone')}
              value={customer.phoneNumber}
            />
            {customer.phoneNumber2 ? (
              <StatRow
                label={t('customers.fields.phone2')}
                value={customer.phoneNumber2}
              />
            ) : null}
            {customer.address ? (
              <StatRow
                label={t('common.fields.address')}
                value={customer.address}
                icon={MapPin}
              />
            ) : null}
            <StatRow
              label={t('customers.detail.registeredAt')}
              value={formatDate(customer.createdAt)}
            />
            <StatRow
              label={t('customers.fields.segment')}
              value={t(`customerSegment.${customer.segment}`)}
            />
            <StatRow
              label={t('customers.fields.source')}
              value={t(`customerSource.${customer.source}`)}
            />
            {customer.sourceNote ? (
              <StatRow
                label={t('customers.fields.sourceNote')}
                value={customer.sourceNote}
              />
            ) : null}
            {customer.telegramUsername ? (
              <StatRow
                label={t('common.fields.telegram')}
                value={customer.telegramUsername}
              />
            ) : null}
          </Card>
        ) : null}

        {tab === 'payments' ? (
          <Card padded={false}>
            <View className="p-4 pb-2">
              <CardHeader
                title={t('customers.payments.title')}
                subtitle={t('customers.payments.description')}
                icon={CreditCard}
              />
            </View>
            {(payments.data ?? []).length === 0 ? (
              <View className="p-4">
                <Text variant="body" tone="muted">
                  {t('customers.payments.empty')}
                </Text>
              </View>
            ) : (
              (payments.data ?? []).map((payment, index) => (
                <View key={payment.id}>
                  {index > 0 ? <Divider /> : null}
                  <ListRow
                    title={formatMoney(payment.amount)}
                    subtitle={`${labels.payment[payment.paymentMethod] ?? payment.paymentMethod} \u00b7 ${formatDate(payment.createdAt)}${
                      payment.orderNumber ? ` \u00b7 #${payment.orderNumber}` : ''
                    }`}
                    onPress={
                      payment.orderId
                        ? () => router.push(`/orders/${payment.orderId}`)
                        : undefined
                    }
                    right={
                      <Badge
                        label={t(`finance.income.status.${payment.status}`)}
                        tone={
                          payment.status === 'completed'
                            ? 'success'
                            : payment.status === 'refunded'
                              ? 'destructive'
                              : 'warning'
                        }
                      />
                    }
                  />
                </View>
              ))
            )}
          </Card>
        ) : null}

        {tab === 'calls' ? (
          <Card padded={false}>
            <View className="p-4 pb-2">
              <CardHeader
                title={t('customers.calls.title')}
                icon={Phone}
                iconTone="info"
              />
            </View>
            {calls.items.length === 0 ? (
              <View className="p-4">
                <Text variant="body" tone="muted">
                  {t('customers.calls.empty')}
                </Text>
              </View>
            ) : (
              calls.items.map((log, index) => (
                <View key={log.id}>
                  {index > 0 ? <Divider /> : null}
                  <View className="gap-1 px-4 py-3">
                    <View className="flex-row items-center gap-2">
                      <Badge
                        label={
                          labels.customerCallLogTypes.find(
                            (option) => option.value === log.type,
                          )?.label ?? log.type
                        }
                        tone="info"
                      />
                      {log.order ? (
                        <Text variant="caption" tone="muted">
                          #{log.order.orderNumber}
                        </Text>
                      ) : null}
                    </View>
                    <Text variant="caption" tone="muted">
                      {formatDateTime(log.createdAt)}
                      {log.operator ? ` \u00b7 ${log.operator.fullName}` : ''}
                    </Text>
                    {log.notes ? (
                      <Text variant="body">{log.notes}</Text>
                    ) : null}
                  </View>
                </View>
              ))
            )}
            {calls.hasNextPage ? (
              <View className="p-3">
                <Button
                  label={t('notifications.loadMore')}
                  variant="outline"
                  fullWidth
                  loading={calls.isFetchingNextPage}
                  onPress={calls.loadMore}
                />
              </View>
            ) : null}
          </Card>
        ) : null}

        {tab === 'orders' ? (
          <Card padded={false}>
            <View className="p-4 pb-2">
              <CardHeader
                title={t('nav.orders')}
                icon={ShoppingBag}
                right={
                  showCreateOrder ? (
                    <Button
                      label={t('nav.newOrder')}
                      icon={ShoppingBag}
                      variant="ghost"
                      size="sm"
                      onPress={() => router.push(newOrderHref)}
                    />
                  ) : undefined
                }
              />
            </View>
            {orders.items.length === 0 ? (
              <View className="p-4">
                <EmptyState
                  title={t('orders.empty.title')}
                  action={
                    showCreateOrder ? (
                      <Button
                        label={t('nav.newOrder')}
                        icon={ShoppingBag}
                        onPress={() => router.push(newOrderHref)}
                      />
                    ) : undefined
                  }
                />
              </View>
            ) : (
              orders.items.map((order, index) => (
                <OrderRow key={order.id} order={order} showDivider={index > 0} />
              ))
            )}
            {orders.hasNextPage ? (
              <View className="p-3">
                <Button
                  label={t('notifications.loadMore')}
                  variant="outline"
                  fullWidth
                  loading={orders.isFetchingNextPage}
                  onPress={orders.loadMore}
                />
              </View>
            ) : null}
          </Card>
        ) : null}
      </Screen>

      <EditCustomerSheet
        customer={customer}
        visible={editOpen}
        onClose={() => setEditOpen(false)}
      />

      <Sheet
        visible={repayOpen}
        onClose={() => setRepayOpen(false)}
        title={t('customers.debt.repay')}
        subtitle={formatMoney(debt)}
        scrollable
      >
        <SegmentedControl<'cash' | 'click' | 'terminal'>
          value={method}
          onChange={setMethod}
          options={labels.paymentMethods.map((option) => ({
            value: option.value as 'cash',
            label: option.label,
          }))}
        />
        <NumberField
          label={t('common.fields.paymentAmount')}
          value={amount}
          onChangeValue={setAmount}
        />

        {/* Qoldiqni nima qilish: qarzda qoldirish yoki kechish.
            Kechish limiti kassirga korxona sozlamasidan keladi. */}
        {leftover > 0.01 ? (
          <>
            <SegmentedControl<'debt' | 'waive'>
              value={leftoverMode}
              onChange={(value) => {
                if (value === 'waive' && !canWaiveLeftover) return;
                setLeftoverMode(value);
                if (value === 'debt') {
                  setWaiveType('');
                  setWaiveReason('');
                }
              }}
              options={[
                { value: 'debt', label: t('payment.leftover.asDebt') },
                { value: 'waive', label: t('payment.leftover.asWaiver') },
              ]}
            />
            <Text variant="caption" tone="muted">
              {t('common.fields.remaining')}: {formatMoney(leftover)}
            </Text>
            {!canWaiveLeftover ? (
              <Text variant="caption" tone="muted">
                {t('waiver.exceeds', {
                  max: formatMoney(waiverSettings.maxAmount),
                })}
              </Text>
            ) : null}
          </>
        ) : null}

        {effectiveMode === 'waive' ? (
          <>
            <Select
              label={t('customers.debt.waiveType')}
              value={waiveType}
              onChange={setWaiveType}
              options={WAIVER_TYPE_MANUAL_IDS.map((value) => ({
                value,
                label: t(`waiver.types.${value}`),
              }))}
              required={waiveNeedsType}
            />
            <TextField
              label={t('waiver.reasonLabel')}
              placeholder={t('waiver.reasonPlaceholder')}
              value={waiveReason}
              onChangeText={setWaiveReason}
              multiline
              required={waiveNeedsReason}
            />
          </>
        ) : null}

        {/* Va'da sanasi — «Qarzdorlar» ro'yxati aynan shu bo'yicha
            saralanadi; mobilda uni belgilash imkoni yo'q edi. */}
        {canManageDebt ? (
          <DatetimeField
            label={t('customers.debt.dueDate')}
            hint={t('customers.debt.dueDateHint')}
            value={due}
            onChange={setDue}
          />
        ) : null}

        <Button
          label={t('common.actions.confirm')}
          size="lg"
          fullWidth
          haptic="success"
          loading={repay.isPending || updateDue.isPending}
          disabled={!canSubmitRepay}
          onPress={() => {
            const done = () => {
              setRepayOpen(false);
              setAmount('');
              setWaiveType('');
              setWaiveReason('');
              setLeftoverMode('debt');
            };
            const dueChanged = due !== initialDue;
            const payAmount = toNumberValue(amount) ?? 0;
            if (payAmount > 0.01 || waiveAmount > 0.01) {
              repay.mutate(
                {
                  amount: payAmount,
                  paymentMethod: payAmount > 0.01 ? method : undefined,
                  waiveAmount: waiveAmount > 0.01 ? waiveAmount : undefined,
                  waiveType: waiveAmount > 0.01 ? waiveType : undefined,
                  waiveReason:
                    waiveAmount > 0.01
                      ? waiveReason.trim() || undefined
                      : undefined,
                },
                {
                  onSuccess: () => {
                    if (dueChanged) {
                      updateDue.mutate(
                        fromDatetimeLocalValue(due) ?? null,
                        { onSuccess: done },
                      );
                    } else {
                      done();
                    }
                  },
                },
              );
              return;
            }
            if (dueChanged) {
              updateDue.mutate(fromDatetimeLocalValue(due) ?? null, {
                onSuccess: done,
              });
            }
          }}
        />
      </Sheet>
    </>
  );
}

function OrderRow({
  order,
  showDivider,
}: {
  order: Order;
  showDivider: boolean;
}) {
  const router = useRouter();
  const statusLabel = useOrderStatusLabel();
  const { formatDate, formatDateTime } = useFormatDate();

  return (
    <View>
      {showDivider ? <Divider /> : null}
      <ListRow
        title={`#${order.orderNumber} · ${formatMoney(order.totalAmount)}`}
        subtitle={formatDate(order.createdAt)}
        onPress={() => router.push(`/orders/${order.id}`)}
        right={
          <Badge
            label={statusLabel(order.status, order.fulfillmentMode)}
            tone={statusTone(order.status)}
          />
        }
      />
    </View>
  );
}


/**
 * Mijozni tahrirlash. Web'da bu inline forma, mobilda esa varaq:
 * ekran kichik, forma ro'yxatning ustiga chiqib turgani ma'qul.
 */
function EditCustomerSheet({
  customer,
  visible,
  onClose,
}: {
  customer: Customer;
  visible: boolean;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const update = useUpdateCustomer(customer.id);

  const [fullName, setFullName] = useState(customer.fullName);
  const [phoneNumber, setPhoneNumber] = useState(customer.phoneNumber);
  const [phoneNumber2, setPhoneNumber2] = useState(customer.phoneNumber2 ?? '');
  const [address, setAddress] = useState(customer.address ?? '');
  const [segment, setSegment] = useState<string>(customer.segment);
  const [source, setSource] = useState<string>(customer.source);
  const [sourceNote, setSourceNote] = useState(customer.sourceNote ?? '');

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title={t('customers.edit.title')}
      subtitle={t('customers.edit.description')}
      scrollable
    >
      <TextField
        label={t('common.fields.fullNameLong')}
        value={fullName}
        onChangeText={setFullName}
        required
      />
      <PhoneField
        label={t('common.fields.phone')}
        value={phoneNumber}
        onChangeValue={setPhoneNumber}
        required
      />
      <PhoneField
        label={t('customers.fields.phone2')}
        value={phoneNumber2}
        onChangeValue={setPhoneNumber2}
      />
      <TextField
        label={t('common.fields.address')}
        value={address}
        onChangeText={setAddress}
        multiline
      />
      <Select
        label={t('customers.fields.segment')}
        value={segment}
        onChange={setSegment}
        options={CUSTOMER_SEGMENTS.map((value) => ({
          value,
          label: t(`customerSegment.${value}`),
        }))}
      />
      <Select
        label={t('customers.fields.source')}
        value={source}
        onChange={setSource}
        options={['instagram', 'telegram', 'referral', 'manual'].map(
          (value) => ({ value, label: t(`customerSource.${value}`) }),
        )}
      />
      <TextField
        label={t('customers.fields.sourceNote')}
        value={sourceNote}
        onChangeText={setSourceNote}
      />

      <Button
        label={t('common.actions.save')}
        size="lg"
        fullWidth
        haptic="success"
        loading={update.isPending}
        disabled={!fullName.trim() || phoneNumber.length !== 13}
        onPress={() =>
          update.mutate(
            {
              fullName: fullName.trim(),
              phoneNumber,
              phoneNumber2: phoneNumber2 || '',
              address: address.trim(),
              segment: segment as 'narx',
              source: source as 'instagram',
              sourceNote: sourceNote.trim(),
            },
            { onSuccess: onClose },
          )
        }
      />
    </Sheet>
  );
}
