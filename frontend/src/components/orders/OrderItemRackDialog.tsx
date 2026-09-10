import { useEffect } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { Controller, useForm } from 'react-hook-form';
import { FormDialog } from '@/components/forms';
import { RackPicker } from '@/components/orders/SlotPicker';
import {
  correctOrderItemRackSchema,
  useCorrectOrderItem,
  type CorrectOrderItemRackFormData,
  type OrderItem,
} from '@/modules/orders';
import { useTranslation } from '@/i18n';

interface OrderItemRackDialogProps {
  orderId: string;
  item: OrderItem;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function OrderItemRackDialog({
  orderId,
  item,
  open,
  onOpenChange,
}: OrderItemRackDialogProps) {
  const { t } = useTranslation();
  const correctItem = useCorrectOrderItem(orderId);

  const form = useForm<CorrectOrderItemRackFormData>({
    resolver: zodResolver(correctOrderItemRackSchema),
    defaultValues: { rackNumber: item.rackNumber ?? '' },
  });

  useEffect(() => {
    if (!open) return;
    form.reset({ rackNumber: item.rackNumber ?? '' });
  }, [open, item, form]);

  const onSubmit = async (data: CorrectOrderItemRackFormData) => {
    await correctItem.mutateAsync({
      itemId: item.id,
      rackNumber: data.rackNumber.trim(),
    });
    onOpenChange(false);
  };

  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title={t('orderDetail.correction.rackTitle', { shortId: item.shortId })}
      description={t('orderDetail.correction.rackDescription')}
      form={form}
      onSubmit={onSubmit}
      submitLabel={t('orderDetail.correction.submit')}
      loadingLabel={t('orderDetail.correction.submitting')}
      isSubmitting={correctItem.isPending}
      className="sm:max-w-md"
    >
      {/*
        Javon to'ri sozlangan bo'lsa tanlov, aks holda erkin matn —
        qaror `RackPicker` ichida, chunki u ikkala holatni ham biladi.
      */}
      <Controller
        control={form.control}
        name="rackNumber"
        render={({ field }) => (
          <div className="space-y-1.5">
            <p className="text-sm font-medium">{t('orderDetail.fields.rack')}</p>
            <RackPicker value={field.value} onChange={field.onChange} />
          </div>
        )}
      />
    </FormDialog>
  );
}
