import { ruleRowsFromOrder } from '@/modules/orders/lib/discount-form';
import { useRouter } from 'expo-router';
import {
  Archive,
  Calendar,
  MessageSquare,
  User,
  Package,
  Percent,
  RefreshCw,
  Split,
  Trash2,
  TriangleAlert,
  Truck,
  UserCog,
  XCircle,
} from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import type { OrderDetail } from '@/modules/orders';
import {
  setOrderUrgentSchema,
  useAssignDeliveryDriver,
  useAssignOnSiteWasher,
  useAssignPickupDriver,
  useCancelOrder,
  useConfirmCustomerDropOff,
  useDeleteOrder,
  useOrderFormData,
  useRequestStorage,
  useSetOrderUrgent,
  useSplitOrder,
  useUpdateLogisticsMode,
  useUpdateOrderAdmin,
} from '@/modules/orders';
import { useCompanyAllowedActions } from '@/modules/companies/hooks/useCompanyBranding';
import {
  Button,
  CheckboxRow,
  ConfirmSheet,
  Divider,
  ListRow,
  NumberField,
  SegmentedControl,
  Select,
  Sheet,
  Switch,
  Text,
  TextField,
  DatetimeField,
} from '~/components/ui';
import { OnSiteRewashSheet } from '~/features/orders/OnSiteRewashSheet';
import { PickupLinesSheet } from '~/features/tasks/PickupLinesSheet';
import { useLabels, useTranslation } from '~/i18n';
import { toDatetimeLocalValue } from '~/lib/format-date';
import {
  canDeleteOrder,
  canDoAction,
  canEditOrderDetails,
  canAccessOperationsBoards,
  canCloseOrder,
} from '~/lib/role-access';
import { resolveOrderActions } from '~/lib/order-actions';
import { useCurrentRole } from '~/stores/auth-store';

type AdminEditSection = 'schedule' | 'notes' | 'discount';

type Action =
  | null
  | 'onSiteRewash'
  | 'pickupDriver'
  | 'deliveryDriver'
  | 'onSiteWasher'
  | 'pickupMode'
  | 'deliveryMode'
  | 'dropOff'
  | 'cancel'
  | 'urgent'
  | 'split'
  | 'delete'
  | 'editSchedule'
  | 'editNotes'
  | 'editDiscount'
  | 'storage'
;

/**
 * Buyurtma ustidagi barcha amallar bitta varaqda.
 *
 * Mobil ekranda ular kartaning ichiga sig'maydi va tasodifiy bosilib
 * ketishi mumkin, shuning uchun «Amallar» tugmasi ortida — har biri esa
 * o'z tasdig'i bilan.
 */
