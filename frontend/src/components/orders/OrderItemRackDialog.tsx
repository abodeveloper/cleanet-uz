import { useEffect } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { FormDialog, FormInput } from '@/components/forms';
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
      <FormInput
        name="rackNumber"
        label={t('orderDetail.fields.rack')}
        placeholder={t('itemWorkflow.rackPlaceholder')}
      />
    </FormDialog>
  );
}
