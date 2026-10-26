import { useFormContext, useWatch } from 'react-hook-form';
import { Phone } from 'lucide-react';
import { FormInput, FormSelect } from '@/components/forms';
import { AddressAutocompleteField } from '@/components/customers/AddressAutocompleteField';
import { CustomerLocationPicker } from '@/components/customers/CustomerLocationPicker';
import {
  buildCustomerSegmentOptions,
  CUSTOMER_SOURCES,
} from '@/modules/customers';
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
      <div className="inline-flex items-center gap-2 rounded-lg border border-primary/25 bg-card px-3 py-2 text-sm dark:border-primary/35 dark:bg-transparent">
        <Phone className="size-3.5 shrink-0 text-primary" />
        <span className="font-medium tabular-nums text-foreground">
          {formatPhoneOrDash(lookupPhone)}
        </span>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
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
      </div>

      <AddressAutocompleteField<OperatorCallFormData>
        label={t('common.fields.address')}
        placeholder={t('customers.fields.addressPlaceholder')}
      />
      <FormInput<OperatorCallFormData>
        name="addressDetails"
        label={t('customers.fields.addressDetails')}
        placeholder={t('customers.fields.addressDetailsPlaceholder')}
        hint={t('customers.fields.addressDetailsHint')}
      />
      <CustomerLocationPicker<OperatorCallFormData> collapsible />

      <div className="grid gap-4 sm:grid-cols-2">
        <FormSelect<OperatorCallFormData>
          name="segment"
          label={t('customers.fields.segment')}
          hint={t(`customerSegment.${segment}Hint`)}
          options={buildCustomerSegmentOptions(t)}
        />
        <FormSelect<OperatorCallFormData>
          name="source"
          label={t('customers.fields.source')}
          options={CUSTOMER_SOURCES.map((value) => ({
            value,
            label: t(`customerSource.${value}`),
          }))}
        />
      </div>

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
