import { useFormContext, type FieldPath, type FieldValues } from 'react-hook-form';
import {
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { PasswordInput } from '@/components/ui/password-input';
import { PhoneInput } from '@/components/ui/phone-input';
import { DateField, DateTimeField } from '@/components/ui/date-field';
import { MoneyInput } from '@/components/ui/money-input';
import { PhoneCheckingStatus } from '@/components/customers/PhoneCheckingStatus';
import { useTranslation } from '@/i18n';

interface FormInputProps<T extends FieldValues> {
  name: FieldPath<T>;
  label: string;
  type?: string;
  phone?: boolean;
  money?: boolean;
  placeholder?: string;
  hint?: string;
  /** Telefon maydonida mijoz qidiruvi — spinner + status. */
  checking?: boolean;
  className?: string;
  disabled?: boolean;
  /** Pul maydoni ichida o'ngda turadigan birlik («so'm/kg»). */
  suffix?: string;
  minLength?: number;
  maxLength?: number;
  step?: string;
  /** Brauzer avtoto'ldirishi: token/secret maydonlarida "off" beriladi. */
  autoComplete?: string;
}

export function FormInput<T extends FieldValues>({
  name,
  label,
  type = 'text',
  phone = false,
  money = false,
  placeholder,
  hint,
  checking = false,
  className,
  disabled,
  suffix,
  minLength,
  maxLength,
  step,
  autoComplete,
}: FormInputProps<T>) {
  const { control } = useFormContext<T>();
  const { t } = useTranslation();

  return (
    <FormField
      control={control}
      name={name}
      render={({ field }) => (
        <FormItem className={className}>
          {/* Bo'sh yorliq — ro'yxat qatori, sarlavha guruh tepasida. */}
          {label ? <FormLabel>{label}</FormLabel> : null}
          <FormControl>
            {phone ? (
              <PhoneInput
                placeholder={placeholder ?? t('common.fields.phonePlaceholder')}
                disabled={disabled}
                checking={checking}
                value={field.value ?? ''}
                onChange={field.onChange}
                onBlur={field.onBlur}
                name={field.name}
                ref={field.ref}
              />
            ) : money ? (
              <MoneyInput
                suffix={suffix}
                placeholder={placeholder}
                disabled={disabled}
                value={field.value ?? ''}
                onChange={field.onChange}
                onBlur={field.onBlur}
                name={field.name}
                ref={field.ref}
              />
            ) : type === 'date' ? (
              <DateField {...field} value={field.value ?? ''} disabled={disabled} />
            ) : type === 'datetime-local' ? (
              <DateTimeField
                value={field.value ?? ''}
                onChange={field.onChange}
                onBlur={field.onBlur}
                ref={field.ref}
                disabled={disabled}
              />
            ) : type === 'password' ? (
              <PasswordInput
                placeholder={placeholder}
                disabled={disabled}
                minLength={minLength}
                autoComplete={autoComplete}
                showPasswordLabel={t('common.actions.showPassword')}
                hidePasswordLabel={t('common.actions.hidePassword')}
                {...field}
                value={field.value ?? ''}
              />
            ) : (
              <Input
                type={type}
                placeholder={placeholder}
                disabled={disabled}
                minLength={minLength}
                maxLength={maxLength}
                step={step}
                autoComplete={autoComplete}
                {...field}
                value={field.value ?? ''}
              />
            )}
          </FormControl>
          {checking && phone ? (
            <PhoneCheckingStatus />
          ) : hint ? (
            <FormDescription>{hint}</FormDescription>
          ) : null}
          <FormMessage />
        </FormItem>
      )}
    />
  );
}
