import { useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useFormContext, useWatch } from 'react-hook-form';
import { queryKeys } from '@/api';
import { FormInput } from '@/components/forms';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { customersApi } from '@/modules/customers/api/customers.api';
import type { CreateCustomerFormData } from '@/modules/customers';
import { phoneSchema } from '@/schemas/common';
import { useTranslation } from '@/i18n';

interface CustomerPrimaryPhoneFieldProps {
  excludeCustomerId?: string;
}

export function CustomerPrimaryPhoneField({
  excludeCustomerId,
}: CustomerPrimaryPhoneFieldProps) {
  const { t } = useTranslation();
  const form = useFormContext<CreateCustomerFormData>();
  const phoneNumber = useWatch({ control: form.control, name: 'phoneNumber' });
  const debouncedPhone = useDebouncedValue(phoneNumber ?? '', 400);
  const isValidPhone = phoneSchema.safeParse(debouncedPhone).success;

  const { data, isFetching } = useQuery({
    queryKey: queryKeys.customers.phoneCheck(debouncedPhone, excludeCustomerId),
    queryFn: () => customersApi.checkPhone(debouncedPhone, excludeCustomerId),
    enabled: isValidPhone,
    staleTime: 0,
  });

  useEffect(() => {
    if (!isValidPhone) {
      form.clearErrors('phoneNumber');
      return;
    }

    if (isFetching) return;

    if (data && !data.available) {
      form.setError('phoneNumber', {
        type: 'manual',
        message: t('customers.validation.phoneExists', {
          name: data.customer?.fullName ?? '',
        }),
      });
      return;
    }

    if (form.formState.errors.phoneNumber?.type === 'manual') {
      form.clearErrors('phoneNumber');
    }
  }, [
    data,
    debouncedPhone,
    excludeCustomerId,
    form.clearErrors,
    form.formState.errors.phoneNumber?.type,
    form.setError,
    isFetching,
    isValidPhone,
    t,
  ]);

  return (
    <FormInput<CreateCustomerFormData>
      name="phoneNumber"
      label={t('common.fields.phone')}
      phone
      hint={isFetching && isValidPhone ? t('customers.validation.phoneChecking') : undefined}
    />
  );
}
