import * as Haptics from 'expo-haptics';
import { Children, type ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react-native';
import { Check } from 'lucide-react-native';
import { Pressable, ScrollView, Switch as RNSwitch, View } from 'react-native';
import { cn } from '~/lib/utils';
import { useThemeColors, useColorScheme } from '~/theme/ThemeProvider';
import { chartSeries, palette, shadow } from '~/theme/tokens';
import { CountBadge } from './Badge';
import { Text } from './Text';

export interface SegmentOption<T extends string = string> {
  value: T;
  label: string;
  count?: number;
}

/**
 * Segment tanlagich.
 *
 * 3 tagacha yorliq teng ulushga bo'linadi. Undan ko'p bo'lsa — yoki
 * yorliqlar uzun bo'lsa — qator gorizontal siljiydigan bo'ladi va har
 * segment o'z kengligini oladi: «Qo'ng'iroqlar» to'rtga bo'lingan 358pt
 * ga sig'may «Qo'ng'iro…» bo'lib qolgan edi.
 */
export function SegmentedControl<T extends string = string>({
  value,
  onChange,
  options,
  className,
}: {
  value: T;
  onChange: (value: T) => void;
  options: SegmentOption<T>[];
  className?: string;
}) {
  const longest = options.reduce((max, o) => Math.max(max, o.label.length), 0);
  const scrollable = options.length > 3 || longest > 16;
  const fontSize = longest > 14 ? 13 : 14;

  const segments = options.map((option) => {
    const active = option.value === value;
    return (
      <Pressable
        key={option.value}
        accessibilityRole="tab"
        accessibilityState={{ selected: active }}
        onPress={() => {
          void Haptics.selectionAsync();
          onChange(option.value);
        }}
        style={active ? shadow.card : undefined}
        className={cn(
          'min-h-10 flex-row items-center justify-center gap-1 rounded-lg px-3',
          scrollable ? 'shrink-0' : 'flex-1 px-1.5',
          active && 'bg-card',
        )}
      >
        <Text
          tone={active ? 'default' : 'muted'}
          numberOfLines={1}
          className={cn('shrink', active ? 'font-semibold' : 'font-medium')}
          style={{ fontSize, lineHeight: fontSize + 5 }}
        >
          {option.label}
        </Text>
        {option.count ? (
          <CountBadge count={option.count} tone={active ? 'primary' : 'neutral'} />
        ) : null}
      </Pressable>
    );
  });

  if (scrollable) {
    return (
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        className={cn('grow-0 rounded-xl bg-muted', className)}
        contentContainerClassName="gap-1 p-1"
        accessibilityRole="tablist"
      >
        {segments}
      </ScrollView>
    );
  }

  return (
    <View
      className={cn('flex-row rounded-xl bg-muted p-1', className)}
      accessibilityRole="tablist"
    >
      {segments}
    </View>
  );
}

/** Gorizontal siljiydigan filtr chiplari — ko'p variantli filtrlar uchun. */
export function FilterChips<T extends string = string>({
  value,
  onChange,
  options,
  className,
}: {
  value: T;
  onChange: (value: T) => void;
  options: SegmentOption<T>[];
  className?: string;
}) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerClassName="gap-2 px-4"
      className={cn('-mx-4 grow-0', className)}
    >
      {options.map((option) => {
        const active = option.value === value;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
            onPress={() => {
              void Haptics.selectionAsync();
              onChange(option.value);
            }}
            className={cn(
              'h-10 flex-row items-center gap-1.5 rounded-full border px-3.5',
              active
                ? 'border-primary bg-primary/15'
                : 'border-border bg-card',
            )}
          >
            <Text
              variant="label"
              tone={active ? 'primary' : 'muted'}
              numberOfLines={1}
            >
              {option.label}
            </Text>
            {option.count ? (
              <Text
                variant="caption"
                tone={active ? 'primary' : 'muted'}
                className="font-semibold"
              >
                {option.count}
              </Text>
            ) : null}
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

export function Switch({
  value,
  onValueChange,
  disabled,
}: {
  value: boolean;
  onValueChange: (value: boolean) => void;
  disabled?: boolean;
}) {
  const colors = useThemeColors();

  return (
    <RNSwitch
      value={value}
      disabled={disabled}
      onValueChange={(next) => {
        void Haptics.selectionAsync();
        onValueChange(next);
      }}
      trackColor={{ false: colors.input, true: colors.primary }}
      thumbColor={colors.card}
      ios_backgroundColor={colors.input}
    />
  );
}

/**
 * Sozlamalar qatori — butun qator bosiladi (iOS Settings uslubi).
 * Switch faqat ko'rsatkich; barmoq maydoni butun kenglik.
 */
export function ToggleRow({
  label,
  description,
  value,
  onChange,
  disabled,
}: {
  label: string;
  description?: string;
  value: boolean;
  onChange?: (value: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityState={{ checked: value, disabled }}
      accessibilityLabel={label}
      disabled={disabled}
      onPress={() => {
        if (disabled || !onChange) return;
        void Haptics.selectionAsync();
        onChange(!value);
      }}
      className={cn(
        'min-h-14 flex-row items-center gap-3 rounded-2xl border border-border bg-muted/40 px-3.5 py-3 active:bg-muted/70',
        disabled && 'opacity-50',
      )}
    >
      <View className="min-w-0 flex-1 gap-0.5">
        <Text variant="bodyStrong">{label}</Text>
        {description ? (
          <Text variant="caption" tone="muted" className="leading-4">
            {description}
          </Text>
        ) : null}
      </View>
      <View pointerEvents="none">
        <Switch
          value={value}
          disabled={disabled}
          onValueChange={onChange ?? (() => undefined)}
        />
      </View>
    </Pressable>
  );
}

/**
 * 2–4 ta variant — to'liq qator ro'yxati (mobil tanlov, matn kesilmaydi).
 */
export function OptionList<T extends string>({
  value,
  onChange,
  options,
  disabled,
}: {
  value: T;
  onChange: (value: T) => void;
  options: { value: T; label: string; description?: string }[];
  disabled?: boolean;
}) {
  const colors = useThemeColors();

  return (
    <View className="overflow-hidden rounded-xl border border-border">
      {options.map((option, index) => {
        const active = option.value === value;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="radio"
            accessibilityState={{ selected: active, disabled }}
            disabled={disabled}
            onPress={() => {
              if (disabled) return;
              void Haptics.selectionAsync();
              onChange(option.value);
            }}
            className={cn(
              'min-h-12 flex-row items-center gap-3 px-3.5 py-3 active:bg-muted/60',
              index > 0 && 'border-t border-divider',
              active && 'bg-primary/10',
              disabled && 'opacity-50',
            )}
          >
            <View className="min-w-0 flex-1 gap-0.5">
              <Text variant="bodyStrong" tone={active ? 'primary' : 'default'}>
                {option.label}
              </Text>
              {option.description ? (
                <Text variant="caption" tone="muted" className="leading-4">
                  {option.description}
                </Text>
              ) : null}
            </View>
            {active ? (
              <Check size={18} color={colors.primary} />
            ) : (
              <View className="h-[18px] w-[18px]" />
            )}
          </Pressable>
        );
      })}
    </View>
  );
}

/**
 * 2–4 ta variant uchun chip tanlov — Select/SegmentedControl o'rniga
 * (qisqa rejimlar: o'chirilgan / ixtiyoriy / majburiy).
 */
export function ChoiceChips<T extends string>({
  value,
  onChange,
  options,
  disabled,
}: {
  value: T;
  onChange: (value: T) => void;
  options: { value: T; label: string }[];
  disabled?: boolean;
}) {
  return (
    <View className="flex-row flex-wrap gap-2">
      {options.map((option) => {
        const active = option.value === value;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="button"
            accessibilityState={{ selected: active, disabled }}
            disabled={disabled}
            onPress={() => {
              if (disabled) return;
              void Haptics.selectionAsync();
              onChange(option.value);
            }}
            className={cn(
              'min-h-10 items-center justify-center rounded-full border px-3.5 py-2',
              active
                ? 'border-primary bg-primary/15'
                : 'border-border bg-muted/40',
              disabled && 'opacity-50',
            )}
          >
            <Text
              variant="label"
              tone={active ? 'primary' : 'muted'}
              className="text-center"
            >
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Ko'p tanlovli variantlar ro'yxati (masalan, rollar). */
export function CheckboxRow({
  label,
  description,
  checked,
  onToggle,
  disabled,
}: {
  label: string;
  description?: string;
  checked: boolean;
  onToggle: () => void;
  disabled?: boolean;
}) {
  const colors = useThemeColors();

  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked, disabled }}
      accessibilityLabel={label}
      disabled={disabled}
      onPress={() => {
        void Haptics.selectionAsync();
        onToggle();
      }}
      className={cn(
        'min-h-13 flex-row items-center gap-3 px-4 py-3 active:bg-muted',
        disabled && 'opacity-40',
      )}
    >
      <View
        className={cn(
          'h-6 w-6 items-center justify-center rounded-lg border-2',
          checked ? 'border-primary bg-primary' : 'border-border',
        )}
      >
        {checked ? <Check size={14} color={colors.primaryForeground} /> : null}
      </View>
      <View className="flex-1">
        <Text variant="body">{label}</Text>
        {description ? (
          <Text variant="caption" tone="muted">
            {description}
          </Text>
        ) : null}
      </View>
    </Pressable>
  );
}

/** Jarayon chizig'i — davr yopilishi, yuklash foizi. */
export function ProgressBar({
  value,
  tone = 'primary',
}: {
  /** 0..1 */
  value: number;
  tone?: 'primary' | 'warning' | 'destructive' | 'success';
}) {
  const width = `${Math.max(0, Math.min(1, value)) * 100}%` as const;
  const bg = {
    primary: 'bg-primary',
    warning: 'bg-warning',
    destructive: 'bg-destructive',
    success: 'bg-success',
  }[tone];

  return (
    <View className="h-2 w-full overflow-hidden rounded-full bg-muted">
      <View className={cn('h-full rounded-full', bg)} style={{ width }} />
    </View>
  );
}

/**
 * Amallar qatori — kartaning pastida turadigan 2-3 ta tugma.
 * Asosiy amal doim o'ngda (bosh barmoqqa yaqin).
 */
export function ActionRow({ children }: { children: React.ReactNode }) {
  return <View className="flex-row gap-2">{children}</View>;
}

export type StatIconTone =
  | 'default'
  | 'blue'
  | 'amber'
  | 'green'
  | 'purple'
  | 'orange'
  | 'neutral';

const STAT_ICON_TONES: Record<StatIconTone, { bg: string; color: (scheme: 'light' | 'dark') => string }> = {
  default: { bg: 'bg-muted', color: (s) => palette[s].mutedForeground },
  neutral: { bg: 'bg-muted', color: (s) => palette[s].mutedForeground },
  blue: { bg: 'bg-sky-100 dark:bg-sky-950/50', color: () => chartSeries[1] },
  amber: { bg: 'bg-amber-100 dark:bg-amber-950/50', color: (s) => palette[s].warning },
  green: { bg: 'bg-emerald-100 dark:bg-emerald-950/50', color: (s) => palette[s].success },
  purple: { bg: 'bg-violet-100 dark:bg-violet-950/50', color: () => chartSeries[3] },
  orange: { bg: 'bg-orange-100 dark:bg-orange-950/50', color: () => chartSeries[2] },
};

/** Bir nechta StatRow ni vazifa kartasidagi ma'lumot bloki sifatida guruhlaydi. */
export function StatPanel({ children, className }: { children: React.ReactNode; className?: string }) {
  const items = Children.toArray(children).filter(Boolean);
  if (items.length === 0) return null;
  return (
    <View className={cn('overflow-hidden rounded-xl border border-border bg-muted/20', className)}>
      {items.map((child, index) => (
        <View
          key={index}
          className={index < items.length - 1 ? 'border-b border-border/50' : undefined}
        >
          {child}
        </View>
      ))}
    </View>
  );
}

export function StatRow({
  label,
  value,
  icon: Icon,
  iconTone = 'default',
  tone = 'default',
  action,
}: {
  label: string;
  value: ReactNode;
  icon?: LucideIcon;
  iconTone?: StatIconTone;
  tone?: 'default' | 'muted' | 'primary' | 'success' | 'destructive' | 'warning';
  /** Qator oxiridagi amal (masalan «Tahrirlash»). */
  action?: ReactNode;
}) {
  const scheme = useColorScheme();
  const iconStyle = STAT_ICON_TONES[iconTone];
  const valueNode =
    typeof value === 'string' || typeof value === 'number' ? (
      <Text
        variant="bodyStrong"
        tone={tone === 'default' ? 'default' : tone}
        numberOfLines={3}
        className="mt-0.5"
      >
        {value}
      </Text>
    ) : (
      <View className="mt-0.5">{value}</View>
    );

  return (
    <View className="flex-row items-start gap-3 px-3 py-2.5">
      {Icon ? (
        <View
          className={cn(
            'size-8 items-center justify-center rounded-lg',
            iconStyle.bg,
          )}
        >
          <Icon size={16} color={iconStyle.color(scheme)} />
        </View>
      ) : null}
      <View className="min-w-0 flex-1">
        <Text variant="caption" tone="muted">
          {label}
        </Text>
        {valueNode}
      </View>
      {action}
    </View>
  );
}
