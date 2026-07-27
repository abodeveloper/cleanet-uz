import { useEffect } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm, useWatch } from 'react-hook-form';
import { FormDialog, FormInput, FormTextarea } from '@/components/forms';
import {
  correctOrderItemSchema,
  useCorrectOrderItem,
  calculateItemArea,
  type CorrectOrderItemFormData,
  type OrderItem,
} from '@/modules/orders';
import { toNumberValue, formatMeasureValue } from '@/lib/number-format';
import { useTranslation } from '@/i18n';

interface OrderItemEditDialogProps {
  orderId: string;
  item: OrderItem;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function OrderItemEditDialog({
  orderId,
  item,
  open,
  onOpenChange,
}: OrderItemEditDialogProps) {
  const { t } = useTranslation();
  const correctItem = useCorrectOrderItem(orderId);
  const isSqMeter = item.service?.unitType === 'sq_meter';
  const isKg = item.service?.unitType === 'kg';

  const form = useForm<CorrectOrderItemFormData>({
    resolver: zodResolver(correctOrderItemSchema),
    defaultValues: {
      width: (isKg ? item.area : item.width) ?? '',
      length: item.length ?? '',
      quantity: String(item.quantity ?? 1),
      unitPrice: item.unitPrice ?? '',
      rackNumber: item.rackNumber ?? '',
      note: '',
    },
  });

  const width = useWatch({ control: form.control, name: 'width' });
  const length = useWatch({ control: form.control, name: 'length' });
  const calculatedArea = isSqMeter ? calculateItemArea(width, length) : null;

  useEffect(() => {
    if (!open) return;
    form.reset({
      width: (isKg ? item.area : item.width) ?? '',
      length: item.length ?? '',
      quantity: String(item.quantity ?? 1),
      unitPrice: item.unitPrice ?? '',
      rackNumber: item.rackNumber ?? '',
      note: '',
    });
  }, [open, item, form]);

  const onSubmit = async (data: CorrectOrderItemFormData) => {
    const payload: {
      width?: number;
      length?: number;
      area?: number;
      quantity?: number;
      unitPrice?: number;
      rackNumber?: string;
      note?: string;
    } = {};

    if (isSqMeter) {
      const widthValue = toNumberValue(data.width);
      const lengthValue = toNumberValue(data.length);
      const area = calculateItemArea(data.width, data.length);
      if (widthValue != null) payload.width = widthValue;
      if (lengthValue != null) payload.length = lengthValue;
      if (area != null) payload.area = area;
    } else if (isKg) {
      // kg xizmatda `width` maydoni vazn (kg) sifatida ishlatiladi → `area`.
      const weight = toNumberValue(data.width);
      if (weight != null) payload.area = weight;
    } else {
      const quantity = toNumberValue(data.quantity);
      if (quantity != null) payload.quantity = Math.max(1, Math.floor(quantity));
    }

    const unitPrice = toNumberValue(data.unitPrice);
    if (unitPrice != null) payload.unitPrice = unitPrice;

    if (data.rackNumber.trim()) {
      payload.rackNumber = data.rackNumber.trim();
    } else if (item.rackNumber) {
      payload.rackNumber = '';
    }

    if (data.note.trim()) {
      payload.note = data.note.trim();
    }

    await correctItem.mutateAsync({ itemId: item.id, ...payload });
    onOpenChange(false);
  };

  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title={t('orderDetail.correction.itemTitle', { shortId: item.shortId })}
      description={t('orderDetail.correction.itemDescription')}
      form={form}
      onSubmit={onSubmit}
      submitLabel={t('orderDetail.correction.submit')}
      loadingLabel={t('orderDetail.correction.submitting')}
      isSubmitting={correctItem.isPending}
    >
      {isSqMeter ? (
        <>
          <div className="grid grid-cols-2 gap-3">
            <FormInput
              name="width"
              label={t('createOrder.fields.width')}
              money
            />
            <FormInput
              name="length"
              label={t('createOrder.fields.length')}
              money
            />
          </div>
          <p className="rounded-md border bg-muted/40 px-3 py-2 text-sm">
            <span className="text-muted-foreground">{t('createOrder.item.area')}: </span>
            <span className="font-medium">
              {calculatedArea != null
                ? t('orderDetail.correction.calculatedArea', {
                    area: formatMeasureValue(calculatedArea),
                  })
                : '—'}
            </span>
          </p>
        </>
      ) : isKg ? (
        <FormInput
          name="width"
          label={t('createOrder.fields.weight')}
          money
        />
      ) : (
        <FormInput
          name="quantity"
          label={t('createOrder.fields.quantity')}
          money
        />
      )}
      <FormInput
        name="unitPrice"
        label={t('orderDetail.fields.unitPrice')}
        money
      />
      <FormInput
        name="rackNumber"
        label={t('orderDetail.fields.rack')}
      />
      <FormTextarea
        name="note"
        label={t('orderDetail.correction.reason')}
        placeholder={t('orderDetail.correction.reasonPlaceholder')}
      />
    </FormDialog>
  );
}
