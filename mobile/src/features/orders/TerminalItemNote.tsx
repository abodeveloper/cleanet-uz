import { View } from 'react-native';
import {
  Ban,
  PackageX,
  TriangleAlert,
  type LucideIcon,
} from 'lucide-react-native';
import {
  resolveTerminalItem,
  type TerminalItemKind,
  type TerminalItemSource,
} from '@/modules/orders/utils/terminal-item';
import { usefulLossReason } from '@/modules/losses';
import { useLabels, useTranslation } from '~/i18n';
import { Badge, Text } from '~/components/ui';
import type { BadgeTone } from '~/components/ui/Badge';
import { cn } from '~/lib/utils';

/**
 * CHIQIB KETGAN BUYUM mobil ekranda — web bilan BITTA manba
 * (`resolveTerminalItem` + `usefulLossReason`).
 *
 * Jadval/kartada uzun izoh YO'Q: belgi holatni aytadi, summa ustuni
 * «hisobga kirmaydi» deb yozadi. Faqat foydali sabab yoki (umumiy
 * yo'qotishda) qisqa bosqich izi.
 */
const KIND_ICON: Record<TerminalItemKind, LucideIcon> = {
  not_arrived: TriangleAlert,
  missing_at_dispatch: PackageX,
  lost: PackageX,
  cancelled: Ban,
};

const KIND_TONE: Record<TerminalItemKind, BadgeTone> = {
  not_arrived: 'warning',
  missing_at_dispatch: 'destructive',
  lost: 'destructive',
  cancelled: 'neutral',
};

function useTerminalItemView(item: TerminalItemSource) {
  const { t } = useTranslation();
  const { orderStatus } = useLabels();
  const view = resolveTerminalItem(item);

  if (!view) return null;

  const stage = view.fromStatus
    ? ((orderStatus as Record<string, string>)[view.fromStatus] ??
      view.fromStatus)
    : null;

  const reason = usefulLossReason(view.reason);
  const stageHint =
    !reason && view.kind === 'lost' && stage
      ? t('orderDetail.itemRemoval.state.lost.stageOnly', { stage })
      : null;

  return {
    ...view,
    label: t(view.labelKey),
    reason,
    stageHint,
  };
}

export function TerminalItemBadge({ item }: { item: TerminalItemSource }) {
  const view = useTerminalItemView(item);
  if (!view) return null;

  return (
    <Badge
      label={view.label}
      tone={KIND_TONE[view.kind]}
      icon={KIND_ICON[view.kind]}
    />
  );
}

/** Belgi ostida faqat foydali sabab yoki bosqich — aks holda hech narsa. */
export function TerminalItemNote({
  item,
  className,
}: {
  item: TerminalItemSource;
  className?: string;
}) {
  const { t } = useTranslation();
  const view = useTerminalItemView(item);
  if (!view) return null;
  if (!view.reason && !view.stageHint) return null;

  return (
    <View className={cn('gap-0.5', className)}>
      {view.reason ? (
        <Text variant="caption" tone="muted" className="leading-4">
          <Text variant="caption" className="font-semibold leading-4">
            {t('orderDetail.itemRemoval.state.reasonLabel')}:{' '}
          </Text>
          {view.reason}
        </Text>
      ) : null}
      {view.stageHint ? (
        <Text variant="caption" tone="muted" className="leading-4">
          {view.stageHint}
        </Text>
      ) : null}
    </View>
  );
}
