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
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

interface SelectOption {
  value: string;
  label: string;
  description?: string;
}

interface FormSelectProps<T extends FieldValues> {
  name: FieldPath<T>;
  label: string;
  options: SelectOption[];
  placeholder?: string;
  hint?: string;
  className?: string;
  disabled?: boolean;
  emptyValue?: string;
}

export function FormSelect<T extends FieldValues>({
  name,
  label,
  options,
  placeholder = 'Tanlang',
  hint,
  className,
  disabled,
  emptyValue = '__empty__',
}: FormSelectProps<T>) {
  const { control } = useFormContext<T>();

  return (
    <FormField
      control={control}
      name={name}
      render={({ field }) => {
        const hasEmptyOption = options.some((o) => o.value === '');
        const selectValue = field.value === '' && hasEmptyOption
          ? emptyValue
          : (field.value ?? '');

        return (
        <FormItem className={className}>
          <FormLabel>{label}</FormLabel>
          <Select
            onValueChange={(v) =>
              field.onChange(v === emptyValue ? '' : v)
            }
            value={selectValue}
            disabled={disabled}
          >
            <FormControl>
              <SelectTrigger>
                <SelectValue placeholder={placeholder} />
              </SelectTrigger>
            </FormControl>
            <SelectContent>
              {options.map((opt) => (
                <SelectItem
                  key={opt.value || emptyValue}
                  value={opt.value === '' ? emptyValue : opt.value}
                  description={opt.description}
                >
                  {opt.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {hint && <FormDescription>{hint}</FormDescription>}
          <FormMessage />
        </FormItem>
        );
      }}
    />
  );
}
