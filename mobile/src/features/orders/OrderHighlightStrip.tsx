import { Ban, Zap } from 'lucide-react-native';
import { View } from 'react-native';
import { resolveOrderHighlightTone } from '@/modules/orders/utils/order-highlight';
import { Text } from '~/components/ui';
import { useTranslation } from '~/i18n';
import { cn } from '~/lib/utils';

/** Tezkor yoki bekor qilingan buyurtmani kartada darhol ajratib ko'rsatadi. */
export function OrderHighlightStrip({
  priority,
  status,
  priorityReason,
  className,
}: {
  priority?: string | null;
  status?: string | null;
  priorityReason?: string | null;
  className?: string;
}) {
  const { t } = useTranslation();
  const tone = resolveOrderHighlightTone({ priority, status });

  if (tone === 'destructive') {
    return (
      <View
        className={cn(
          'mb-3 flex-row items-center gap-2 rounded-xl border border-destructive/40 bg-black/40 px-3 py-2',
          className,
        )}
      >
        <Ban size={16} color="#f87171" />
        <Text variant="bodyStrong" tone="destructive">
          {t('orderHighlight.cancelled')}
        </Text>
      </View>
    );
  }

  if (tone === 'warning') {
    const reason = priorityReason?.trim();
    return (
      <View
        className={cn(
          'mb-3 flex-row items-center gap-2 rounded-xl border border-warning/40 bg-black/40 px-3 py-2',
          className,
        )}
      >
        <Zap size={16} color="#fbbf24" />
        <Text variant="bodyStrong" tone="warning" numberOfLines={2}>
          {t('orderHighlight.express')}
          {reason ? ` — ${reason}` : ''}
        </Text>
      </View>
    );
  }

  return null;
}
