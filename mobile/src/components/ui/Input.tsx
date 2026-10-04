import type { LucideIcon } from 'lucide-react-native';
import { Eye, EyeOff, Search, X } from 'lucide-react-native';
import { forwardRef, useState, type ReactNode } from 'react';
import {
  Pressable,
  TextInput,
  View,
  ActivityIndicator,
  type TextInputProps,
} from 'react-native';
import {
  formatNumberInputDisplay,
  limitMoneyInput,
  sanitizeNumberInput,
} from '~/lib/format';
import { useTranslation } from '~/i18n';
import { cn } from '~/lib/utils';
import { useThemeColors } from '~/theme/ThemeProvider';
import { Text } from './Text';

export function Field({
  label,
  error,
  hint,
  required,
  children,
  className,
}: {
  label?: string;
  error?: string;
  hint?: string;
  required?: boolean;
  children: ReactNode;
  className?: string;
}) {
  return (
    <View className={cn('gap-1.5', className)}>
      {label ? (
        <View className="flex-row items-center gap-1">
          <Text variant="label" tone="muted">
            {label}
          </Text>
          {required ? (
            <Text variant="label" tone="destructive">
              *
            </Text>
          ) : null}
        </View>
      ) : null}
      {children}
      {error ? (
        <Text variant="caption" tone="destructive">
          {error}
        </Text>
      ) : hint ? (
        <Text variant="caption" tone="muted">
          {hint}
        </Text>
      ) : null}
    </View>
  );
}

export interface TextFieldProps extends Omit<TextInputProps, 'className'> {
  label?: string;
  error?: string;
  hint?: string;
  required?: boolean;
  icon?: LucideIcon;
  suffix?: ReactNode;
  containerClassName?: string;
}

/** Kirish maydoni — balandligi 48pt, fokusda brend halqasi. */
export const TextField = forwardRef<TextInput, TextFieldProps>(
  function TextField(
    {
      label,
      error,
      hint,
      required,
      icon: Icon,
      suffix,
      containerClassName,
      onFocus,
      onBlur,
      ...props
    },
    ref,
  ) {
    const colors = useThemeColors();
    const [focused, setFocused] = useState(false);

    return (
      <Field
        label={label}
        error={error}
        hint={hint}
        required={required}
        className={containerClassName}
      >
        <View
          className={cn(
            'min-h-12 flex-row items-center gap-2 rounded-xl border bg-card px-3',
            focused ? 'border-primary' : 'border-input',
            error && 'border-destructive',
            props.editable === false && 'bg-muted opacity-70',
            props.multiline && 'min-h-24 items-start py-3',
          )}
        >
          {Icon ? <Icon size={18} color={colors.mutedForeground} /> : null}
          <TextInput
            ref={ref}
            {...props}
            onFocus={(event) => {
              setFocused(true);
              onFocus?.(event);
            }}
            onBlur={(event) => {
              setFocused(false);
              onBlur?.(event);
            }}
            placeholderTextColor={colors.mutedForeground}
            className="flex-1 font-sans text-base text-foreground"
            style={[
              { paddingVertical: props.multiline ? 0 : 12 },
              props.multiline ? { textAlignVertical: 'top' } : null,
            ]}
          />
          {suffix}
        </View>
      </Field>
    );
  },
);

export function PasswordField(props: TextFieldProps) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const [visible, setVisible] = useState(false);

  return (
    <TextField
      {...props}
      secureTextEntry={!visible}
      autoCapitalize="none"
      autoCorrect={false}
      suffix={
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t(
            visible ? 'common.actions.hidePassword' : 'common.actions.showPassword',
          )}
          hitSlop={10}
          onPress={() => setVisible((v) => !v)}
        >
          {visible ? (
            <EyeOff size={18} color={colors.mutedForeground} />
          ) : (
            <Eye size={18} color={colors.mutedForeground} />
          )}
        </Pressable>
      }
    />
  );
}

/**
 * Pul/o'lcham maydoni. Yozayotganda ming ajratgich qo'yiladi («12 000»),
 * tashqariga esa toza raqam chiqadi — web `MoneyInput` bilan bir xil xulq.
 */
