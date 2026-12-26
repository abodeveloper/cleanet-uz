import { useFormContext, useWatch } from 'react-hook-form';
import { FormInput, FormSelect } from '@/components/forms';
import { CustomerPrimaryPhoneField } from '@/components/customers/CustomerPrimaryPhoneField';
import { OrderAddressBlock } from '@/components/orders/address/OrderAddressBlock';
import {
  buildCustomerSegmentOptions,
  CUSTOMER_SOURCES,
} from '@/modules/customers';
import type { CreateCustomerFormData } from '@/modules/customers';
import { useTranslation } from '@/i18n';

interface CustomerFormFieldsProps {
  excludeCustomerId?: string;
  /** Mijoz sahifasida manzil o'z kartasida («Manzillari») — bu yerda yo'q. */
  hideAddress?: boolean;
}

export function CustomerFormFields({ excludeCustomerId, hideAddress = false }: CustomerFormFieldsProps) {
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
      {/* Manzil — buyurtma ochishdagi bilan BITTA blok (Kabinet uslubi). */}
      {hideAddress ? null : (
        <div className="space-y-1.5">
          <p className="text-sm font-medium">{t('common.fields.address')}</p>
          <OrderAddressBlock customerId={excludeCustomerId ?? null} />
        </div>
      )}
      <FormSelect<CreateCustomerFormData>
        name="segment"
        label={t('customers.fields.segment')}
        hint={t(`customerSegment.${segment || 'none'}Hint`)}
        options={buildCustomerSegmentOptions(t, { withNone: true })}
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
