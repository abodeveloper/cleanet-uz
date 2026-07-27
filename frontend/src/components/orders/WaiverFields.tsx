import { useFormContext } from 'react-hook-form';
import { FormInput, FormTextarea } from '@/components/forms';
import { useWaiverSettings } from '@/modules/companies';
import type { CompletePaymentFormData } from '@/modules/orders';
import { useTranslation } from '@/i18n';
import { formatMoney } from '@/lib/utils';

interface WaiverFieldsProps {
  /** To'lovdan keyingi qoldiq — kechish shundan oshmasligi kerak. */
  maxWaivable: number;
}

/**
 * Qayta ishlatiladigan "kechib yuborish" (write-off) bloki. To'lov formasi
 * ichida (react-hook-form konteksti) ishlaydi. Kechish yoqilgan va qoldiq
 * bo'lgandagina ko'rinadi; izoh faqat chegaradan katta summada so'raladi.
 */
export function WaiverFields({ maxWaivable }: WaiverFieldsProps) {
  const { t } = useTranslation();
  const settings = useWaiverSettings();
  const { watch } = useFormContext<CompletePaymentFormData>();

  if (!settings.enabled || maxWaivable <= 0.01) return null;

  const waive = Number(watch('waiveAmount')) || 0;
  const cap = Math.min(settings.maxAmount, maxWaivable);
  const showReason = waive > settings.commentThreshold + 0.01;
  const exceeds = waive > cap + 0.01;

  return (
    <div className="space-y-2 rounded-md border border-dashed border-border/70 p-3">
      <div>
        <p className="text-sm font-medium">{t('waiver.title')}</p>
        <p className="text-xs text-muted-foreground">
          {t('waiver.hint', { threshold: formatMoney(settings.commentThreshold) })}
        </p>
      </div>
      <FormInput<CompletePaymentFormData>
        name="waiveAmount"
        label={t('waiver.amountLabel')}
        money
      />
      {exceeds && (
        <p className="text-xs text-destructive">
          {t('waiver.exceeds', { max: formatMoney(cap) })}
        </p>
      )}
      {showReason && (
        <FormTextarea<CompletePaymentFormData>
          name="waiveReason"
          label={t('waiver.reasonLabel')}
          placeholder={t('waiver.reasonPlaceholder')}
        />
      )}
    </div>
  );
}
