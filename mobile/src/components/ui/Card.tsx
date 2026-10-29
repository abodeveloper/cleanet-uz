import * as Haptics from 'expo-haptics';
import type { LucideIcon } from 'lucide-react-native';
import { Check, ChevronRight, CircleHelp } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { Alert, Pressable, View } from 'react-native';
import { cn } from '~/lib/utils';
import { useThemeColors } from '~/theme/ThemeProvider';
import { shadow } from '~/theme/tokens';
import { Text } from './Text';

export interface CardProps {
  children: ReactNode;
  /** Bosiladigan karta — ro'yxat elementi sifatida. */
  onPress?: () => void;
  /** Diqqat tortadigan chegara: tezkor buyurtma, bekor qilingan va h.k. */
  tone?: 'default' | 'warning' | 'destructive' | 'critical' | 'primary' | 'info';
  padded?: boolean;
  elevated?: boolean;
  /**
   * Tashqi qobiq (border/bg). Ichki oraliq uchun `contentClassName` yoki
   * default `gap-4` — `className="gap-3"` tashqida ishlamaydi (bitta bola).
   */
  className?: string;
  /** Padding ichidagi kontent — forma maydonlari orasidagi oraliq shu yerda. */
  contentClassName?: string;
  testID?: string;
}

/**
 * Ohang kartani to'liq bo'yamaydi — chap chetidagi rangli chiziq bilan
 * belgilaydi (`accentBar`). To'liq bo'yalgan karta ro'yxatda «xato»
 * tuyg'usini berardi va ichidagi matn kontrastini yo'qotardi.
 */
const TONE: Record<NonNullable<CardProps['tone']>, string> = {
  default: 'border-border bg-card',
  warning:
    'border-warning/40 bg-card dark:border-amber-400/35 dark:bg-elevated',
  destructive:
    'border-destructive/40 bg-card dark:border-red-400/35 dark:bg-elevated',
  critical:
    'border-red-600/50 bg-card dark:border-red-500/40 dark:bg-elevated',
  primary: 'border-primary/40 bg-card',
  info: 'border-info/40 bg-card',
};

const ACCENT: Record<NonNullable<CardProps['tone']>, string> = {
  default: '',
  warning: 'bg-warning',
  destructive: 'bg-destructive',
  critical: 'bg-red-600',
  primary: 'bg-primary',
  info: 'bg-info',
};

export function Card({
  children,
  onPress,
  tone = 'default',
  padded = true,
  elevated = true,
  className,
  contentClassName,
  testID,
}: CardProps) {
  const shell = (pressed: boolean) => (
    <View
      style={elevated ? shadow.card : undefined}
      className={cn('rounded-2xl border', TONE[tone], className)}
    >
      {/*
        Kesish ALOHIDA qatlamda: soya (`elevation`) va `overflow: hidden`
        bitta View'da bo'lsa Android burchaklarga qora kvadratcha chizadi —
        ro'yxatdagi kartalarda aynan shu «qora dog'» ko'rinardi.
      */}
      <View className="overflow-hidden rounded-2xl">
        {/* Opacity emas — shaffof qilib orqa fonni ko'rsatmasin. */}
        {pressed ? (
          <View
            className="absolute inset-0 z-10 bg-foreground/5"
            pointerEvents="none"
          />
        ) : null}
        {tone !== 'default' ? (
          <View
            className={cn('absolute bottom-0 left-0 top-0 w-1', ACCENT[tone])}
          />
        ) : null}
        <View
          className={cn(
            padded && 'gap-4 p-4',
            tone !== 'default' && padded && 'pl-4.5',
            contentClassName,
          )}
        >
          {children}
        </View>
      </View>
    </View>
  );

  if (!onPress) return shell(false);

  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      onPress={() => {
        void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        onPress();
      }}
    >
      {({ pressed }) => shell(pressed)}
    </Pressable>
  );
}

