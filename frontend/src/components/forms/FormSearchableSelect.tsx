import { useFormContext, type FieldPath, type FieldValues } from 'react-hook-form';
import {
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form';
import {
  SearchableSelect,
  type SearchableSelectOption,
} from '@/components/ui/searchable-select';
import { useTranslation } from '@/i18n';

interface FormSearchableSelectProps<T extends FieldValues> {
  name: FieldPath<T>;
  label: string;
  options: SearchableSelectOption[];
  placeholder?: string;
  searchPlaceholder?: string;
  hint?: string;
  className?: string;
  disabled?: boolean;
  emptyValue?: string;
}

export function FormSearchableSelect<T extends FieldValues>({
  name,
  label,
  options,
  placeholder,
  searchPlaceholder,
  hint,
  className,
  disabled,
  emptyValue = '__empty__',
}: FormSearchableSelectProps<T>) {
  const { t } = useTranslation();
  const { control } = useFormContext<T>();

  return (
    <FormField
      control={control}
      name={name}
      render={({ field }) => (
        <FormItem className={className}>
          <FormLabel>{label}</FormLabel>
          <FormControl>
            <SearchableSelect
              value={field.value ?? ''}
              onValueChange={field.onChange}
              options={options}
              placeholder={placeholder ?? t('common.options.unselected')}
              searchPlaceholder={searchPlaceholder ?? t('common.search.placeholder')}
              emptyMessage={t('common.search.noResults')}
              disabled={disabled}
              emptyValue={emptyValue}
            />
          </FormControl>
          {hint && <FormDescription>{hint}</FormDescription>}
          <FormMessage />
        </FormItem>
      )}
    />
  );
}