export function OrderActionsSheet({
  order,
  visible,
  onClose,
}: {
  order: OrderDetail;
  visible: boolean;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const labels = useLabels();
  const router = useRouter();
  const role = useCurrentRole();
  const allowedActions = useCompanyAllowedActions();

  const [action, setAction] = useState<Action>(null);

  /*
   * Qaysi amal mumkinligini ulashilgan modul hal qiladi — web sahifasi ham
   * AYNAN shu funksiyani chaqiradi. Ilgari bu yerda «yopilmagan bo'lsa
   * ko'rsat» deb hisoblanardi va server rad etadigan tugmalar chiqardi.
   */
  const actions = resolveOrderActions(order, {
    canEditDetails: canEditOrderDetails(role),
    canManageFlow: canAccessOperationsBoards(role),
    canClose: canCloseOrder(role),
    canDelete: canDeleteOrder(role),
    // Sozlanadigan amal (haydovchiga ham berilishi mumkin) — web bilan bir
    // manba, server ham shu huquqni tekshiradi.
    canMarkUrgent: canDoAction(
      role,
      'order_mark_urgent',
      undefined,
      allowedActions,
    ),
  });

  const close = () => {
    setAction(null);
    onClose();
  };

  return (
    <>
      <Sheet
        visible={visible && action === null}
        onClose={onClose}
        title={t('subscription.detail.otherActions')}
        subtitle={`#${order.orderNumber}`}
        scrollable
      >
        <View className="overflow-hidden rounded-xl border border-border">
          {actions.markUrgent ? (
            <>
              <ListRow
                icon={TriangleAlert}
                iconTone={order.isUrgent ? 'muted' : 'warning'}
                title={t(
                  order.isUrgent
                    ? 'orderDetail.urgent.clearAction'
                    : 'orderDetail.urgent.markAction',
                )}
                subtitle={order.isUrgent ? order.urgentReason ?? undefined : undefined}
                onPress={() => setAction('urgent')}
              />
              <Divider inset />
            </>
          ) : null}

          {actions.editOrder ? (
            <>
              <ListRow
                icon={Calendar}
                title={t('orderDetail.correction.scheduleTitle')}
                subtitle={t('orderDetail.correction.scheduleDescription')}
                onPress={() => setAction('editSchedule')}
              />
              <Divider inset />
              <ListRow
                icon={MessageSquare}
                title={t('orderDetail.correction.notesTitle')}
                subtitle={t('orderDetail.correction.notesDescription')}
                onPress={() => setAction('editNotes')}
              />
              <Divider inset />
              <ListRow
                icon={Percent}
                title={t('orderDetail.correction.discountTitle')}
                subtitle={t('orderDetail.correction.discountDescription')}
                onPress={() => setAction('editDiscount')}
              />
              <Divider inset />
            </>
          ) : null}

          {actions.assignOnSiteWasher ? (
            <>
              <ListRow
                icon={UserCog}
                title={
                  order.onSiteWasher
                    ? t('orderDetail.actions.changeOnSiteWasher')
                    : t('orderDetail.actions.assignOnSiteWasher')
                }
                onPress={() => setAction('onSiteWasher')}
              />
              <Divider inset />
            </>
          ) : null}

          {actions.assignPickupDriver ? (
            <>
              <ListRow
                icon={Package}
                title={
                  order.driver
                    ? t('orderDetail.actions.changePickupDriver')
                    : t('orderDetail.actions.assignPickupDriver')
                }
                onPress={() => setAction('pickupDriver')}
              />
              <Divider inset />
            </>
          ) : null}

          {actions.assignDeliveryDriver ? (
            <>
              <ListRow
                icon={Truck}
                title={
                  order.deliveryDriver
                    ? t('orderDetail.actions.changeDeliveryDriver')
                    : t('orderDetail.actions.assignDeliveryDriver')
                }
                onPress={() => setAction('deliveryDriver')}
              />
              <Divider inset />
            </>
          ) : null}

          {actions.changePickupMode ? (
            <>
              <ListRow
                icon={User}
                title={
                  (order.pickupMode ?? 'driver') === 'driver'
                    ? t('orderDetail.actions.switchToCustomerPickup')
                    : t('orderDetail.actions.switchToDriverPickup')
                }
                onPress={() => setAction('pickupMode')}
              />
              <Divider inset />
            </>
          ) : null}

          {actions.changeDeliveryMode ? (
            <>
              <ListRow
                icon={User}
                title={
                  (order.deliveryMode ?? 'driver') === 'driver'
                    ? t('orderDetail.actions.switchToCustomerDelivery')
                    : t('orderDetail.actions.switchToDriverDelivery')
                }
                onPress={() => setAction('deliveryMode')}
              />
              <Divider inset />
            </>
          ) : null}

          {/* Mijoz buyumni o'zi olib keldi — qabul qilib buyumlarni yozish. */}
          {actions.customerDropOff ? (
            <>
              <ListRow
                icon={Package}
                title={t('orderDetail.actions.customerDropoff')}
                subtitle={t('orderDetail.customerDropoff.description')}
                onPress={() => setAction('dropOff')}
              />
              <Divider inset />
            </>
          ) : null}

          {actions.storeInWarehouse ? (
            <>
              <ListRow
                icon={Archive}
                title={t('tasks.warehouse.storeAction')}
                subtitle={t('tasks.warehouse.storeHint')}
                onPress={() => setAction('storage')}
              />
              <Divider inset />
            </>
          ) : null}

          {actions.split ? (
            <>
              <ListRow
                icon={Split}
                title={t('orderDetail.splitDialog.title')}
                subtitle={t('orderDetail.actions.split', {
                  count: order.items?.length ?? 0,
                })}
                onPress={() => setAction('split')}
              />
              <Divider inset />
            </>
          ) : null}

          {/* Joyida yuvishda qayta yuvish — buyum sexga qaytmaydi, yuvuvchi
              mijoznikiga qayta boradi. */}
          {actions.onSiteRewash ? (
            <>
              <ListRow
                icon={RefreshCw}
                title={t('orderDetail.onSiteRewash.title')}
                subtitle={t('orderDetail.onSiteRewash.description')}
                onPress={() => setAction('onSiteRewash')}
              />
              <Divider inset />
            </>
          ) : null}

          {actions.cancel ? (
            <>
              <ListRow
                icon={XCircle}
                iconTone="destructive"
                title={t('orderDetail.cancel.title')}
                destructive
                onPress={() => setAction('cancel')}
              />
              <Divider inset />
            </>
          ) : null}

          {/* Server faqat to'lovsiz «kutilmoqda» buyurtmani o'chiradi —
              boshqa holatda tugma ko'rsatilsa, xodim xato xabarga uriladi. */}
          {actions.deleteOrder ? (
            <ListRow
              icon={Trash2}
              iconTone="destructive"
              title={t('orders.delete.title')}
              destructive
              onPress={() => setAction('delete')}
            />
          ) : null}
        </View>
      </Sheet>

      <CancelSheet
        order={order}
        visible={action === 'cancel'}
        onClose={close}
      />
      <UrgentSheet
        order={order}
        visible={action === 'urgent'}
        onClose={close}
      />
      <SplitSheet order={order} visible={action === 'split'} onClose={close} />
      <DriverSheet
        order={order}
        phase="pickup"
        visible={action === 'pickupDriver'}
        onClose={close}
      />
      <DriverSheet
        order={order}
        phase="delivery"
        visible={action === 'deliveryDriver'}
        onClose={close}
      />
      <DriverSheet
        order={order}
        phase="onSite"
        visible={action === 'onSiteWasher'}
        onClose={close}
      />
      <OrderAdminSectionSheet
        order={order}
        section="schedule"
        visible={action === 'editSchedule'}
        onClose={close}
      />
      <OrderAdminSectionSheet
        order={order}
        section="notes"
        visible={action === 'editNotes'}
        onClose={close}
      />
      <OrderAdminSectionSheet
        order={order}
        section="discount"
        visible={action === 'editDiscount'}
        onClose={close}
      />
      <StorageSheet
        order={order}
        visible={action === 'storage'}
        onClose={close}
      />
      <LogisticsSheet
        order={order}
        field="pickupMode"
        visible={action === 'pickupMode'}
        onClose={close}
      />
      <LogisticsSheet
        order={order}
        field="deliveryMode"
        visible={action === 'deliveryMode'}
        onClose={close}
      />
      <CustomerDropOffSheet
        order={order}
        visible={action === 'dropOff'}
        onClose={close}
      />
      <OnSiteRewashSheet
        order={order}
        visible={action === 'onSiteRewash'}
        onClose={close}
      />

      <DeleteConfirm
        order={order}
        visible={action === 'delete'}
        onClose={close}
        onDeleted={() => {
          close();
          router.replace('/orders');
        }}
      />
    </>
  );
}

function CancelSheet({
  order,
  visible,
  onClose,
}: {
  order: OrderDetail;
  visible: boolean;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const labels = useLabels();
  const cancel = useCancelOrder(order.id);
  const [category, setCategory] = useState('');
  const [reason, setReason] = useState('');

  const needsReason = category === 'other';

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title={t('orderDetail.cancel.title')}
      subtitle={t('orderDetail.cancel.hint', { status: order.status })}
      scrollable
    >
      <Select
        label={t('orderDetail.cancel.categoryLabel')}
        value={category}
        onChange={setCategory}
        options={Object.entries(labels.cancelReasonCategories).map(
          ([value, label]) => ({ value, label }),
        )}
      />
      <TextField
        label={t('orderDetail.cancel.reasonLabel')}
        value={reason}
        onChangeText={setReason}
        multiline
        required={needsReason}
      />
      <Button
        label={t('orderDetail.cancel.confirm')}
        variant="destructive"
        size="lg"
        fullWidth
        haptic="medium"
        loading={cancel.isPending}
        disabled={!category || (needsReason && !reason.trim())}
        onPress={() =>
          cancel.mutate(
            { category, reason: reason.trim() },
            { onSuccess: onClose },
          )
        }
      />
    </Sheet>
  );
}

/**
 * Shoshilinchga olish / chiqarish — web `OrderUrgentDialog` bilan bir xil:
 * sxema (`setOrderUrgentSchema`) va hook ulashilgan. Turni va va'dani
 * o'zgartirmaydi, faqat navbatdagi o'rnini. Olishda sabab MAJBURIY.
 */
function UrgentSheet({
  order,
  visible,
  onClose,
}: {
  order: OrderDetail;
  visible: boolean;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const setUrgent = useSetOrderUrgent(order.id);
  const makeUrgent = !order.isUrgent;
  const [reason, setReason] = useState('');

  useEffect(() => {
    if (visible) setReason('');
  }, [visible]);

  const parsed = setOrderUrgentSchema.safeParse({ isUrgent: makeUrgent, reason });

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title={t(
        makeUrgent ? 'orderDetail.urgent.markTitle' : 'orderDetail.urgent.clearTitle',
      )}
      subtitle={t(
        makeUrgent
          ? 'orderDetail.urgent.markDescription'
          : 'orderDetail.urgent.clearDescription',
      )}
      scrollable
    >
      <TextField
        label={t('createOrder.fields.urgentReason')}
        placeholder={t('createOrder.fields.urgentReasonPlaceholder')}
        hint={t(
          makeUrgent
            ? 'createOrder.fields.urgentReasonHint'
            : 'orderDetail.urgent.clearReasonHint',
        )}
        value={reason}
        onChangeText={setReason}
        multiline
        required={makeUrgent}
      />
      <Button
        label={t(
          makeUrgent ? 'orderDetail.urgent.markSubmit' : 'orderDetail.urgent.clearSubmit',
        )}
        size="lg"
        fullWidth
        haptic="success"
        loading={setUrgent.isPending}
        disabled={!parsed.success}
        onPress={() =>
          parsed.success &&
          setUrgent.mutate(parsed.data, { onSuccess: onClose })
        }
      />
    </Sheet>
  );
}

function SplitSheet({
  order,
  visible,
  onClose,
}: {
  order: OrderDetail;
  visible: boolean;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const split = useSplitOrder(order.id);
  const [selected, setSelected] = useState<string[]>([]);

  const toggle = (id: string) =>
    setSelected((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title={t('orderDetail.splitDialog.title')}
      subtitle={t('orderDetail.splitDialog.description', {
        count: selected.length,
      })}
      scrollable
    >
      <View className="overflow-hidden rounded-xl border border-border">
        {(order.items ?? []).map((item, index) => (
          <View key={item.id}>
            {index > 0 ? <Divider /> : null}
            <CheckboxRow
              label={`${item.shortId} · ${item.serviceName ?? item.service?.name ?? ''}`}
              checked={selected.includes(item.id)}
              onToggle={() => toggle(item.id)}
            />
          </View>
        ))}
      </View>
      <Button
        label={t('orderDetail.splitDialog.submit')}
        size="lg"
        fullWidth
        haptic="medium"
        loading={split.isPending}
        disabled={selected.length === 0 || selected.length === (order.items?.length ?? 0)}
        onPress={() => split.mutate(selected, { onSuccess: onClose })}
      />
    </Sheet>
  );
}

function DriverSheet({
  order,
  phase,
  visible,
  onClose,
}: {
  order: OrderDetail;
  /** Qaysi bosqich uchun tayinlanyapti — chaqiruvchi hal qiladi. */
  phase: 'pickup' | 'delivery' | 'onSite';
  visible: boolean;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const { data: formData } = useOrderFormData();
  const assignDelivery = useAssignDeliveryDriver(order.id);
  const assignPickup = useAssignPickupDriver(order.id);
  const assignOnSite = useAssignOnSiteWasher(order.id);

  const isOnSite = phase === 'onSite';
  const [workerId, setWorkerId] = useState('');

  const options = (
    isOnSite ? (formData?.onSiteWashers ?? []) : (formData?.drivers ?? [])
  ).map((worker) => ({ value: worker.id, label: worker.fullName }));

  const title = isOnSite
    ? order.onSiteWasher
      ? t('orderDetail.actions.changeOnSiteWasher')
      : t('orderDetail.actions.assignOnSiteWasher')
    : phase === 'pickup'
      ? order.driver
        ? t('orderDetail.actions.changePickupDriver')
        : t('orderDetail.actions.assignPickupDriver')
      : order.deliveryDriver
        ? t('orderDetail.actions.changeDeliveryDriver')
        : t('orderDetail.actions.assignDeliveryDriver');

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title={title}
      subtitle={
        isOnSite
          ? t('orderDetail.onSiteDialog.description')
          : phase === 'pickup'
            ? t('orderDetail.pickupDialog.description')
            : t('orderDetail.deliveryDialog.description')
      }
      scrollable
    >
      <Select
        label={
          isOnSite
            ? t('createOrder.fields.onSiteWasher')
            : phase === 'pickup'
              ? t('orderDetail.pickupDialog.driverLabel')
              : t('orderDetail.deliveryDialog.driverLabel')
        }
        value={workerId}
        onChange={setWorkerId}
        options={options}
        searchable
      />

      <Button
        label={t('common.actions.save')}
        size="lg"
        fullWidth
        haptic="success"
        loading={
          assignDelivery.isPending ||
          assignPickup.isPending ||
          assignOnSite.isPending
        }
        disabled={!workerId}
        onPress={() => {
          const done = { onSuccess: onClose };
          if (isOnSite) {
            assignOnSite.mutate(workerId, done);
          } else if (phase === 'pickup') {
            assignPickup.mutate(workerId, done);
          } else {
            assignDelivery.mutate({ deliveryDriverId: workerId }, done);
          }
        }}
      />
    </Sheet>
  );
}

function OrderAdminSectionSheet({
  order,
  section,
  visible,
  onClose,
}: {
  order: OrderDetail;
  section: AdminEditSection;
  visible: boolean;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const update = useUpdateOrderAdmin(order.id);

  const [notes, setNotes] = useState(order.notes ?? '');
  const [driverNote, setDriverNote] = useState(order.driverNote ?? '');
  const [deliveryNotes, setDeliveryNotes] = useState(order.deliveryNotes ?? '');
  // Shoshilinch bu yerda EMAS — u alohida amal (`order_mark_urgent`) va
  // turni/va'dani o'zgartirmaydi.
  const [orderType, setOrderType] = useState<'standard' | 'express'>(
    order.orderType === 'express' ? 'express' : 'standard',
  );
  const [promisedAt, setPromisedAt] = useState(
    toDatetimeLocalValue(order.promisedAt),
  );
  const [discountEnabled, setDiscountEnabled] = useState(
    Number(order.discountPercent ?? 0) > 0 ||
      Number(order.discountValue ?? 0) > 0,
  );
  const [discountPercent, setDiscountPercent] = useState(
    order.discountPercent ?? '',
  );
  const [discountAmount, setDiscountAmount] = useState(
    order.discountValue ?? '',
  );
  // QOIDALAR qayta yuboriladi (shartlari bilan) — amaldagi narx emas,
  // aks holda «50 m² dan» sharti saqlashda yo'qolardi.
  const existingServiceOverrides = ruleRowsFromOrder(order).filter(
    (row) => row.serviceId,
  );

  useEffect(() => {
    if (!visible) return;
    setNotes(order.notes ?? '');
    setDriverNote(
      order.fulfillmentMode === 'on_site'
        ? (order.onSiteNote ?? order.driverNote ?? '')
        : (order.driverNote ?? ''),
    );
    setDeliveryNotes(order.deliveryNotes ?? '');
    setOrderType(order.orderType === 'express' ? 'express' : 'standard');
    setPromisedAt(toDatetimeLocalValue(order.promisedAt));
    setDiscountEnabled(
      Number(order.discountPercent ?? 0) > 0 ||
        Number(order.discountValue ?? 0) > 0,
    );
    setDiscountPercent(order.discountPercent ?? '');
    setDiscountAmount(order.discountValue ?? '');
  }, [visible, order]);

  const title =
    section === 'schedule'
      ? t('orderDetail.correction.scheduleTitle')
      : section === 'notes'
        ? t('orderDetail.correction.notesTitle')
        : t('orderDetail.correction.discountTitle');
  const subtitle =
    section === 'schedule'
      ? t('orderDetail.correction.scheduleDescription')
      : section === 'notes'
        ? t('orderDetail.correction.notesDescription')
        : t('orderDetail.correction.discountDescription');

  const save = () => {
    if (section === 'schedule') {
      update.mutate(
        { orderType, promisedAt },
        { onSuccess: onClose },
      );
      return;
    }
    if (section === 'notes') {
      update.mutate(
        {
          notes,
          driverNote,
          deliveryNotes,
        },
        { onSuccess: onClose },
      );
      return;
    }
    // Bu varaq faqat foiz/summa chegirmani tahrirlaydi — kelishilgan
    // xizmat narxlarini o'chirmaslik uchun ularni saqlab yuboramiz.
    update.mutate(
      {
        discountEnabled,
        servicePriceEnabled: existingServiceOverrides.length > 0,
        discountPercent: discountEnabled ? discountPercent : '',
        discountAmount: discountEnabled ? discountAmount : '',
        servicePriceOverrides: existingServiceOverrides,
      },
      { onSuccess: onClose },
    );
  };

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title={title}
      subtitle={subtitle}
      scrollable
    >
      {section === 'schedule' ? (
        <>
          <SegmentedControl<'standard' | 'express'>
            value={orderType}
            onChange={setOrderType}
            options={[
              { value: 'standard', label: t('orderType.standard') },
              { value: 'express', label: t('orderType.express') },
            ]}
          />

          <Text variant="caption" tone="muted" className="mb-1">
            {t(
              orderType === 'express'
                ? 'createOrder.fields.orderTypeExpressDescription'
                : 'createOrder.fields.orderTypeStandardDescription',
            )}
          </Text>

          <DatetimeField
            label={t('createOrder.fields.promisedAt')}
            hint={t(
              order.promiseManual
                ? 'createOrder.fields.promisedAtManualHint'
                : 'createOrder.fields.promisedAtAutoHint',
            )}
            value={promisedAt}
            onChange={setPromisedAt}
          />
        </>
      ) : null}

      {section === 'notes' ? (
        <>
          <TextField
            label={t('common.fields.notes')}
            value={notes}
            onChangeText={setNotes}
            multiline
          />
          <TextField
            label={
              order.fulfillmentMode === 'on_site'
                ? t('createOrder.fields.onSiteNote')
                : t('createOrder.fields.driverNote')
            }
            value={driverNote}
            onChangeText={setDriverNote}
            multiline
          />
          {order.fulfillmentMode !== 'on_site' ? (
            <TextField
              label={t('tasks.operator.deliveryNotes')}
              value={deliveryNotes}
              onChangeText={setDeliveryNotes}
              multiline
            />
          ) : null}
        </>
      ) : null}

      {section === 'discount' ? (
        <>
          <View className="flex-row items-start justify-between gap-3 py-1">
            <View className="min-w-0 flex-1 gap-0.5">
              <Text variant="bodyStrong">
                {t('createOrder.discount.orderDiscountLabel')}
              </Text>
              <Text variant="caption" tone="muted">
                {t('createOrder.discount.orderDiscountHint')}
              </Text>
            </View>
            <Switch value={discountEnabled} onValueChange={setDiscountEnabled} />
          </View>

          {discountEnabled ? (
            <>
              <NumberField
                label={t('createOrder.discount.percentLabel')}
                value={discountPercent}
                onChangeValue={setDiscountPercent}
                suffixLabel="%"
              />
              <NumberField
                label={t('createOrder.discount.amountLabel')}
                value={discountAmount}
                onChangeValue={setDiscountAmount}
              />
            </>
          ) : null}
        </>
      ) : null}

      <Button
        label={t('common.actions.save')}
        size="lg"
        fullWidth
        haptic="success"
        loading={update.isPending}
        onPress={save}
      />
    </Sheet>
  );
}

function StorageSheet({
  order,
  visible,
  onClose,
}: {
  order: OrderDetail;
  visible: boolean;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const requestStorage = useRequestStorage();
  const [reason, setReason] = useState('');

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title={t('tasks.warehouse.storeTitle')}
      subtitle={t('tasks.warehouse.storeHint')}
    >
      <TextField
        label={t('tasks.warehouse.reasonLabel')}
        placeholder={t('tasks.warehouse.reasonPlaceholder')}
        value={reason}
        onChangeText={setReason}
        multiline
      />
      <Button
        label={t('tasks.warehouse.storeSubmit')}
        size="lg"
        fullWidth
        haptic="medium"
        loading={requestStorage.isPending}
        onPress={() =>
          requestStorage.mutate(
            { orderId: order.id, storageReason: reason.trim() || undefined },
            { onSuccess: onClose },
          )
        }
      />
    </Sheet>
  );
}

function DeleteConfirm({
  order,
  visible,
  onClose,
  onDeleted,
}: {
  order: OrderDetail;
  visible: boolean;
  onClose: () => void;
  onDeleted: () => void;
}) {
  const { t } = useTranslation();
  const remove = useDeleteOrder();

  return (
    <ConfirmSheet
      visible={visible}
      onClose={onClose}
      loading={remove.isPending}
      destructive
      title={t('orders.delete.title')}
      description={t('orders.delete.description', {
        number: order.orderNumber,
      })}
      confirmLabel={t('common.delete.confirm')}
      onConfirm={() => remove.mutate(order.id, { onSuccess: onDeleted })}
    />
  );
}

function LogisticsSheet({
  order,
  field,
  visible,
  onClose,
}: {
  order: OrderDetail;
  /** Qaysi rejim almashtirilyapti — ikkinchisiga tegilmaydi. */
  field: 'pickupMode' | 'deliveryMode';
  visible: boolean;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const update = useUpdateLogisticsMode(order.id);

  const isPickup = field === 'pickupMode';
  const current = (isPickup ? order.pickupMode : order.deliveryMode) ?? 'driver';
  const next = current === 'driver' ? 'customer' : 'driver';

  const title = isPickup
    ? current === 'driver'
      ? t('orderDetail.confirm.customerPickupTitle')
      : t('orderDetail.confirm.driverPickupTitle')
    : current === 'driver'
      ? t('orderDetail.confirm.customerDeliveryTitle')
      : t('orderDetail.confirm.driverDeliveryTitle');

  const description = isPickup
    ? current === 'driver'
      ? t('orderDetail.confirm.customerPickupDesc')
      : t('orderDetail.confirm.driverPickupDesc')
    : current === 'driver'
      ? t('orderDetail.confirm.customerDeliveryDesc')
      : t('orderDetail.confirm.driverDeliveryDesc');

  return (
    <Sheet visible={visible} onClose={onClose} title={title} subtitle={description}>
      <Button
        label={t('common.actions.confirm')}
        size="lg"
        fullWidth
        haptic="success"
        loading={update.isPending}
        onPress={() =>
          update.mutate(
            isPickup ? { pickupMode: next } : { deliveryMode: next },
            { onSuccess: onClose },
          )
        }
      />
    </Sheet>
  );
}

/** Mijoz buyumni o'zi olib keldi — qabulda buyumlar yoziladi. */
function CustomerDropOffSheet({
  order,
  visible,
  onClose,
}: {
  order: OrderDetail;
  visible: boolean;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const dropOff = useConfirmCustomerDropOff(order.id);

  return (
    <PickupLinesSheet
      visible={visible}
      onClose={onClose}
      loading={dropOff.isPending}
      title={t('orderDetail.customerDropoff.title')}
      initialItems={order.items}
      onSubmit={(lines) => dropOff.mutate(lines, { onSuccess: onClose })}
    />
  );
}