export function CardHeader({
  title,
  subtitle,
  icon: Icon,
  iconTone = 'primary',
  right,
  className,
}: {
  title: string;
  subtitle?: string;
  icon?: LucideIcon;
  iconTone?: 'primary' | 'muted' | 'success' | 'warning' | 'destructive' | 'info';
  right?: ReactNode;
  className?: string;
}) {
  const colors = useThemeColors();

  const bg = {
    primary: 'bg-primary/15',
    muted: 'bg-muted',
    success: 'bg-success/15',
    warning: 'bg-warning/15',
    destructive: 'bg-destructive/15',
    info: 'bg-info/15',
  }[iconTone];

  const color = {
    primary: colors.primary,
    muted: colors.mutedForeground,
    success: colors.success,
    warning: colors.warning,
    destructive: colors.destructive,
    info: colors.info,
  }[iconTone];

  return (
    <View className={cn('flex-row items-center gap-2.5 border-b border-border pb-3', className)}>
      {Icon ? (
        <View
          className={cn('h-9 w-9 items-center justify-center rounded-lg', bg)}
        >
          <Icon size={17} color={color} />
        </View>
      ) : null}
      <View className="min-w-0 flex-1">
        {/* Uzun o'zbekcha sarlavha/tavsif «...» bo'lib qolmasin — o'ralsin. */}
        <Text variant="subheading">{title}</Text>
        {subtitle ? (
          <Text variant="caption" tone="muted" className="mt-0.5 leading-4">
            {subtitle}
          </Text>
        ) : null}
      </View>
      {right}
    </View>
  );
}

/**
 * Sozlamalar/menyu qatori — mobil ro'yxatlarning asosiy g'ishti.
 * Balandligi 56pt: barmoq uchun qulay, ekranga 10 tagacha sig'adi.
 */
export function ListRow({
  title,
  subtitle,
  icon: Icon,
  iconTone = 'muted',
  right,
  onPress,
  showChevron = true,
  destructive = false,
  selected = false,
  className,
  tooltip,
}: {
  title: string;
  subtitle?: string;
  icon?: LucideIcon;
  iconTone?: 'muted' | 'primary' | 'destructive' | 'warning' | 'success' | 'info';
  right?: ReactNode;
  onPress?: () => void;
  showChevron?: boolean;
  destructive?: boolean;
  /** Variant tanlash ro'yxatlarida — tanlangani belgi va rang bilan. */
  selected?: boolean;
  className?: string;
  /** Sarlavha yonidagi ⓘ — bosilganda izoh. */
  tooltip?: string;
}) {
  const colors = useThemeColors();

  const iconBg = {
    muted: 'bg-muted',
    primary: 'bg-primary/15',
    destructive: 'bg-destructive/15',
    warning: 'bg-warning/15',
    success: 'bg-success/15',
    info: 'bg-info/15',
  }[iconTone];

  const iconColor = {
    muted: colors.mutedForeground,
    primary: colors.primary,
    destructive: colors.destructive,
    warning: colors.warning,
    success: colors.success,
    info: colors.info,
  }[iconTone];

  const body = (
    <View
      className={cn(
        'min-h-14 flex-row items-center gap-3 px-4 py-2.5',
        selected && 'bg-primary/10',
        className,
      )}
    >
      {Icon ? (
        <View
          className={cn(
            'h-8 w-8 items-center justify-center rounded-lg',
            iconBg,
          )}
        >
          <Icon size={17} color={iconColor} />
        </View>
      ) : null}
      <View className="min-w-0 flex-1 gap-0.5">
        <View className="flex-row items-center gap-1">
          <Text
            variant="bodyStrong"
            tone={destructive ? 'destructive' : 'default'}
            className="shrink"
          >
            {title}
          </Text>
          {tooltip ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={tooltip}
              hitSlop={8}
              onPress={(e) => {
                e.stopPropagation?.();
                Alert.alert(title, tooltip);
              }}
            >
              <CircleHelp size={14} color={colors.mutedForeground} />
            </Pressable>
          ) : null}
        </View>
        {subtitle ? (
          <Text variant="caption" tone="muted" className="leading-4">
            {subtitle}
          </Text>
        ) : null}
      </View>
      {right}
      {selected ? <Check size={18} color={colors.primary} /> : null}
      {onPress && showChevron ? (
        <ChevronRight size={18} color={colors.mutedForeground} />
      ) : null}
    </View>
  );

  if (!onPress) return body;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      onPress={() => {
        void Haptics.selectionAsync();
        onPress();
      }}
      className="active:bg-muted"
    >
      {body}
    </Pressable>
  );
}

