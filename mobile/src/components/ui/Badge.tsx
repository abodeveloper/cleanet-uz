import type { LucideIcon } from 'lucide-react-native';
import { View } from 'react-native';
import { cn } from '~/lib/utils';
import { useThemeColors } from '~/theme/ThemeProvider';
import { Text } from './Text';

export type BadgeTone =
  | 'neutral'
  | 'primary'
  | 'success'
  | 'warning'
  | 'destructive'
  | 'info';

const TONE: Record<BadgeTone, { bg: string; text: string; color: string }> = {
  neutral: {
    bg: 'bg-muted border border-border dark:border-white/10 dark:bg-black/25',
    text: 'text-muted-foreground',
    color: 'mutedForeground',
  },
  primary: {
    bg: 'bg-primary/15 border border-transparent dark:border-primary/35 dark:bg-black/30',
    text: 'text-primary',
    color: 'primary',
  },
  success: {
    bg: 'bg-success/15 border border-transparent dark:border-success/35 dark:bg-black/30',
    text: 'text-success',
    color: 'success',
  },
  warning: {
    bg: 'bg-warning/15 border border-transparent dark:border-warning/40 dark:bg-black/35',
    text: 'text-warning',
    color: 'warning',
  },
  destructive: {
    bg: 'bg-destructive/15 border border-transparent dark:border-destructive/40 dark:bg-black/35',
    text: 'text-destructive',
    color: 'destructive',
  },
  info: {
    bg: 'bg-info/15 border border-transparent dark:border-info/35 dark:bg-black/30',
    text: 'text-info',
    color: 'info',
  },
};

export function Badge({
  label,
  tone = 'neutral',
  icon: Icon,
  className,
}: {
  label: string;
  tone?: BadgeTone;
  icon?: LucideIcon;
  className?: string;
}) {
  const colors = useThemeColors();
  const style = TONE[tone];

  return (
    <View
      className={cn(
        // `shrink` — uzun yorliq (korxona nomi, rol) qator kengligidan
        // oshsa siqilsin, aks holda pilla ekrandan chiqib ketadi.
        'shrink flex-row items-center gap-1 self-start rounded-full px-2.5 py-1',
        style.bg,
        className,
      )}
    >
      {Icon ? (
        <Icon
          size={12}
          color={colors[style.color as keyof typeof colors] as string}
        />
      ) : null}
      <Text
        className={cn('shrink font-semibold text-xs', style.text)}
        numberOfLines={1}
      >
        {label}
      </Text>
    </View>
  );
}

/** Bildirishnoma/navbat soni — tab va menyu bandlarida. */
const COUNT_TONE: Record<BadgeTone, { bg: string; text: string }> = {
  neutral: { bg: 'bg-foreground/10', text: 'text-muted-foreground' },
  primary: { bg: 'bg-primary', text: 'text-primary-foreground' },
  success: { bg: 'bg-success', text: 'text-white' },
  warning: { bg: 'bg-warning', text: 'text-white' },
  destructive: { bg: 'bg-destructive', text: 'text-destructive-foreground' },
  info: { bg: 'bg-info', text: 'text-white' },
};

export function CountBadge({
  count,
  tone = 'primary',
  max = 99,
  size = 'md',
  ring = false,
}: {
  count: number;
  tone?: BadgeTone;
  max?: number;
  /** Tab ikonkasi burchagi uchun `sm`. */
  size?: 'sm' | 'md';
  /**
   * Ikonka ustiga tushadigan badge uchun panel rangidagi halqa: usti-ustiga
   * tushgan ikki shakl bir-biridan ajralib turadi (iOS/Android odati).
   */
  ring?: boolean;
}) {
  if (count <= 0) return null;
  const style = COUNT_TONE[tone];
  const compact = size === 'sm';

  return (
    <View
      className={cn(
        'items-center justify-center rounded-full',
        compact ? 'h-4 min-w-4 px-1' : 'h-5 min-w-5 px-1.5',
        // Halqa qalinligi ichkariga yeydi, shuning uchun o'lcham kattaroq.
        ring && compact && 'h-[18px] min-w-[18px] border-2 border-card',
        ring && !compact && 'h-[22px] min-w-[22px] border-2 border-card',
        style.bg,
      )}
    >
      <Text
        className={cn(
          'font-bold leading-none',
          compact ? 'text-[10px]' : 'text-2xs leading-5',
          style.text,
        )}
      >
        {count > max ? `${max}+` : count}
      </Text>
    </View>
  );
}

/**
 * Buyurtma holati uchun rang — web `role-tone`/status ranglariga mos.
 * Bitta joyda: jadval, karta va tafsilot bir xil rang ko'rsatsin.
 */
export function statusTone(status: string): BadgeTone {
  switch (status) {
    case 'completed':
      return 'success';
    case 'cancelled':
      return 'destructive';
    case 'pending':
    case 'pending_intake':
    case 'pending_storage':
      return 'warning';
    case 'washing':
    case 'packaging':
    case 'in_transit':
    case 'out_for_delivery':
      return 'info';
    case 'ready_for_delivery':
    case 'packaged':
    case 'washed':
      return 'primary';
    default:
      return 'neutral';
  }
}

export function paymentTone(status: string): BadgeTone {
  switch (status) {
    case 'paid':
      return 'success';
    case 'partial':
      return 'warning';
    case 'unpaid':
      return 'destructive';
    default:
      return 'neutral';
  }
}
