import { Ban, TriangleAlert, Zap } from 'lucide-react-native';
import { View } from 'react-native';
import { resolveOrderHighlightTone } from '@/modules/orders/utils/order-highlight';
import { Text } from '~/components/ui';
import { useTranslation } from '~/i18n';
import { cn } from '~/lib/utils';

/**
 * Shoshilinch / tezkor / bekor qilingan buyurtmani kartada darhol ajratadi.
 * Shoshilinch turdan mustaqil — tezkor buyurtma ham shoshilinch bo'lishi
 * mumkin va bunda qizil (kuchliroq belgi) g'olib chiqadi.
 */
export function OrderHighlightStrip({
  orderType,
  isUrgent,
  status,
  urgentReason,
  className,
}: {
  orderType?: string | null;
  isUrgent?: boolean | null;
  status?: string | null;
  urgentReason?: string | null;
  className?: string;
}) {
  const { t } = useTranslation();
  const tone = resolveOrderHighlightTone({ orderType, isUrgent, status });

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

  if (tone === 'critical') {
    const reason = urgentReason?.trim();
    return (
      <View
        className={cn(
          'mb-3 flex-row items-center gap-2 rounded-xl border border-destructive/40 bg-black/40 px-3 py-2',
          className,
        )}
      >
        <TriangleAlert size={16} color="#f87171" />
        <Text variant="bodyStrong" tone="destructive" numberOfLines={2}>
          {t('orderHighlight.urgent')}
          {reason ? ` — ${reason}` : ''}
        </Text>
      </View>
    );
  }

  if (tone === 'warning') {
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
        </Text>
      </View>
    );
  }

  return null;
}
