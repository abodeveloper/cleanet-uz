import { useFormContext, useWatch } from 'react-hook-form';
import { FormInput, FormSelect, FormTextarea } from '@/components/forms';
import { CustomerLocationPicker } from '@/components/customers/CustomerLocationPicker';
import { CUSTOMER_SEGMENTS, CUSTOMER_SOURCES } from '@/modules/customers/constants';
import type { OperatorCallFormData } from '@/modules/follow-ups';
import { formatPhoneOrDash } from '@/lib/phone';
import { useTranslation } from '@/i18n';

export function OperatorCallNewCustomerFields() {
  const { t } = useTranslation();
  const form = useFormContext<OperatorCallFormData>();
  const source = useWatch({ control: form.control, name: 'source' });
  const segment = useWatch({ control: form.control, name: 'segment' });
  const lookupPhone = useWatch({ control: form.control, name: 'lookupPhone' });

  return (
    <div className="space-y-4">
      <div>
        <p className="mb-1 text-sm font-medium">{t('common.fields.phone')}</p>
        <p className="text-sm text-muted-foreground">{formatPhoneOrDash(lookupPhone)}</p>
      </div>
      <FormInput<OperatorCallFormData>
        name="fullName"
        label={t('common.fields.fullName')}
      />
      <FormInput<OperatorCallFormData>
        name="phoneNumber2"
        label={t('customers.fields.phone2')}
        phone
        hint={t('customers.fields.phone2Hint')}
      />
      <FormTextarea<OperatorCallFormData>
        name="address"
        label={t('common.fields.address')}
        placeholder={t('customers.fields.addressPlaceholder')}
        rows={2}
      />
      <CustomerLocationPicker<OperatorCallFormData> />
      <FormSelect<OperatorCallFormData>
        name="segment"
        label={t('customers.fields.segment')}
        hint={t(`customerSegment.${segment}Hint`)}
        options={CUSTOMER_SEGMENTS.map((value) => ({
          value,
          label: t(`customerSegment.${value}`),
        }))}
      />
      <FormSelect<OperatorCallFormData>
        name="source"
        label={t('customers.fields.source')}
        options={CUSTOMER_SOURCES.map((value) => ({
          value,
          label: t(`customerSource.${value}`),
        }))}
      />
      {source === 'manual' ? (
        <FormInput<OperatorCallFormData>
          name="sourceNote"
          label={t('customers.fields.sourceNote')}
          placeholder={t('customers.fields.sourceNoteManualPlaceholder')}
        />
      ) : source === 'referral' ? (
        <FormInput<OperatorCallFormData>
          name="sourceNote"
          label={t('customers.fields.sourceNoteReferral')}
          placeholder={t('customers.fields.sourceNoteReferralPlaceholder')}
        />
      ) : null}
    </div>
  );
}
