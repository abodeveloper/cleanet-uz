import * as Haptics from 'expo-haptics';
import type { LucideIcon } from 'lucide-react-native';
import { CircleHelp, TrendingDown, TrendingUp } from 'lucide-react-native';
import {
  Children,
  createContext,
  Fragment,
  isValidElement,
  type ReactNode,
  useContext,
} from 'react';
import { Alert, Pressable, View } from 'react-native';
import { cn } from '~/lib/utils';
import { useThemeColors } from '~/theme/ThemeProvider';
import { shadow } from '~/theme/tokens';
import { Text } from './Text';

export type MetricTone = 'default' | 'primary' | 'success' | 'warning' | 'destructive';

const ICON_BG: Record<MetricTone, string> = {
  default: 'bg-muted',
  primary: 'bg-primary/15',
  success: 'bg-success/15',
  warning: 'bg-warning/15',
  destructive: 'bg-destructive/15',
};

/**
 * Qiymat shrifti uzunlikka qarab kichrayadi («48 200 000 so'm» sig'ishi uchun).
 * Pog'onalar kattadan kichikka tartiblangan.
 */
const VALUE_STEPS = [
  { maxLength: 6, fontSize: 22, lineHeight: 28 },
  { maxLength: 9, fontSize: 19, lineHeight: 24 },
  { maxLength: 12, fontSize: 16, lineHeight: 22 },
  { maxLength: 16, fontSize: 14, lineHeight: 20 },
  { maxLength: Infinity, fontSize: 13, lineHeight: 18 },
];

function valueStep(value: string): number {
  const index = VALUE_STEPS.findIndex((step) => value.length <= step.maxLength);
  return index === -1 ? VALUE_STEPS.length - 1 : index;
}

/**
 * Grid tanlagan yagona pog'ona.
 *
 * Har karta o'z shriftini tanlasa, «4 820 000 so'm» yonidagi «37» ikki baravar
 * yirik chiqadi, `lineHeight` farqi esa kartalarni turli balandlikka cho'zadi.
 * Shuning uchun qarorni karta emas, grid qabul qiladi: eng uzun qiymatga mos
 * pog'ona hammasiga birdek qo'llanadi.
 */
const MetricValueStepContext = createContext<number | null>(null);

/**
 * Ko'rsatkich kartasi — web `MetricCard` bilan bir xil tuzilma:
 * yorliq (2 qator) → qiymat → izoh (1 qator).
 *
 * Balandlik qat'iy: har karta bir xil ixcham o'lchamda. `h-full` /
 * `justify-between` ishlatilmaydi — ular bo'sh joy bilan kartani cho'zardi.
 * Yorliqqa doim ikki qator joy band qilinadi: «Bugun yakunlangan» kabi
 * uzun nomlar qirqilmasin, qisqalarida esa raqamlar bir chiziqda tursin.
 */
