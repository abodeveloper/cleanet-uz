import { useEffect } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { FormDialog, FormSelect, FormTextarea } from '@/components/forms';
import {
  updateOrderAdminSchema,
  useUpdateOrderAdmin,
  type OrderDetail,
  type UpdateOrderAdminFormData,
} from '@/modules/orders';
import type { OrderFormService } from '@/modules/orders/types/order.types';
import { hasOrderDiscountEnabled, resolveOrderDiscountInputs } from '@/lib/order-discount';
import { OrderDiscountSection } from '@/pages/orders/OrderDiscountSection';
import { useTranslation } from '@/i18n';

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
    discountEnabled: hasOrderDiscountEnabled(order),
    discountPercent: percent > 0 ? String(percent) : '',
    discountAmount: amount > 0 ? String(amount) : '',
    servicePriceOverrides,
  };
}

interface OrderAdminEditDialogProps {
  order: OrderDetail;
  services: OrderFormService[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function OrderAdminEditDialog({
  order,
  services,
  open,
  onOpenChange,
}: OrderAdminEditDialogProps) {
  const { t } = useTranslation();
  const updateOrder = useUpdateOrderAdmin(order.id);

  const form = useForm<UpdateOrderAdminFormData>({
    resolver: zodResolver(updateOrderAdminSchema),
    defaultValues: orderToAdminDefaults(order),
  });

  useEffect(() => {
    if (!open) return;
    form.reset(orderToAdminDefaults(order));
  }, [open, order, form]);

  const onSubmit = async (data: UpdateOrderAdminFormData) => {
    await updateOrder.mutateAsync(data);
    onOpenChange(false);
  };

  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title={t('orderDetail.correction.orderTitle')}
      description={t('orderDetail.correction.orderDescription')}
      form={form}
      onSubmit={onSubmit}
      submitLabel={t('orderDetail.correction.submit')}
      loadingLabel={t('orderDetail.correction.submitting')}
      isSubmitting={updateOrder.isPending}
      className="sm:max-w-lg"
    >
      <FormSelect
        name="priority"
        label={t('createOrder.fields.priority')}
        options={[
          { value: 'normal', label: t('orderPriority.normal') },
          { value: 'express', label: t('orderPriority.express') },
        ]}
      />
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
      <OrderDiscountSection services={services} />
    </FormDialog>
  );
}
