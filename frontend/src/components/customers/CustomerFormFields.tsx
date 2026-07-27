import { useFormContext, useWatch } from 'react-hook-form';
import { FormInput, FormSelect, FormTextarea } from '@/components/forms';
import { CustomerPrimaryPhoneField } from '@/components/customers/CustomerPrimaryPhoneField';
import { CustomerLocationPicker } from '@/components/customers/CustomerLocationPicker';
import { CUSTOMER_SEGMENTS, CUSTOMER_SOURCES } from '@/modules/customers/constants';
import type { CreateCustomerFormData } from '@/modules/customers';
import { useTranslation } from '@/i18n';

interface CustomerFormFieldsProps {
  excludeCustomerId?: string;
}

export function CustomerFormFields({ excludeCustomerId }: CustomerFormFieldsProps) {
  const { t } = useTranslation();
  const form = useFormContext<CreateCustomerFormData>();
  const source = useWatch({ control: form.control, name: 'source' });
  const segment = useWatch({ control: form.control, name: 'segment' });

  return (
    <div className="space-y-4">
      <FormInput<CreateCustomerFormData>
        name="fullName"
        label={t('common.fields.fullName')}
      />
      <div className="grid gap-4 sm:grid-cols-2">
        <CustomerPrimaryPhoneField excludeCustomerId={excludeCustomerId} />
        <FormInput<CreateCustomerFormData>
          name="phoneNumber2"
          label={t('customers.fields.phone2')}
          phone
          hint={t('customers.fields.phone2Hint')}
        />
      </div>
      <FormTextarea<CreateCustomerFormData>
        name="address"
        label={t('common.fields.address')}
        placeholder={t('customers.fields.addressPlaceholder')}
        rows={2}
      />
      <CustomerLocationPicker<CreateCustomerFormData> />
      <FormSelect<CreateCustomerFormData>
        name="segment"
        label={t('customers.fields.segment')}
        hint={t(`customerSegment.${segment}Hint`)}
        options={CUSTOMER_SEGMENTS.map((value) => ({
          value,
          label: t(`customerSegment.${value}`),
        }))}
      />
      <FormSelect<CreateCustomerFormData>
        name="source"
        label={t('customers.fields.source')}
        options={CUSTOMER_SOURCES.map((value) => ({
          value,
          label: t(`customerSource.${value}`),
        }))}
      />
      {source === 'manual' ? (
        <FormInput<CreateCustomerFormData>
          name="sourceNote"
          label={t('customers.fields.sourceNote')}
          placeholder={t('customers.fields.sourceNoteManualPlaceholder')}
        />
      ) : source === 'referral' ? (
        <FormInput<CreateCustomerFormData>
          name="sourceNote"
          label={t('customers.fields.sourceNoteReferral')}
          placeholder={t('customers.fields.sourceNoteReferralPlaceholder')}
        />
      ) : null}
    </div>
  );
}