export function MetricCard({
  label,
  value,
  hint,
  tooltip,
  icon: Icon,
  tone = 'default',
  trend,
  onPress,
  className,
}: {
  label: string;
  value: string;
  /** Pastki qisqa izoh (masalan «Qayta yuvishga qaytgan»). */
  hint?: string;
  /** ⓘ bosganda ochiladigan batafsil tushuntirish. */
  tooltip?: string;
  icon?: LucideIcon;
  tone?: MetricTone;
  trend?: { value: string; direction: 'up' | 'down' };
  onPress?: () => void;
  className?: string;
}) {
  const colors = useThemeColors();

  const iconColor = {
    default: colors.mutedForeground,
    primary: colors.primary,
    success: colors.success,
    warning: colors.warning,
    destructive: colors.destructive,
  }[tone];

  // Grid tashqarisidagi yakka karta o'z uzunligiga qarab tanlaydi.
  const sharedStep = useContext(MetricValueStepContext);
  const { fontSize, lineHeight } = VALUE_STEPS[sharedStep ?? valueStep(value)];

  const body = (pressed: boolean) => (
    <View
      style={shadow.card}
      className={cn(
        // `overflow-hidden` YO'Q: soya bilan birga Android burchaklarga
        // qora kvadratcha chizadi. Bosilish qatlami o'zi yumaloqlanadi.
        'w-full rounded-2xl border border-border bg-card p-3.5',
        className,
      )}
    >
      {pressed ? (
        <View
          className="absolute inset-0 z-10 rounded-2xl bg-foreground/5"
          pointerEvents="none"
        />
      ) : null}

      <View className="flex-row items-start justify-between gap-2">
        <View className="h-8 min-w-0 flex-1 flex-row items-start gap-1">
          <Text
            variant="caption"
            tone="muted"
            numberOfLines={2}
            className="flex-1 leading-4"
          >
            {label}
          </Text>
          {tooltip ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={tooltip}
              hitSlop={8}
              onPress={(e) => {
                e.stopPropagation?.();
                Alert.alert(label, tooltip);
              }}
              className="mt-0.5 shrink-0"
            >
              <CircleHelp size={14} color={colors.mutedForeground} />
            </Pressable>
          ) : null}
        </View>
        {Icon ? (
          <View
            className={cn(
              'h-7 w-7 items-center justify-center rounded-lg',
              ICON_BG[tone],
            )}
          >
            <Icon size={14} color={iconColor} />
          </View>
        ) : null}
      </View>

      <Text
        numberOfLines={typeof value === 'string' && value.includes('·') ? 2 : 1}
        className="mt-1.5 font-bold text-foreground"
        style={{ fontSize, lineHeight }}
      >
        {value}
      </Text>

      {trend ? (
        <View className="mt-0.5 h-4 flex-row items-center gap-1">
          {trend.direction === 'up' ? (
            <TrendingUp size={12} color={colors.success} />
          ) : (
            <TrendingDown size={12} color={colors.destructive} />
          )}
          <Text
            variant="caption"
            tone={trend.direction === 'up' ? 'success' : 'destructive'}
            numberOfLines={1}
          >
            {trend.value}
          </Text>
        </View>
      ) : (
        <Text
          variant="caption"
          tone="muted"
          numberOfLines={1}
          className="mt-0.5 h-4 leading-4"
          style={{ opacity: hint ? 1 : 0 }}
        >
          {hint || ' '}
        </Text>
      )}
    </View>
  );

  if (!onPress) return body(false);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${label}: ${value}`}
      onPress={() => {
        void Haptics.selectionAsync();
        onPress();
      }}
      className="w-full"
    >
      {({ pressed }) => body(pressed)}
    </Pressable>
  );
}

/**
 * Fragment bitta bola sanaladi — shartli (`role === 'driver' ? <>…</>`)
 * kartalar hammasi bir ustunga tushib qolardi. Shuning uchun ochib chiqamiz.
 */
function flattenCards(children: ReactNode): ReactNode[] {
  return Children.toArray(children).flatMap((child) =>
    isValidElement(child) && child.type === Fragment
      ? flattenCards((child.props as { children?: ReactNode }).children)
      : [child],
  );
}

/** Gridning eng uzun qiymati — shrift pog'onasi shunga qarab tanlanadi. */
function sharedValueStep(items: ReactNode[]): number {
  return items.reduce<number>((step, child) => {
    if (!isValidElement(child)) return step;
    const { value } = child.props as { value?: unknown };
    return typeof value === 'string' ? Math.max(step, valueStep(value)) : step;
  }, 0);
}

/**
 * 2 ustunli to'r. Juft qatorlar — kenglik teng; balandlik kartaning o'zida
 * qat'iy (barcha MetricCard bir xil tuzilma va bir xil shrift pog'onasi).
 */
export function MetricGrid({ children }: { children: ReactNode }) {
  const items = flattenCards(children);
  const rows: ReactNode[][] = [];
  for (let i = 0; i < items.length; i += 2) {
    rows.push(items.slice(i, i + 2));
  }

  return (
    <MetricValueStepContext.Provider value={sharedValueStep(items)}>
      <View className="w-full gap-2.5">
        {rows.map((row, rowIndex) => (
          <View key={rowIndex} className="w-full flex-row gap-2.5">
            {row.map((child, colIndex) => (
              <View key={colIndex} className="min-w-0 flex-1">
                {child}
              </View>
            ))}
            {row.length === 1 ? <View className="min-w-0 flex-1" /> : null}
          </View>
        ))}
      </View>
    </MetricValueStepContext.Provider>
  );
}
