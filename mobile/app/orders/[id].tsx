import { useLocalSearchParams, useRouter } from 'expo-router';
import { describeTimeWindow, orderTimeWindow } from '@/modules/orders/utils/time-window';
import {
  Archive,
  Banknote,
  History,
  Image as ImageIcon,
  MapPin,
  MoreVertical,
  Package,
  PackageOpen,
  Pencil,
  Phone,
  Plus,
  Receipt,
  Settings2,
  Truck,
  User,
} from 'lucide-react-native';
import { useState } from 'react';
import { Linking, View } from 'react-native';
import {
  useAddOrderItems,
  useCompletePayment,
  useOrder,
  useUpdateIntakeLocation,
  resolveOrderPaymentDisplay,
  type OrderItem,
} from '@/modules/orders';
import { formatShortId } from '~/lib/short-id';
import {
  useCompanyFieldRules,
  useCompanyPermissions,
  useCompanyAllowedActions,
} from '@/modules/companies/hooks/useCompanyBranding';
import {
  Badge,
  Button,
  Card,
  CardHeader,
  Callout,
  Divider,
  EmptyState,
  IconButton,
  Screen,
  ScreenHeader,
  SegmentedControl,
  Sheet,
  SkeletonList,
  StatRow,
  Text,
  TextField,
  statusTone,
} from '~/components/ui';
import { OrderActionsSheet } from '~/features/orders/OrderActionsSheet';
import { OrderPricingCard } from '~/features/orders/OrderPricingCard';
import { OrderStatusCard } from '~/features/orders/OrderStatusCard';
import { StatusGlossarySheet } from '~/features/orders/StatusGlossarySheet';
import { OrderActivityTimeline } from '~/features/orders/OrderActivityTimeline';
import { OrderStageDurationStrip } from '~/features/orders/StageDurationStrip';
import { OrderItemActionsSheet } from '~/features/orders/OrderItemActionsSheet';
import { TerminalItemBadge, TerminalItemNote } from '~/features/orders/TerminalItemNote';
import { isTerminalItemStatus } from '@/modules/orders/utils/terminal-item';
import { DefectGallery } from '~/features/orders/DefectGallery';
import { PickupLinesSheet } from '~/features/tasks/PickupLinesSheet';
import { PaymentSheet } from '~/features/payments/PaymentSheet';
import { RefundSheet } from '~/features/payments/RefundSheet';
import {
  useFormatDate,
  useLabels,
  useOrderStatusLabel,
  useTranslation,
} from '~/i18n';
import { formatMoney, formatSqMeterLabel } from '~/lib/format';
import { isFieldVisible } from '~/lib/field-rules';
import {
  canAccessIntake,
  canAccessOperationsBoards,
  canCloseOrder,
  canDeleteOrder,
  canDoAction,
  canEditOrderDetails,
  canReceiveCash,
} from '~/lib/role-access';
import { formatMoney as money } from '~/lib/format';
import { resolveOrderActions } from '~/lib/order-actions';
import {
  collectItemPhysicalLocations,
  formatPhysicalLocationLine,
} from '@/modules/orders/utils/physical-locations';
import {
  isOrderInWarehouse,
  physicalPlaceLabelKey,
  physicalStateHintKey,
  resolveOrderPhysicalState,
} from '@/modules/orders/utils/order-physical-state';
import { resolveRetrievalDate } from '@/modules/orders/utils/warehouse-retrieval';
import { mediaUrl } from '~/lib/media-url';
import { useCurrentRole } from '~/stores/auth-store';
import { useThemeColors } from '~/theme/ThemeProvider';

type Tab = 'summary' | 'items' | 'history';

/** «Ali (yetakchi), Vali» — ulushlar buyum tafsilotida, bu yerda faqat kim. */
function workerLine(
  workers?: { isLead?: boolean; worker?: { fullName: string } | null }[],
): string {
  return (workers ?? [])
    .map((row) => row.worker?.fullName)
    .filter(Boolean)
    .join(', ');
}

