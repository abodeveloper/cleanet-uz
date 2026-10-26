import { useFormContext, useWatch } from 'react-hook-form';
import { FormInput, FormSelect } from '@/components/forms';
import { AddressAutocompleteField } from '@/components/customers/AddressAutocompleteField';
import { CustomerPrimaryPhoneField } from '@/components/customers/CustomerPrimaryPhoneField';
import { CustomerLocationPicker } from '@/components/customers/CustomerLocationPicker';
import {
  buildCustomerSegmentOptions,
  CUSTOMER_SOURCES,
} from '@/modules/customers';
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
      <AddressAutocompleteField<CreateCustomerFormData>
        label={t('common.fields.address')}
        placeholder={t('customers.fields.addressPlaceholder')}
      />
      <FormInput<CreateCustomerFormData>
        name="addressDetails"
        label={t('customers.fields.addressDetails')}
        placeholder={t('customers.fields.addressDetailsPlaceholder')}
        hint={t('customers.fields.addressDetailsHint')}
      />
      <CustomerLocationPicker<CreateCustomerFormData> collapsible />
      <FormSelect<CreateCustomerFormData>
        name="segment"
        label={t('customers.fields.segment')}
        hint={t(`customerSegment.${segment}Hint`)}
        options={buildCustomerSegmentOptions(t)}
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
