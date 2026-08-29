import { useEffect, useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { FormDialog, FormTextarea } from '@/components/forms';
import { MultiImageUpload } from '@/components/common';
import {
  correctOrderItemDefectSchema,
  useCorrectOrderItem,
  type CorrectOrderItemDefectFormData,
  type OrderItem,
} from '@/modules/orders';
import { useTranslation } from '@/i18n';
import { Label } from '@/components/ui/label';

interface OrderItemDefectDialogProps {
  orderId: string;
  item: OrderItem;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function OrderItemDefectDialog({
  orderId,
  item,
  open,
  onOpenChange,
}: OrderItemDefectDialogProps) {
  const { t } = useTranslation();
  const correctItem = useCorrectOrderItem(orderId);
  const [defectPhotos, setDefectPhotos] = useState<string[]>(
    item.defectPhotos ?? [],
  );

  const form = useForm<CorrectOrderItemDefectFormData>({
    resolver: zodResolver(correctOrderItemDefectSchema),
    defaultValues: {
      defectNote: item.defectNote ?? '',
      defectPhotos: item.defectPhotos ?? [],
    },
  });

  useEffect(() => {
    if (!open) return;
    const photos = item.defectPhotos ?? [];
    setDefectPhotos(photos);
    form.reset({
      defectNote: item.defectNote ?? '',
      defectPhotos: photos,
    });
  }, [open, item, form]);

  useEffect(() => {
    form.setValue('defectPhotos', defectPhotos, { shouldDirty: true });
  }, [defectPhotos, form]);

  const onSubmit = async (data: CorrectOrderItemDefectFormData) => {
    await correctItem.mutateAsync({
      itemId: item.id,
      defectNote: data.defectNote.trim(),
      defectPhotos,
    });
    onOpenChange(false);
  };

  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title={t('orderDetail.correction.defectEditTitle', {
        shortId: item.shortId,
      })}
      description={t('orderDetail.correction.defectEditDescription')}
      form={form}
      onSubmit={onSubmit}
      submitLabel={t('orderDetail.correction.submit')}
      loadingLabel={t('orderDetail.correction.submitting')}
      isSubmitting={correctItem.isPending}
    >
      <div className="space-y-1.5">
        <Label className="text-sm font-medium">
          {t('orderDetail.correction.defectPhotos')}
        </Label>
        <MultiImageUpload value={defectPhotos} onChange={setDefectPhotos} />
        <p className="text-xs text-muted-foreground">
          {t('orderDetail.correction.defectPhotoHint')}
        </p>
      </div>
      <FormTextarea
        name="defectNote"
        label={t('orderDetail.evidenceDialog.note')}
        placeholder={t('orderDetail.correction.defectNotePlaceholder')}
      />
    </FormDialog>
  );
}
