import * as Haptics from 'expo-haptics';
import type { LucideIcon } from 'lucide-react-native';
import { Plus } from 'lucide-react-native';
import { useCallback } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';
import { cn } from '~/lib/utils';
import { useThemeColors } from '~/theme/ThemeProvider';
import { shadow } from '~/theme/tokens';
import { Text } from './Text';

export type ButtonVariant =
  | 'primary'
  | 'secondary'
  | 'outline'
  | 'ghost'
  | 'destructive';
export type ButtonSize = 'sm' | 'md' | 'lg';

/** Barcha o'lchamlar 44pt tegish maydonidan past tushmaydi (iOS HIG). */
const SIZE: Record<ButtonSize, { container: string; text: string; icon: number }> =
  {
    sm: { container: 'h-11 px-3.5 rounded-xl gap-1.5', text: 'text-sm', icon: 16 },
    md: { container: 'h-12 px-4 rounded-xl gap-2', text: 'text-base', icon: 18 },
    lg: { container: 'h-14 px-5 rounded-xl gap-2.5', text: 'text-md', icon: 20 },
  };

const VARIANT: Record<
  ButtonVariant,
  { container: string; pressed: string; text: string; iconKey: string }
> = {
  primary: {
    container: 'bg-primary',
    pressed: 'bg-primary/80',
    text: 'text-primary-foreground',
    iconKey: 'primaryForeground',
  },
  secondary: {
    container: 'bg-secondary',
    pressed: 'bg-secondary/70',
    text: 'text-secondary-foreground',
    iconKey: 'secondaryForeground',
  },
  outline: {
    container: 'bg-transparent border border-border',
    pressed: 'bg-muted',
    text: 'text-foreground',
    iconKey: 'foreground',
  },
  ghost: {
    container: 'bg-transparent',
    pressed: 'bg-muted',
    text: 'text-foreground',
    iconKey: 'foreground',
  },
  destructive: {
    container: 'bg-destructive',
    pressed: 'bg-destructive/80',
    text: 'text-destructive-foreground',
    iconKey: 'destructiveForeground',
  },
};

export interface ButtonProps {
  label?: string;
  onPress?: () => void;
  variant?: ButtonVariant;
  size?: ButtonSize;
  icon?: LucideIcon;
  iconRight?: LucideIcon;
  loading?: boolean;
  disabled?: boolean;
  fullWidth?: boolean;
  /** Muhim amal (yakunlash, to'lov) — bosilganda sezilarli tebranish. */
  haptic?: 'light' | 'medium' | 'success' | 'none';
  className?: string;
  testID?: string;
}

export function Button({
  label,
  onPress,
  variant = 'primary',
  size = 'md',
  icon: Icon,
  iconRight: IconRight,
  loading = false,
  disabled = false,
  fullWidth = false,
  haptic = 'light',
  className,
  testID,
}: ButtonProps) {
  const colors = useThemeColors();
  const isDisabled = disabled || loading;
  const sizeStyle = SIZE[size];
  const variantStyle = VARIANT[variant];
  const iconColor = colors[variantStyle.iconKey as keyof typeof colors];

  const handlePress = useCallback(() => {
    if (isDisabled) return;
    if (haptic === 'success') {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } else if (haptic === 'medium') {
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    } else if (haptic === 'light') {
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }
    onPress?.();
  }, [haptic, isDisabled, onPress]);

  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityState={{ disabled: isDisabled, busy: loading }}
      accessibilityLabel={label}
      disabled={isDisabled}
      onPress={handlePress}
      className={cn(
        'flex-row items-center justify-center',
        sizeStyle.container,
        variantStyle.container,
        fullWidth && 'w-full',
        isDisabled && 'opacity-45',
        className,
      )}
    >
      {({ pressed }) => (
        <>
          {pressed && !isDisabled ? (
            <View
              className={cn(
                'absolute inset-0 rounded-xl',
                variantStyle.pressed,
              )}
            />
          ) : null}
          {loading ? (
            <ActivityIndicator size="small" color={iconColor as string} />
          ) : (
            <>
              {Icon ? (
                <Icon size={sizeStyle.icon} color={iconColor as string} />
              ) : null}
              {label ? (
                <Text
                  className={cn(
                    'font-semibold',
                    sizeStyle.text,
                    variantStyle.text,
                  )}
                  numberOfLines={1}
                >
                  {label}
                </Text>
              ) : null}
              {IconRight ? (
                <IconRight size={sizeStyle.icon} color={iconColor as string} />
              ) : null}
            </>
          )}
        </>
      )}
    </Pressable>
  );
}

/** Faqat ikonkali dumaloq tugma (sarlavha amallari, yopish). */
export function IconButton({
  icon: Icon,
  onPress,
  variant = 'ghost',
  size = 40,
  accessibilityLabel,
  disabled,
  className,
}: {
  icon: LucideIcon;
  onPress?: () => void;
  variant?: ButtonVariant;
  size?: number;
  accessibilityLabel: string;
  disabled?: boolean;
  className?: string;
}) {
  const colors = useThemeColors();
  const variantStyle = VARIANT[variant];

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      disabled={disabled}
      onPress={() => {
        void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        onPress?.();
      }}
      hitSlop={8}
      style={{ width: size, height: size }}
      className={cn(
        'items-center justify-center rounded-full active:opacity-60',
        variantStyle.container,
        disabled && 'opacity-40',
        className,
      )}
    >
      <Icon
        size={Math.round(size * 0.5)}
        color={colors[variantStyle.iconKey as keyof typeof colors] as string}
      />
    </Pressable>
  );
}

/**
 * Suzuvchi asosiy amal (FAB) — ro'yxat ekranlarida «yangi qo'shish».
 *
 * Yuqori paneldagi «+» ni bosh barmoq bilan bosish qiyin (390pt ekranda
 * u eng uzoq nuqtada), shuning uchun asosiy yaratish amali pastki o'ng
 * burchakda turadi. Pastki panel bo'lgan ekranda uning ustidan.
 */
export function Fab({
  icon: Icon = Plus,
  label,
  onPress,
  accessibilityLabel,
  /** Pastki panel balandligi — tab ekranlarida FAB uning ustida tursin. */
  offset = 0,
}: {
  icon?: LucideIcon;
  label?: string;
  onPress: () => void;
  accessibilityLabel: string;
  offset?: number;
}) {
  const colors = useThemeColors();

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      onPress={() => {
        void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
        onPress();
      }}
      style={[shadow.float, { bottom: 16 + offset }]}
      className={cn(
        'absolute right-4 h-14 flex-row items-center justify-center gap-2 rounded-full bg-primary active:opacity-90',
        label ? 'px-5' : 'w-14',
      )}
    >
      <Icon size={24} color={colors.primaryForeground} strokeWidth={2.4} />
      {label ? (
        <Text variant="bodyStrong" tone="inverse">
          {label}
        </Text>
      ) : null}
    </Pressable>
  );
}