/** Qatorlar guruhi — iOS «inset grouped» uslubi, ichki ajratgichlar bilan. */
export function ListGroup({
  title,
  children,
  className,
}: {
  title?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <View className={cn('gap-2', className)}>
      {title ? (
        <Text
          variant="label"
          tone="muted"
          className="px-1 text-[11px] font-semibold uppercase tracking-wide"
        >
          {title}
        </Text>
      ) : null}
      <View
        style={shadow.card}
        className="rounded-2xl border border-border bg-card"
      >
        <View className="overflow-hidden rounded-2xl">{children}</View>
      </View>
    </View>
  );
}

/**
 * Ajratgich. `inset` — ikonka kengligicha chapga suriladi (ListRow bilan bir
 * xil: px-4 + 32px ikonka + 12px oraliq = 60px), o'ng chetda esa karta
 * ichki bo'shlig'i qoladi — aks holda chiziq kartaning burchagiga tegib
 * turadi.
 */
export function Divider({ inset = false }: { inset?: boolean }) {
  return (
    <View className={cn('h-px bg-divider', inset ? 'ml-15 mr-4' : undefined)} />
  );
}

/**
 * Ogohlantirish/ma'lumot bannerlari — «2 ta buyum uzoq turibdi»,
 * «obuna tugayapti» kabi bir qatorli xabarlar uchun.
 *
 * Ilgari bunday xabar `Card tone="destructive"` + `CardHeader` bilan
 * yasalardi: ikonka doim yashil (birlamchi ohang) chiqib, qizil fonda
 * mantiqsiz ko'rinardi va sarlavha ostidagi bo'sh joy osilib qolardi.
 */
export function Callout({
  title,
  description,
  icon: Icon,
  tone = 'warning',
  action,
  onPress,
  children,
}: {
  title: string;
  description?: string;
  icon?: LucideIcon;
  tone?: 'warning' | 'destructive' | 'info' | 'success' | 'primary';
  action?: ReactNode;
  onPress?: () => void;
  /** Matndan keyingi tarkib (ro'yxat) — sarlavha qatori ostida, ikonka bilan bir chiziqda. */
  children?: ReactNode;
}) {
  const colors = useThemeColors();

  const bg = {
    warning: 'bg-warning/10 border-warning/30 dark:bg-black/40 dark:border-warning/40',
    destructive:
      'bg-destructive/10 border-destructive/30 dark:bg-black/40 dark:border-destructive/40',
    info: 'bg-info/10 border-info/30 dark:bg-black/40 dark:border-info/40',
    success: 'bg-success/10 border-success/30 dark:bg-black/40 dark:border-success/40',
    primary: 'bg-primary/10 border-primary/30 dark:bg-black/40 dark:border-primary/40',
  }[tone];

  const color = {
    warning: colors.warning,
    destructive: colors.destructive,
    info: colors.info,
    success: colors.success,
    primary: colors.primary,
  }[tone];

  const body = (pressed: boolean) => (
    <View
      className={cn(
        'overflow-hidden rounded-2xl border',
        bg,
      )}
    >
      {pressed ? (
        <View className="absolute inset-0 z-10 bg-foreground/5" pointerEvents="none" />
      ) : null}
      <View className="flex-row items-center gap-3 px-3.5 py-3">
        {Icon ? <Icon size={20} color={color} /> : null}
        <View className="min-w-0 flex-1 gap-0.5">
          <Text variant="bodyStrong">{title}</Text>
          {description ? (
            <Text variant="caption" tone="muted" className="leading-4">
              {description}
            </Text>
          ) : null}
        </View>
        {action}
        {onPress && !action ? (
          <ChevronRight size={18} color={color} />
        ) : null}
      </View>
      {children ? <View className="px-3.5 pb-3">{children}</View> : null}
    </View>
  );

  if (!onPress) return body(false);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      onPress={() => {
        void Haptics.selectionAsync();
        onPress();
      }}
    >
      {({ pressed }) => body(pressed)}
    </Pressable>
  );
}
