import { ruleRowsFromOrder } from '@/modules/orders/lib/discount-form';
import { useEffect } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm, useWatch } from 'react-hook-form';
import { FormDialog, FormInput, FormSelect, FormTextarea } from '@/components/forms';
import {
  updateOrderAdminSchema,
  useUpdateOrderAdmin,
  type OrderDetail,
  type UpdateOrderAdminFormData,
  type UpdateOrderAdminPayload,
} from '@/modules/orders';
import type { OrderFormService } from '@/modules/orders/types/order.types';
import { hasOrderPercentOrAmountDiscount, hasServicePriceOverrides, resolveOrderDiscountInputs } from '@/lib/order-discount';
import { toDatetimeLocalValue } from '@/lib/format-date';
import { OrderDiscountSection } from '@/pages/orders/OrderDiscountSection';
import { OrderAddonsPicker } from '@/components/orders/OrderAddonsPicker';
import { ExpectedItemsPicker } from '@/components/orders/form/ExpectedItemsPicker';
import { addonGroups } from '@/modules/services';
import { OrderPromoCodeBox } from '@/components/orders/OrderPromoCodeBox';
import { useTranslation } from '@/i18n';
import { InfoCallout } from '@/components/common';
import { useOrderFormData } from '@/modules/orders';
import { isPromiseDayOff } from '@/modules/orders/utils/promise-preview';
import { TimeWindowField } from '@/components/orders/TimeWindowField';
import {
  orderTimeWindow,
  timeWindowDraftError,
  timeWindowDraftOf,
} from '@/modules/orders/utils/time-window';

export type OrderAdminEditSection = 'schedule' | 'pickup' | 'notes' | 'discount' | 'addons' | 'expected';

function orderToAdminDefaults(order: OrderDetail): UpdateOrderAdminFormData {
  const { percent, amount } = resolveOrderDiscountInputs(order);
  const ruleRows = ruleRowsFromOrder(order);
  const servicePriceOverrides = ruleRows.length
    ? ruleRows
    : [{ serviceId: '', unitPrice: '', minQuantity: '' }];

  return {
    notes: order.notes ?? '',
    driverNote:
      order.fulfillmentMode === 'on_site'
        ? (order.onSiteNote ?? order.driverNote ?? '')
        : (order.driverNote ?? ''),
    deliveryNotes: order.deliveryNotes ?? '',
    orderType: order.orderType === 'express' ? 'express' : 'standard',
    promisedAt: toDatetimeLocalValue(order.promisedAt),
    onSiteScheduledAt: toDatetimeLocalValue(order.onSiteScheduledAt),
    pickupWindow: timeWindowDraftOf(orderTimeWindow(order, 'pickup')),
    discountEnabled: hasOrderPercentOrAmountDiscount(order),
    servicePriceEnabled: hasServicePriceOverrides(order),
    discountPercent: percent > 0 ? String(percent) : '',
    discountAmount: amount > 0 ? String(amount) : '',
    servicePriceOverrides,
    expectedItems: order.expectedItems ?? [],
    serviceAddons: (order.serviceAddons ?? []).map(({ serviceId, addonId }) => ({ serviceId, addonId })),
  };
}

function payloadForSection(
  section: OrderAdminEditSection,
  data: UpdateOrderAdminFormData,
  isOnSite: boolean,
): UpdateOrderAdminPayload {
  if (section === 'schedule') {
    // Joyida yuvishda tur ham, mustaqil va'da sanasi ham yo'q — server
    // ularni rad etadi. Tahrir qilinadigan yagona vaqt — tashrif.
    return isOnSite
      ? { onSiteScheduledAt: data.onSiteScheduledAt }
      : {
          orderType: data.orderType,
          promisedAt: data.promisedAt,
        };
  }
  if (section === 'pickup') return { pickupWindow: data.pickupWindow };
  if (section === 'addons') return { serviceAddons: data.serviceAddons ?? [] };
  if (section === 'expected') return { expectedItems: data.expectedItems ?? [] };
  if (section === 'notes') {
    return {
      notes: data.notes,
      driverNote: data.driverNote,
      deliveryNotes: data.deliveryNotes,
    };
  }
  return {
    discountEnabled: data.discountEnabled,
    servicePriceEnabled: data.servicePriceEnabled,
    discountPercent: data.discountPercent,
    discountAmount: data.discountAmount,
    servicePriceOverrides: data.servicePriceOverrides,
  };
}

interface OrderAdminEditDialogProps {
  order: OrderDetail;
  services: OrderFormService[];
  section: OrderAdminEditSection | null;
  onOpenChange: (open: boolean) => void;
}

