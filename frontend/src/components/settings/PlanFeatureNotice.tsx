import { InfoCallout } from '@/components/common';
import { useTranslation } from '@/i18n';
import { notInPlan, useMyEntitlements, type CompanyFeature } from '@/modules/entitlements';

/**
 * Rahbar sozlama tabida: shu tabdagi funksiya TARIFDA YO'Q. Server baribir rad
 * etadi (`FEATURE_NOT_IN_PLAN`), lekin rahbar sababni xato xabaridan emas,
 * tab ochilganda bilsin. Faqat `plan` sababi — obuna, Cleanet o'chirgani va
 * ulanmagani har tabning o'z yozuvida aytiladi (ikki marta gapirilmasin).
 */
export function PlanFeatureNotice({
  features,
  className,
}: {
  features: readonly CompanyFeature[];
  className?: string;
}) {
  const { t } = useTranslation();
  const { data } = useMyEntitlements();
  const missing = notInPlan(data, features);
  if (missing.length === 0) return null;
  return (
    <InfoCallout tone="warning" title={t('entitlements.owner.title')} className={className}>
      {t('entitlements.owner.body', {
        features: missing.map((f) => `«${t(`entitlements.features.${f}`)}»`).join(', '),
      })}
    </InfoCallout>
  );
}
