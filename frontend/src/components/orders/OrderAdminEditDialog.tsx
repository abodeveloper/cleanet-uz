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
import { hasOrderDiscountEnabled, resolveOrderDiscountInputs } from '@/lib/order-discount';
import { toDatetimeLocalValue } from '@/lib/format-date';
import { OrderDiscountSection } from '@/pages/orders/OrderDiscountSection';
import { useTranslation } from '@/i18n';

export type OrderAdminEditSection = 'schedule' | 'notes' | 'discount';

function orderToAdminDefaults(order: OrderDetail): UpdateOrderAdminFormData {
  const { percent, amount } = resolveOrderDiscountInputs(order);
  const servicePriceOverrides =
    order.servicePriceOverrides?.length
      ? order.servicePriceOverrides.map((row) => ({
          serviceId: row.serviceId,
          unitPrice: row.unitPrice,
        }))
      : [{ serviceId: '', unitPrice: '' }];

  return {
    notes: order.notes ?? '',
    driverNote:
      order.fulfillmentMode === 'on_site'
        ? (order.onSiteNote ?? order.driverNote ?? '')
        : (order.driverNote ?? ''),
    deliveryNotes: order.deliveryNotes ?? '',
    priority: order.priority === 'express' ? 'express' : 'normal',
    priorityReason: order.priorityReason ?? '',
    promisedAt: toDatetimeLocalValue(order.promisedAt),
    discountEnabled: hasOrderDiscountEnabled(order),
    discountPercent: percent > 0 ? String(percent) : '',
    discountAmount: amount > 0 ? String(amount) : '',
    servicePriceOverrides,
  };
}

function payloadForSection(
  section: OrderAdminEditSection,
  data: UpdateOrderAdminFormData,
): UpdateOrderAdminPayload {
  if (section === 'schedule') {
    return {
      priority: data.priority,
      priorityReason: data.priorityReason,
      promisedAt: data.promisedAt,
    };
  }
  if (section === 'notes') {
    return {
      notes: data.notes,
      driverNote: data.driverNote,
      deliveryNotes: data.deliveryNotes,
    };
  }
  return {
    discountEnabled: data.discountEnabled,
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

  const priority = useWatch({ control: form.control, name: 'priority' });

  const onSubmit = async (data: UpdateOrderAdminFormData) => {
    if (!section) return;
    await updateOrder.mutateAsync(payloadForSection(section, data));
    onOpenChange(false);
  };

  const title =
    section === 'schedule'
      ? t('orderDetail.correction.scheduleTitle')
      : section === 'notes'
        ? t('orderDetail.correction.notesTitle')
        : t('orderDetail.correction.discountTitle');
  const description =
    section === 'schedule'
      ? t('orderDetail.correction.scheduleDescription')
      : section === 'notes'
        ? t('orderDetail.correction.notesDescription')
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
      {section === 'schedule' ? (
        <>
          <FormSelect
            name="priority"
            label={t('createOrder.fields.priority')}
            options={[
              { value: 'normal', label: t('orderPriority.normal') },
              { value: 'express', label: t('orderPriority.express') },
            ]}
          />
          {priority === 'express' ? (
            <FormTextarea
              name="priorityReason"
              label={t('createOrder.fields.priorityReason')}
              placeholder={t('createOrder.fields.priorityReasonPlaceholder')}
              hint={t('createOrder.fields.priorityReasonHint')}
            />
          ) : null}
          <FormInput
            name="promisedAt"
            type="datetime-local"
            label={t('createOrder.fields.promisedAt')}
            hint={t('createOrder.fields.promisedAtHint')}
          />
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

      {section === 'discount' ? <OrderDiscountSection services={services} /> : null}
    </FormDialog>
  );
}