export function OrderAdminEditDialog({
  order,
  services,
  section,
  onOpenChange,
}: OrderAdminEditDialogProps) {
  const { t } = useTranslation();
  const updateOrder = useUpdateOrderAdmin(order.id);
  const open = section !== null;

  const form = useForm<UpdateOrderAdminFormData>({
    resolver:
      section === 'discount' ? zodResolver(updateOrderAdminSchema) : undefined,
    defaultValues: orderToAdminDefaults(order),
  });

  useEffect(() => {
    if (!open) return;
    form.reset(orderToAdminDefaults(order));
  }, [open, order, form]);

  const orderType = useWatch({ control: form.control, name: 'orderType' });
  const pickupWindow = useWatch({ control: form.control, name: 'pickupWindow' });
  const serviceAddons = useWatch({ control: form.control, name: 'serviceAddons' });
  const expectedItems = useWatch({ control: form.control, name: 'expectedItems' });
  const isOnSite = order.fulfillmentMode === 'on_site';
  const promisedAtValue = useWatch({ control: form.control, name: 'promisedAt' });
  const { data: orderFormData } = useOrderFormData();
  // Taqiq emas — mijoz bilan bayram kuniga ham kelishish mumkin.
  const promiseDayOff =
    section === 'schedule' &&
    !isOnSite &&
    Boolean(promisedAtValue) &&
    promisedAtValue !== toDatetimeLocalValue(order.promisedAt) &&
    isPromiseDayOff(promisedAtValue, orderFormData?.promiseRules);

  const onSubmit = async (data: UpdateOrderAdminFormData) => {
    if (!section) return;
    if (section === 'pickup' && data.pickupWindow && timeWindowDraftError(data.pickupWindow)) {
      return;
    }
    await updateOrder.mutateAsync(payloadForSection(section, data, isOnSite));
    onOpenChange(false);
  };

  const title =
    section === 'schedule'
      ? t('orderDetail.correction.scheduleTitle')
      : section === 'pickup'
        ? t('timeWindow.editPickupTitle')
        : section === 'notes'
        ? t('orderDetail.correction.notesTitle')
        : section === 'expected'
        ? t('expectedItems.label')
        : section === 'addons'
        ? t('serviceAddons.title')
        : t('orderDetail.correction.discountTitle');
  const description =
    section === 'schedule'
      ? t('orderDetail.correction.scheduleDescription')
      : section === 'pickup'
        ? t('timeWindow.editPickupDescription')
        : section === 'notes'
        ? t('orderDetail.correction.notesDescription')
        : section === 'expected'
        ? t('expectedItems.editHint')
        : section === 'addons'
        ? t('serviceAddons.editHint')
        : t('orderDetail.correction.discountDescription');

  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title={title}
      description={description}
      form={form}
      onSubmit={onSubmit}
      submitLabel={t('orderDetail.correction.submit')}
      loadingLabel={t('orderDetail.correction.submitting')}
      isSubmitting={updateOrder.isPending}
      className="sm:max-w-lg"
    >
      {section === 'schedule' && isOnSite ? (
        <FormInput
          name="onSiteScheduledAt"
          type="datetime-local"
          label={t('createOrder.fields.onSiteScheduledAt')}
          hint={t('createOrder.fields.onSiteScheduledAtHint')}
        />
      ) : null}

      {section === 'pickup' ? (
        <TimeWindowField
          value={pickupWindow ?? null}
          onChange={(value) =>
            form.setValue('pickupWindow', value, { shouldDirty: true })
          }
        />
      ) : null}

      {section === 'schedule' && !isOnSite ? (
        <>
          <FormSelect
            name="orderType"
            label={t('createOrder.fields.orderType')}
            options={[
              { value: 'standard', label: t('orderType.standard') },
              { value: 'express', label: t('orderType.express') },
            ]}
          />
          <p className="-mt-2 text-sm text-muted-foreground">
            {t(
              orderType === 'express'
                ? 'createOrder.fields.orderTypeExpressDescription'
                : 'createOrder.fields.orderTypeStandardDescription',
            )}
          </p>
          <FormInput
            name="promisedAt"
            type="datetime-local"
            label={t('createOrder.fields.promisedAt')}
            hint={t(
              order.promiseManual
                ? 'createOrder.fields.promisedAtManualHint'
                : 'createOrder.fields.promisedAtAutoHint',
            )}
          />
          {promiseDayOff ? (
            <InfoCallout tone="warning">
              {t('createOrder.fields.promisedAtDayOff')}
            </InfoCallout>
          ) : null}
        </>
      ) : null}

      {section === 'notes' ? (
        <>
          <FormTextarea
            name="notes"
            label={t('createOrder.fields.notes')}
            placeholder={t('createOrder.fields.notesPlaceholder')}
          />
          <FormTextarea
            name="driverNote"
            label={
              order.fulfillmentMode === 'on_site'
                ? t('createOrder.fields.onSiteNote')
                : t('createOrder.fields.driverNote')
            }
            placeholder={
              order.fulfillmentMode === 'on_site'
                ? t('createOrder.fields.onSiteNotePlaceholder')
                : t('createOrder.fields.driverNotePlaceholder')
            }
          />
          {order.fulfillmentMode !== 'on_site' ? (
            <FormTextarea
              name="deliveryNotes"
              label={t('orderDetail.deliveryDialog.notesLabel')}
              placeholder={t('tasks.operator.deliveryNotes')}
            />
          ) : null}
        </>
      ) : null}

      {section === 'expected' ? (
        <ExpectedItemsPicker
          services={services}
          value={expectedItems ?? []}
          onChange={(value) => form.setValue('expectedItems', value, { shouldDirty: true })}
        />
      ) : null}

      {section === 'addons' ? (
        <OrderAddonsPicker
          groups={addonGroups(services, order.serviceAddons)}
          value={serviceAddons ?? []}
          onChange={(value) => form.setValue('serviceAddons', value, { shouldDirty: true })}
        />
      ) : null}

      {section === 'discount' ? (
        <>
          <OrderPromoCodeBox order={order} />
          <OrderDiscountSection services={services} />
        </>
      ) : null}
    </FormDialog>
  );
}
