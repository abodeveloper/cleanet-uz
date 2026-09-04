import { useEffect } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { FormDialog, FormTextarea } from '@/components/forms';
import {
  setOrderUrgentSchema,
  useSetOrderUrgent,
  type SetOrderUrgentFormData,
} from '@/modules/orders';
import { useTranslation } from '@/i18n';

/**
 * Buyurtmani shoshilinchga olish / shoshilinchdan chiqarish.
 *
 * Turni (standart/tezkor) o'zgartirmaydi va mijozga berilgan va'daga
 * tegmaydi — faqat navbatdagi o'rnini. Shuning uchun «Buyurtma ma'lumotlari»
 * tahriridan alohida dialog: qaror ham, ruxsat ham boshqa
 * (`order_mark_urgent`).
 *
 * Shoshilinchga olishda sabab MAJBURIY — jurnalda «nima uchun» qolishi kerak.
 */
export function OrderUrgentDialog({
  orderId,
  open,
  onOpenChange,
  makeUrgent,
}: {
  orderId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** true — shoshilinchga olish, false — bayroqni olib tashlash. */
  makeUrgent: boolean;
}) {
  const { t } = useTranslation();
  const setUrgent = useSetOrderUrgent(orderId);

  const form = useForm<SetOrderUrgentFormData>({
    resolver: zodResolver(setOrderUrgentSchema),
    defaultValues: { isUrgent: makeUrgent, reason: '' },
  });

  useEffect(() => {
    if (open) form.reset({ isUrgent: makeUrgent, reason: '' });
  }, [open, makeUrgent, form]);

  const onSubmit = async (data: SetOrderUrgentFormData) => {
    await setUrgent.mutateAsync(data);
    onOpenChange(false);
  };

  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title={t(
        makeUrgent
          ? 'orderDetail.urgent.markTitle'
          : 'orderDetail.urgent.clearTitle',
      )}
      description={t(
        makeUrgent
          ? 'orderDetail.urgent.markDescription'
          : 'orderDetail.urgent.clearDescription',
      )}
      form={form}
      onSubmit={onSubmit}
      submitLabel={t(
        makeUrgent
          ? 'orderDetail.urgent.markSubmit'
          : 'orderDetail.urgent.clearSubmit',
      )}
      loadingLabel={t('orderDetail.correction.submitting')}
      isSubmitting={setUrgent.isPending}
      className="sm:max-w-md"
    >
      <FormTextarea
        name="reason"
        label={t('createOrder.fields.urgentReason')}
        placeholder={t('createOrder.fields.urgentReasonPlaceholder')}
        hint={t(
          makeUrgent
            ? 'createOrder.fields.urgentReasonHint'
            : 'orderDetail.urgent.clearReasonHint',
        )}
      />
    </FormDialog>
  );
}