export function NumberField({
  value,
  onChangeValue,
  suffixLabel,
  ...props
}: Omit<TextFieldProps, 'value' | 'onChangeText'> & {
  value: string;
  onChangeValue: (value: string) => void;
  suffixLabel?: string;
}) {
  return (
    <TextField
      {...props}
      value={formatNumberInputDisplay(value)}
      onChangeText={(text) => onChangeValue(limitMoneyInput(sanitizeNumberInput(text)))}
      keyboardType="decimal-pad"
      inputMode="decimal"
      suffix={
        suffixLabel ? (
          <Text variant="label" tone="muted">
            {suffixLabel}
          </Text>
        ) : undefined
      }
    />
  );
}

/** Qidiruv maydoni — tozalash tugmasi bilan. */
export function SearchField({
  value,
  onChangeText,
  placeholder,
  autoFocus,
}: {
  value: string;
  onChangeText: (value: string) => void;
  placeholder?: string;
  autoFocus?: boolean;
}) {
  const { t } = useTranslation();
  const colors = useThemeColors();

  return (
    <View className="h-12 flex-row items-center gap-2 rounded-xl bg-muted px-3">
      <Search size={18} color={colors.mutedForeground} />
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder ?? t('common.search.placeholder')}
        placeholderTextColor={colors.mutedForeground}
        autoFocus={autoFocus}
        autoCorrect={false}
        returnKeyType="search"
        clearButtonMode="never"
        className="flex-1 font-sans text-base text-foreground"
      />
      {value.length > 0 ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('common.dateFilter.clear')}
          hitSlop={10}
          onPress={() => onChangeText('')}
        >
          <X size={18} color={colors.mutedForeground} />
        </Pressable>
      ) : null}
    </View>
  );
}

/**
 * O'zbek telefon raqami. Prefiks («+998») maydonga yozilmaydi — u doim
 * ko'rinib turadi, xodim faqat 9 raqam kiritadi.
 */
export function PhoneField({
  value,
  onChangeValue,
  label,
  error,
  hint,
  checking = false,
  required,
  autoFocus,
}: {
  value: string;
  onChangeValue: (value: string) => void;
  label?: string;
  error?: string;
  hint?: string;
  /** Mijoz qidiruvi — maydon ichida spinner + status. */
  checking?: boolean;
  required?: boolean;
  autoFocus?: boolean;
}) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const [focused, setFocused] = useState(false);
  const digits = value.replace(/\D/g, '').replace(/^998/, '').slice(0, 9);

  const display = [
    digits.slice(0, 2),
    digits.slice(2, 5),
    digits.slice(5, 7),
    digits.slice(7, 9),
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <Field
      label={label}
      error={error}
      hint={checking ? undefined : hint}
      required={required}
    >
      <View
        className={cn(
          'h-12 flex-row items-center gap-2 rounded-xl border bg-card px-3',
          focused ? 'border-primary' : 'border-input',
          error && 'border-destructive',
        )}
      >
        <Text variant="bodyStrong" tone="muted">
          +998
        </Text>
        <View className="h-5 w-px bg-border" />
        <TextInput
          value={display}
          onChangeText={(text) => {
            const next = text.replace(/\D/g, '').slice(0, 9);
            onChangeValue(next ? `+998${next}` : '');
          }}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          keyboardType="number-pad"
          inputMode="numeric"
          autoFocus={autoFocus}
          textContentType="telephoneNumber"
          placeholder="90 123 45 67"
          placeholderTextColor={colors.mutedForeground}
          maxLength={12}
          className="flex-1 font-sans text-base text-foreground"
          accessibilityState={{ busy: checking }}
        />
        {checking ? (
          <ActivityIndicator size="small" color={colors.primary} />
        ) : null}
      </View>
      {checking ? (
        <View className="mt-1.5 w-full flex-row items-center gap-3 rounded-xl border border-primary/25 bg-primary/10 px-3.5 py-2.5">
          <View className="size-2 rounded-full bg-primary" />
          <Text variant="caption" className="flex-1 font-medium text-primary">
            {t('customers.validation.phoneChecking')}
          </Text>
        </View>
      ) : null}
    </Field>
  );
}
