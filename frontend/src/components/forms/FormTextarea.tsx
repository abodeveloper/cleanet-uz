import { useFormContext, type FieldPath, type FieldValues } from 'react-hook-form';
import {
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form';
import { Textarea } from '@/components/ui/textarea';

interface FormTextareaProps<T extends FieldValues> {
  name: FieldPath<T>;
  label: string;
  placeholder?: string;
  hint?: string;
  className?: string;
  disabled?: boolean;
  rows?: number;
  /** Chegara: undan ortig'i yozilmaydi, yorliq qatorida «12 / 500» ko'rinadi. */
  maxLength?: number;
}

export function FormTextarea<T extends FieldValues>({
  name,
  label,
  placeholder,
  hint,
  className,
  disabled,
  rows = 3,
  maxLength,
}: FormTextareaProps<T>) {
  const { control } = useFormContext<T>();

  return (
    <FormField
      control={control}
      name={name}
      render={({ field }) => (
        <FormItem className={className}>
          {maxLength ? (
            <div className="flex items-end justify-between gap-3">
              <FormLabel>{label}</FormLabel>
              <span className="shrink-0 text-xs tabular-nums text-muted-foreground">
                {String(field.value ?? '').length} / {maxLength}
              </span>
            </div>
          ) : (
            <FormLabel>{label}</FormLabel>
          )}
          <FormControl>
            <Textarea
              placeholder={placeholder}
              disabled={disabled}
              rows={rows}
              maxLength={maxLength}
              {...field}
              value={field.value ?? ''}
            />
          </FormControl>
          {hint && <FormDescription>{hint}</FormDescription>}
          <FormMessage />
        </FormItem>
      )}
    />
  );
}
