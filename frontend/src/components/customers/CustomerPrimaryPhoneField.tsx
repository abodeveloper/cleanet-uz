import { useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useFormContext, useFormState, useWatch } from 'react-hook-form';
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
  const { control, clearErrors, setError } = useFormContext<CreateCustomerFormData>();
  const phoneNumber = useWatch({ control, name: 'phoneNumber' });
  const phoneError = useFormState({ control, name: 'phoneNumber' }).errors.phoneNumber;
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
      if (phoneError) {
        clearErrors('phoneNumber');
      }
      return;
    }

    if (isFetching) return;

    if (data && !data.available) {
      if (data.inactive) {
        setError('phoneNumber', {
          type: 'manual',
          message: t('customers.validation.phoneInactive', {
            name: data.customer?.fullName ?? '',
          }),
        });
        return;
      }
      setError('phoneNumber', {
        type: 'manual',
        message: t('customers.validation.phoneExists', {
          name: data.customer?.fullName ?? '',
        }),
      });
      return;
    }

    if (phoneError?.type === 'manual') {
      clearErrors('phoneNumber');
    }
  }, [
    clearErrors,
    data,
    debouncedPhone,
    isFetching,
    isValidPhone,
    phoneError,
    setError,
    t,
  ]);

  return (
    <FormInput<CreateCustomerFormData>
      name="phoneNumber"
      label={t('common.fields.phone')}
      phone
      checking={isFetching && isValidPhone}
    />
  );
}
