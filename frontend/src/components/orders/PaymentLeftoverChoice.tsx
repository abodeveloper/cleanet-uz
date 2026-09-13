import { useEffect, type ComponentProps } from 'react';
import { useFormContext, useFormState } from 'react-hook-form';
import { LeftoverWaiveFields } from '@/components/payments/LeftoverWaiveFields';
import type { CompletePaymentFormData } from '@/modules/orders';
import { useWaiverSettings } from '@/modules/companies';
import { orderWaiveNeedsManualType } from '@/modules/payments/utils/waive-type-required';
import { useTranslation } from '@/i18n';

export type { LeftoverWaiveFieldsProps as PaymentLeftoverChoiceProps } from '@/components/payments/LeftoverWaiveFields';

/** @deprecated Nom saqlangan — ichida LeftoverWaiveFields ishlatiladi. */
export function PaymentLeftoverChoice(
  props: ComponentProps<typeof LeftoverWaiveFields>,
) {
  return <LeftoverWaiveFields variant="order" {...props} />;
}

export function PaymentLeftoverChoiceForm({
  leftover,
  disabled,
}: {
  leftover: number;
  disabled?: boolean;
}) {
  const { t } = useTranslation();
  const { autoLimit } = useWaiverSettings();
  const { setValue, watch, control } = useFormContext<CompletePaymentFormData>();
  const { errors, submitCount } = useFormState({ control });
  const waiveAmount = watch('waiveAmount') ?? '';
  const waiveType = watch('waiveType');
  const waiveReason = watch('waiveReason') ?? '';
  const waiveCap = leftover;
  const showValidation = submitCount > 0;
  const numWaive = Number(waiveAmount) || 0;
  const needsManualType = orderWaiveNeedsManualType(numWaive, autoLimit);

  const typeError =
    showValidation && needsManualType && !waiveType
      ? (errors.waiveType?.message as string | undefined) ??
        t('waiver.typeRequired')
      : undefined;

  const reasonError =
    showValidation &&
    numWaive > 0.01 &&
    waiveType === 'other' &&
    !waiveReason.trim()
      ? (errors.waiveReason?.message as string | undefined) ??
        t('waiver.reasonRequired')
      : undefined;

  useEffect(() => {
    if (leftover <= 0.01) {
      if ((Number(waiveAmount) || 0) > 0.01) {
        setValue('waiveAmount', '', { shouldValidate: true });
        setValue('waiveReason', '', { shouldValidate: true });
        setValue('waiveType', undefined, { shouldValidate: true });
      }
      return;
    }
    const current = Number(waiveAmount) || 0;
    if (current > waiveCap + 0.01) {
      setValue('waiveAmount', String(waiveCap), { shouldValidate: true });
    }
  }, [leftover, waiveCap, waiveAmount, setValue]);

  // Limit ichida tizim `threshold` qo'yadi — eski qo'lda tanlovni tozalaymiz.
  useEffect(() => {
    if (!needsManualType && (waiveType || waiveReason.trim())) {
      setValue('waiveType', undefined, { shouldValidate: true });
      setValue('waiveReason', '', { shouldValidate: true });
    }
  }, [needsManualType, waiveType, waiveReason, setValue]);

  useEffect(() => {
    const waive = Math.min(Number(waiveAmount) || 0, waiveCap);
    const debt = Math.max(0, leftover - waive);
    if (debt <= 0.01) {
      setValue('debtDueAt', '');
    }
  }, [leftover, waiveAmount, waiveCap, setValue]);

  return (
    <LeftoverWaiveFields
      variant="order"
      leftover={leftover}
      waiveAmount={waiveAmount}
      onWaiveAmountChange={(value) =>
        setValue('waiveAmount', value, { shouldValidate: true })
      }
      debtDueAt={watch('debtDueAt') ?? ''}
      onDebtDueAtChange={(value) => setValue('debtDueAt', value)}
      waiveReason={waiveReason}
      onWaiveReasonChange={(value) =>
        setValue('waiveReason', value, { shouldValidate: true })
      }
      waiveType={waiveType ?? ''}
      onWaiveTypeChange={(value) => {
        setValue('waiveType', value, { shouldValidate: true });
        if (value !== 'other') {
          setValue('waiveReason', '', { shouldValidate: true });
        }
      }}
      disabled={disabled}
      typeError={typeError}
      reasonError={reasonError}
    />
  );
}
