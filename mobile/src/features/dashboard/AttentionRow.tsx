import { CheckCircle2 } from 'lucide-react-native';
import type { ComponentType } from 'react';
import { ListRow, Text } from '~/components/ui';
import { formatNumber } from '~/lib/format';
import { useThemeColors } from '~/theme/ThemeProvider';

/**
 * Dashboard «e'tibor» qatori — barcha rollar uchun bitta komponent.
 * Bo'sh = yashil belgi; bor = son (+ ixtiyoriy summa).
 */
export function AttentionRow({
  label,
  count,
  amount,
  icon,
  emptyLabel,
  tone = 'warning',
  onPress,
  tooltip,
}: {
  label: string;
  count: number;
  amount?: string;
  icon: ComponentType<{ size?: number; color?: string }>;
  emptyLabel?: string;
  tone?: 'warning' | 'destructive';
  onPress: () => void;
  tooltip?: string;
}) {
  const colors = useThemeColors();
  const settled = count === 0;

  return (
    <ListRow
      title={label}
      subtitle={settled ? emptyLabel : amount}
      icon={icon as never}
      iconTone={settled ? 'success' : tone}
      tooltip={tooltip}
      onPress={onPress}
      right={
        settled ? (
          <CheckCircle2 size={18} color={colors.success} />
        ) : (
          <Text
            variant="subheading"
            tone={tone === 'destructive' ? 'destructive' : 'warning'}
          >
            {formatNumber(count)}
          </Text>
        )
      }
    />
  );
}

/** @deprecated Import `SectionLabel` from `HeroActionCard` — re-export for old imports. */
export { SectionLabel } from '~/features/dashboard/HeroActionCard';