/**
 * Buyurtma tafsiloti. Mobilda ma'lumot uch bo'limga ajratilgan —
 * bitta uzun sahifada aylantirish o'rniga segment: nima kerak bo'lsa
 * shunga bir teginishda o'tiladi.
 */
export default function OrderDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useTranslation();
  const labels = useLabels();
  const colors = useThemeColors();
  const router = useRouter();
  const role = useCurrentRole();
  const { formatDateTime } = useFormatDate();
  const statusLabel = useOrderStatusLabel();

  const [tab, setTab] = useState<Tab>('summary');
  const [paymentOpen, setPaymentOpen] = useState(false);
  const [refundTarget, setRefundTarget] = useState<{
    id: string;
    amount: string;
  } | null>(null);
  const [actionsOpen, setActionsOpen] = useState(false);
  const [addItemsOpen, setAddItemsOpen] = useState(false);
  const [activeItem, setActiveItem] = useState<OrderItem | null>(null);
  const [locationOpen, setLocationOpen] = useState(false);
  const [locationDraft, setLocationDraft] = useState('');
  const [glossaryOpen, setGlossaryOpen] = useState(false);

  const fieldRules = useCompanyFieldRules();
  const permissions = useCompanyPermissions();
  const allowedActions = useCompanyAllowedActions();
  const canEditIntakeLocation =
    isFieldVisible('intake_location', fieldRules) &&
    canAccessIntake(role, permissions, allowedActions);
  // Pulni qaytarish — kassadan, ya'ni faqat kassir (0-qoida).
  const canRefund = canReceiveCash(role);

  const { data: order, isLoading, refetch, isRefetching } = useOrder(id);
  const updateIntakeLocation = useUpdateIntakeLocation();
  const completePayment = useCompletePayment(id ?? '');
  const addItems = useAddOrderItems(id ?? '');

  if (isLoading) {
    return (
      <>
        <ScreenHeader title={t('nav.orderDetail')} />
        <Screen>
          <SkeletonList count={4} />
        </Screen>
      </>
    );
  }

  if (!order) {
    return (
      <>
        <ScreenHeader title={t('nav.orderDetail')} />
        <Screen>
          <EmptyState title={t('common.error.generic')} />
        </Screen>
      </>
    );
  }

  const payment = resolveOrderPaymentDisplay(order);
  const { paid, waived, remaining: due } = payment;

  /*
   * Kassaga topshirilmagan pul — haydovchi yig'ib olgan, kassir hali
   * tasdiqlamagan. Web'da bu sahifa tepasidagi banner: pul kimning
   * qo'lida turgani ko'rinib tursin.
   */
  /*
   * Yopish tugmasi web bilan bir xil shartda: yetkazishga chiqqan va
   * kassada osilgan to'lov bo'lmagan holatda. Ilgari mobil «qarz bor bo'lsa»
   * deb ko'rsatardi — yuvilmagan buyurtmani ham yopishga taklif qilardi.
   */
  const actions = resolveOrderActions(order, {
    canEditDetails: canEditOrderDetails(role),
    canManageFlow: canAccessOperationsBoards(role),
    canClose: canCloseOrder(role),
    canDelete: canDeleteOrder(role),
    // «⋮» tugmasi shoshilinch huquqi bilan ham ochiladi (haydovchida
    // boshqa amal bo'lmasligi mumkin) — varaq bilan bir xil manba.
    canMarkUrgent: canDoAction(
      role,
      'order_mark_urgent',
      permissions,
      allowedActions,
    ),
  });

  const pendingPayments = (order.payments ?? []).filter(
    (row) => row.status === 'pending',
  );
  const pendingByMethod = (['cash', 'click'] as const)
    .map((method) => ({
      method,
      amount: pendingPayments
        .filter((row) => row.paymentMethod === method)
        .reduce((sum, row) => sum + Number(row.amount || 0), 0),
      collector: pendingPayments.find(
        (row) => row.paymentMethod === method && row.collectedBy,
      )?.collectedBy?.fullName,
    }))
    .filter((row) => row.amount > 0);

  /*
   * BUYURTMA HOZIR QAYERDA — holatdan ALOHIDA o'q (web bilan bitta manba:
   * `resolveOrderPhysicalState`). Holat keyingi qadamni aytadi, bu qator
   * buyurtma jismonan qayerda turganini: yetkazish rejasi buyurtmani
   * javondan OLMAYDI, ya'ni «Yetkazishga tayyor» ostida omborda yotgan
   * buyurtma ham bo'lishi mumkin.
   */
  const physicalState = resolveOrderPhysicalState(order);
  const physicalHintKey = physicalState
    ? physicalStateHintKey(physicalState)
    : null;
  const physicalWhere = physicalState
    ? [
        t(physicalPlaceLabelKey(physicalState.place)),
        // Joy maydoni sozlamada o'chirilgan bo'lsa — jim qolmasdan aytiladi.
        physicalState.locations.length > 0
          ? physicalState.locations.join(', ')
          : t('orderDetail.physicalState.noLocation'),
      ].join(' · ')
    : null;
  const inWarehouse = isOrderInWarehouse(order);
  // Olib berish sanasi BITTA: reja bo'lsa reja, aks holda taxmin.
  const retrieval = resolveRetrievalDate(order);

  return (
    <>
      <ScreenHeader
        title={`#${order.orderNumber}`}
        subtitle={order.customer?.fullName ?? undefined}
        right={
          actions.any ? (
            <IconButton
              icon={MoreVertical}
              accessibilityLabel={t('subscription.detail.otherActions')}
              onPress={() => setActionsOpen(true)}
            />
          ) : undefined
        }
      />

      <Screen
        onRefresh={() => void refetch()}
        refreshing={isRefetching}
        footer={
          actions.closeOrder ? (
            <Button
              label={t('orderDetail.actions.closeOrder')}
              icon={Banknote}
              size="lg"
              fullWidth
              haptic="medium"
              onPress={() => setPaymentOpen(true)}
            />
          ) : undefined
        }
      >
        {order.status === 'cancelled' ? (
          <Callout
            tone="destructive"
            title={t('orderDetail.cancel.banner')}
            description={[
              order.cancelledFromStatus
                ? `${t('orderDetail.cancel.fromStatus')}: ${statusLabel(
                    order.cancelledFromStatus,
                    order.fulfillmentMode,
                  )}`
                : null,
              order.cancelReasonCategory
                ? `${t('orderDetail.cancel.categoryLabel')}: ${
                    labels.cancelReasonCategories[order.cancelReasonCategory] ??
                    order.cancelReasonCategory
                  }`
                : null,
              order.cancelReason
                ? `${t('orderDetail.cancel.noteLabel')}: ${order.cancelReason}`
                : null,
            ]
              .filter(Boolean)
              .join('\n')}
          />
        ) : (
          <OrderStatusCard
            order={order}
            onExplain={() => setGlossaryOpen(true)}
          />
        )}

        {/*
          Jismoniy holat — holat kartasi ostida, alohida qator. Ohang
          ATAYLAB `warning` EMAS: buyurtmaning omborda turishi normal
          ish holati, sariq banner esa uni muammo qilib ko'rsatardi.
        */}
        {physicalState && physicalWhere ? (
          <Callout
            tone={physicalState.place === 'released' ? 'primary' : 'info'}
            icon={
              physicalState.place === 'released'
                ? Truck
                : physicalState.place === 'warehouse'
                  ? Archive
                  : PackageOpen
            }
            title={physicalWhere}
            description={
              physicalHintKey ? t(physicalHintKey) : undefined
            }
          />
        ) : null}

        {order.status !== 'cancelled' ? (
          <Card>
            <CardHeader title={t('orderDetail.stageTiming.title')} icon={History} />
            <OrderStageDurationStrip order={order} framed={false} />
          </Card>
        ) : null}

        {pendingByMethod.length > 0 && canRefund ? (
          <Callout
            tone="warning"
            title={t('orderDetail.pendingHandover.title')}
            description={`${pendingByMethod
              .map((row) =>
                row.method === 'cash' && row.collector
                  ? t('orderDetail.pendingHandover.cashLine', {
                      driver: row.collector,
                      amount: money(row.amount),
                    })
                  : `${labels.payment[row.method] ?? row.method}: ${money(row.amount)}`,
              )
              .join('\n')}\n${t('orderDetail.pendingHandover.hint')}`}
          />
        ) : null}

        <SegmentedControl<Tab>
          value={tab}
          onChange={setTab}
          options={[
            { value: 'summary', label: t('mobile.orderTabs.summary') },
            {
              value: 'items',
              label: t('mobile.orderTabs.items'),
              count: order.items?.length,
            },
            { value: 'history', label: t('mobile.orderTabs.history') },
          ]}
        />

        {tab === 'summary' ? (
          <>
            <Card
              onPress={
                order.customer?.id
                  ? () => router.push(`/customers/${order.customer!.id}`)
                  : undefined
              }
            >
              <CardHeader title={t('common.fields.customer')} icon={User} />
              <StatRow
                label={t('common.fields.fullName')}
                value={order.customer?.fullName ?? '—'}
              />
              <StatRow
                label={t('common.fields.phone')}
                value={order.customer?.phoneNumber ?? '—'}
              />
              {order.customer?.address ? (
                <StatRow
                  label={t('common.fields.address')}
                  value={order.customer.address}
                  icon={MapPin}
                />
              ) : null}
              {order.customerRating ? (
                <StatRow
                  label={t('customerRating.title')}
                  value={`${'★'.repeat(order.customerRating) + '☆'.repeat(5 - order.customerRating)} · ${t('customerRating.viaBot')}`}
                />
              ) : null}
              {order.customerRatingComment ? (
                <Text variant="caption" tone="muted">
                  «{order.customerRatingComment}»
                </Text>
              ) : null}
              {order.customer?.phoneNumber ? (
                <Button
                  label={t('common.actions.call')}
                  icon={Phone}
                  variant="outline"
                  size="sm"
                  onPress={() =>
                    void Linking.openURL(`tel:${order.customer?.phoneNumber}`)
                  }
                />
              ) : null}
            </Card>

            <OrderPricingCard order={order} />

            <Card>
              <CardHeader title={t('orderDetail.pricing.paymentsTitle')} icon={Receipt} />
              <StatRow
                label={t('common.fields.totalAmount')}
                value={formatMoney(payment.total)}
              />
              <StatRow
                label={t('common.fields.paid')}
                value={formatMoney(paid)}
                tone={paid > 0.01 ? 'success' : 'default'}
              />
              {waived > 0 ? (
                <StatRow
                  label={t('common.fields.waived')}
                  value={formatMoney(waived)}
                />
              ) : null}
              <StatRow
                label={t('common.fields.remaining')}
                value={
                  payment.state === 'unpriced' ? '—' : formatMoney(due)
                }
                tone={payment.state === 'due' ? 'destructive' : 'default'}
              />

              {/* To'lovlar ro'yxati — «to'landi» degan raqamning ortida
                  kim, qachon va qaysi usulda olgani turadi. Web'dagi
                  jadvalning mobil ko'rinishi. */}
              {(order.payments ?? []).length > 0 ? (
                <View className="mt-3 gap-2 border-t border-divider pt-3">
                  {(order.payments ?? []).map((payment) => (
                    <View key={payment.id} className="gap-1">
                      <View className="flex-row items-center gap-2">
                        <Badge
                          label={labels.payment[payment.paymentMethod] ?? payment.paymentMethod}
                        />
                        <Text variant="bodyStrong" className="flex-1 text-right">
                          {formatMoney(payment.amount)}
                        </Text>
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
                      </View>
                      <Text variant="caption" tone="muted">
                        {formatDateTime(payment.createdAt)}
                        {payment.collectedBy
                          ? ` \u00b7 ${payment.collectedBy.fullName}`
                          : ''}
                        {payment.confirmedBy
                          ? ` \u00b7 ${t('orderDetail.pricing.colStaff')}: ${payment.confirmedBy.fullName}`
                          : ''}
                      </Text>
                      {canRefund && payment.status === 'completed' ? (
                        <Button
                          label={t('orderDetail.pricing.refund')}
                          variant="outline"
                          size="sm"
                          onPress={() =>
                            setRefundTarget({
                              id: payment.id,
                              amount: payment.amount,
                            })
                          }
                        />
                      ) : null}
                    </View>
                  ))}
                </View>
              ) : null}
            </Card>

            <Card>
              <CardHeader title={t('orderDetail.sections.orderInfo')} />
              <StatRow
                label={t('common.fields.createdAt')}
                value={formatDateTime(order.createdAt)}
              />
              {order.operator ? (
                <StatRow
                  label={t('common.fields.operator')}
                  value={order.operator.fullName}
                />
              ) : null}
              {/* Olib kelish va yetkazish haydovchisi boshqa-boshqa bo'lishi
                  mumkin — web'da ham ikki qator. */}
              <StatRow
                label={t('orderDetail.fields.pickupDriver')}
                value={order.driver?.fullName ?? t('tasks.onSite.unassigned')}
              />
              <StatRow
                label={t('orderDetail.fields.deliveryDriver')}
                value={
                  order.deliveryDriver?.fullName ?? t('tasks.onSite.unassigned')
                }
              />
              {order.onSiteWasher ? (
                <StatRow
                  label={t('createOrder.fields.onSiteWasher')}
                  value={order.onSiteWasher.fullName}
                />
              ) : null}
              {order.pickupScheduledAt ? (
                <StatRow
                  label={t('tasks.fields.pickupAt')}
                  value={describeTimeWindow(t, orderTimeWindow(order, 'pickup')) ??
                    formatDateTime(order.pickupScheduledAt)}
                />
              ) : null}
              {/*
                OMBOR BLOKI — buyum javonda turganda. Joy bo'sh bo'lishi
                ham mumkin: maydon korxona sozlamasida o'chirilgan bo'lsa
                gilam javonda turadi-yu, kodi yozilmaydi.
              */}
              {inWarehouse ? (
                <StatRow
                  label={t(
                    'orderDetail.physicalLocationLabels.warehouse_location',
                  )}
                  value={
                    order.warehouseLocation?.trim() ||
                    t('orderDetail.physicalState.noLocation')
                  }
                  icon={Archive}
                />
              ) : null}
              {inWarehouse && order.storageReason ? (
                <StatRow
                  label={t('tasks.warehouse.reasonLabel')}
                  value={order.storageReason}
                />
              ) : null}
              {/*
                Taxminiy sana faqat REJA yo'q bo'lganda alohida qator —
                aks holda ekranda bir-biriga zid ikki muddat turardi.
              */}
              {inWarehouse && retrieval?.source === 'expected' ? (
                <StatRow
                  label={t('tasks.warehouse.expectedLabel')}
                  value={formatDateTime(retrieval.at)}
                />
              ) : null}
              {order.deliveryScheduledAt ? (
                <StatRow
                  label={t('tasks.fields.deliveryAt')}
                  value={describeTimeWindow(t, orderTimeWindow(order, 'delivery')) ??
                    formatDateTime(order.deliveryScheduledAt)}
                />
              ) : null}
              {/* Sexdagi joyni yozgan xodim uni tuzata olsin — buyum
                  boshqa javonga ko'chirilganda ofisga qo'ng'iroq qilish
                  o'rniga shu yerdan o'zgartiriladi. */}
              {order.intakeLocation || canEditIntakeLocation ? (
                <StatRow
                  label={t('tasks.intake.locationLabel')}
                  value={order.intakeLocation || '—'}
                  action={
                    canEditIntakeLocation ? (
                      <IconButton
                        icon={Pencil}
                        accessibilityLabel={t('common.actions.edit')}
                        size={32}
                        onPress={() => {
                          setLocationDraft(order.intakeLocation ?? '');
                          setLocationOpen(true);
                        }}
                      />
                    ) : undefined
                  }
                />
              ) : null}
              {order.notes ? (
                <StatRow label={t('common.fields.notes')} value={order.notes} />
              ) : null}
            </Card>
          </>
        ) : null}

        {tab === 'items' ? (
          <Card padded={false}>
            {(order.items ?? []).map((item, index) => (
              <View key={item.id}>
                {index > 0 ? <Divider /> : null}
                <View className="gap-1 px-4 py-3">
                  <View className="flex-row items-center justify-between gap-2">
                    <Text variant="bodyStrong">{formatShortId(item.shortId)}</Text>
                    {isTerminalItemStatus(item.itemStatus) ? (
                      <TerminalItemBadge item={item} />
                    ) : (
                      <Badge
                        label={statusLabel(item.itemStatus, order.fulfillmentMode)}
                        tone={statusTone(item.itemStatus)}
                      />
                    )}
                  </View>
                  <Text variant="body" tone="muted">
                    {item.serviceName ?? item.service?.name ?? '—'}
                  </Text>
                  {/* Holat badge'i «Yo'qolgan» deydi-yu, NIMA BO'LGANINI
                      aytmaydi: qabulda kelmadimi, ishlangandan keyin
                      yo'qoldimi, sababi nima. */}
                  <TerminalItemNote item={item} />
                  <View className="flex-row items-center gap-2">
                    <Package size={13} color={colors.mutedForeground} />
                    <Text variant="caption" tone="muted">
                      {formatSqMeterLabel({
                        width: item.width,
                        length: item.length,
                        area: item.area,
                      }) ||
                        t('tasks.fields.pieceCount', {
                          count: item.quantity ?? 1,
                        })}
                    </Text>
                    {order.fulfillmentMode !== 'on_site'
                      ? collectItemPhysicalLocations(
                          {
                            rackNumber: item.rackNumber,
                            dryingLocation: item.dryingLocation,
                            intakeLocation: order.intakeLocation,
                          },
                          {
                            itemStatus: item.itemStatus,
                            // Ombordagi buyumda qadoqlash javoni eskirgan.
                            // Belgi `storedAt`: joy maydoni o'chirilgan
                            // korxonada joy bo'sh bo'ladi-yu, buyum
                            // baribir ombor javonida turadi.
                            orderWarehouseLocation: order.warehouseLocation,
                            orderStoredAt: order.storedAt,
                          },
                        ).map((entry) => (
                          <Text key={entry.code} variant="caption" tone="muted">
                            · {formatPhysicalLocationLine(t, entry)}
                          </Text>
                        ))
                      : null}
                  </View>

                  {/* Kim yuvgan/qadoqlagan — nizoda birinchi so'raladigan
                      savol. Web jadvalidagi ustunlarning mobil ko'rinishi. */}
                  {workerLine(item.washers) ? (
                    <Text variant="caption" tone="muted">
                      {t('orderDetail.fields.washers')}: {workerLine(item.washers)}
                    </Text>
                  ) : null}
                  {order.fulfillmentMode !== 'on_site' &&
                  workerLine(item.packagers) ? (
                    <Text variant="caption" tone="muted">
                      {t('orderDetail.fields.packagers')}:{' '}
                      {workerLine(item.packagers)}
                    </Text>
                  ) : null}

                  {item.defectNote || (item.defectPhotos?.length ?? 0) > 0 ? (
                    <DefectGallery
                      photos={item.defectPhotos}
                      note={item.defectNote}
                    />
                  ) : null}
                  <View className="flex-row gap-2">
                    {role === 'company_admin' ? (
                      <Button
                        label={t('common.actions.details')}
                        variant="ghost"
                        size="sm"
                        onPress={() =>
                          router.push(`/orders/${order.id}/items/${item.id}`)
                        }
                      />
                    ) : null}
                    {item.evidenceUrl ? (
                      <Button
                        label={t('orderDetail.fields.evidenceView')}
                        icon={ImageIcon}
                        variant="ghost"
                        size="sm"
                        onPress={() => {
                          const url = mediaUrl(item.evidenceUrl);
                          if (url) void Linking.openURL(url);
                        }}
                      />
                    ) : null}
                    {/* Yopilgan buyurtmada tahrirlash yo'q — server ham
                        rad etadi («Yopilgan buyurtmani tahrirlab bo'lmaydi»). */}
                    {actions.editOrder ? (
                      <Button
                        label={t('common.actions.edit')}
                        icon={Settings2}
                        variant="ghost"
                        size="sm"
                        onPress={() => setActiveItem(item)}
                      />
                    ) : null}
                  </View>
                </View>
              </View>
            ))}
            {(order.items ?? []).length === 0 ? (
              <View className="p-4">
                <Text variant="body" tone="muted">
                  {t('orders.empty.title')}
                </Text>
              </View>
            ) : null}
            {actions.addItems ? (
              <View className="border-t border-divider p-3">
                <Button
                  label={t('orderDetail.addItems.title')}
                  icon={Plus}
                  variant="outline"
                  fullWidth
                  onPress={() => setAddItemsOpen(true)}
                />
              </View>
            ) : null}
          </Card>
        ) : null}

        {tab === 'history' ? (
          <Card padded={false}>
            <View className="px-4 pb-1 pt-4">
              <CardHeader
                title={t('orderDetail.sections.activity')}
                icon={History}
              />
            </View>
            <OrderActivityTimeline logs={order.activityLogs} />
          </Card>
        ) : null}
      </Screen>

      <StatusGlossarySheet
        visible={glossaryOpen}
        onClose={() => setGlossaryOpen(false)}
        variant={order.fulfillmentMode === 'on_site' ? 'on_site' : 'order'}
      />

      <OrderActionsSheet
        order={order}
        visible={actionsOpen}
        onClose={() => setActionsOpen(false)}
      />

      <OrderItemActionsSheet
        order={order}
        orderId={order.id}
        item={activeItem}
        visible={activeItem !== null}
        onClose={() => setActiveItem(null)}
      />

      <PickupLinesSheet
        visible={addItemsOpen}
        onClose={() => setAddItemsOpen(false)}
        loading={addItems.isPending}
        title={t('orderDetail.addItems.title')}
        onSubmit={(lines) =>
          addItems.mutate(lines, { onSuccess: () => setAddItemsOpen(false) })
        }
      />

      <Sheet
        visible={locationOpen}
        onClose={() => setLocationOpen(false)}
        title={t('orderDetail.intakeLocation.title')}
        subtitle={t('orderDetail.intakeLocation.description')}
      >
        <TextField
          label={t('tasks.intake.locationLabel')}
          placeholder={t('tasks.intake.locationPlaceholder')}
          value={locationDraft}
          onChangeText={setLocationDraft}
          maxLength={50}
        />
        <Button
          label={t('common.actions.save')}
          size="lg"
          fullWidth
          haptic="success"
          loading={updateIntakeLocation.isPending}
          onPress={() =>
            updateIntakeLocation.mutate(
              { orderId: order.id, intakeLocation: locationDraft.trim() },
              { onSuccess: () => setLocationOpen(false) },
            )
          }
        />
      </Sheet>

      <PaymentSheet
        visible={paymentOpen}
        onClose={() => setPaymentOpen(false)}
        amountDue={due}
        loading={completePayment.isPending}
        title={t('orderDetail.actions.closeOrder')}
        orderId={order.id}
        existingOnlinePayment={order.pendingOnlinePayment}
        customerPhone={order.customer?.phoneNumber}
        onSubmit={(payment) =>
          completePayment.mutate(payment, {
            onSuccess: () => setPaymentOpen(false),
          })
        }
      />

      <RefundSheet
        visible={refundTarget != null}
        onClose={() => setRefundTarget(null)}
        payment={refundTarget}
      />
    </>
  );
}
