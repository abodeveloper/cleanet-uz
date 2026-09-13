import { useWindowDimensions, View } from 'react-native';
import {
  CheckCircle2,
  Droplets,
  ListOrdered,
  LoaderCircle,
  PackageCheck,
  PackageOpen,
  type LucideIcon,
} from 'lucide-react-native';
import type { QueueOrderProgressView } from '@/modules/orders';
import { Text } from '~/components/ui';
import { useTranslation } from '~/i18n';
import { useThemeColors } from '~/theme/ThemeProvider';
import { cn } from '~/lib/utils';

type ProgressTone = 'done' | 'active' | 'ready' | 'upstream' | 'waiting';

type ProgressStatItem = {
  icon: LucideIcon;
  label: string;
  tone: ProgressTone;
};

/**
 * Sex kartasidagi buyurtma buyumlari progressi (web dagi bilan bir xil
 * ma'lumot, mobil uslub).
 */
export function OrderItemProgress({
  view,
  className,
}: {
  view: QueueOrderProgressView;
  className?: string;
}) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const { width } = useWindowDimensions();
  const donePct = Math.round(view.doneRatio * 1000) / 10;
  const activePct =
    Math.round((view.progressedRatio - view.doneRatio) * 1000) / 10;

  const isWash = view.side === 'wash';
  const doneKey = isWash
    ? 'tasks.queue.orderProgressDoneWash'
    : 'tasks.queue.orderProgressDonePack';
  const activeKey = isWash
    ? 'tasks.queue.orderProgressActiveWash'
    : 'tasks.queue.orderProgressActivePack';

  // Qadoqlash: qadoqlandi = ✓, qadoqlanmoqda = PackageOpen, tayyor = PackageCheck.
  const DoneIcon =
    !isWash || view.done > 0 ? CheckCircle2 : Droplets;
  const ActiveIcon = isWash ? LoaderCircle : PackageOpen;

  const stats: ProgressStatItem[] = [
    {
      icon: DoneIcon,
      label: t(doneKey, { count: String(view.done) }),
      tone: 'done',
    },
  ];
  if (view.active > 0) {
    stats.push({
      icon: ActiveIcon,
      label: t(activeKey, { count: String(view.active) }),
      tone: 'active',
    });
  }

  if (isWash) {
    if (view.waiting > 0) {
      stats.push({
        icon: ListOrdered,
        label: t('tasks.queue.orderProgressWaitingWash', {
          count: String(view.waiting),
        }),
        tone: 'waiting',
      });
    }
  } else {
    if (view.ready > 0) {
      stats.push({
        icon: PackageCheck,
        label: t('tasks.queue.orderProgressReadyPack', {
          count: String(view.ready),
        }),
        tone: 'ready',
      });
    }
    if (view.upstream > 0) {
      stats.push({
        icon: Droplets,
        label: t('tasks.queue.orderProgressUpstreamPack', {
          count: String(view.upstream),
        }),
        tone: 'upstream',
      });
    }
  }

  const count = stats.length;
  const sideBySide =
    (count === 2 && width >= 380) ||
    (count === 3 && width >= 480) ||
    (count >= 4 && width >= 380);

  return (
    <View
      className={cn(
        'min-w-0 rounded-xl border border-border bg-muted/40 px-3 py-2.5',
        className,
      )}
    >
      <View className="flex-row items-center justify-between gap-3">
        <Text
          variant="label"
          numberOfLines={1}
          className="min-w-0 flex-1 text-foreground"
        >
          {t('tasks.queue.orderProgressHeading')}
        </Text>
        <Text variant="label" className="shrink-0 font-semibold tabular-nums">
          {view.done}
          <Text variant="label" tone="muted">
            /{view.total}
          </Text>
        </Text>
      </View>

      <View className="mt-2 h-2 overflow-hidden rounded-full bg-background">
        <View className="h-full flex-row">
          {donePct > 0 ? (
            <View
              style={{
                width: `${donePct}%`,
                backgroundColor: colors.primary,
              }}
              className="h-full"
            />
          ) : null}
          {activePct > 0 ? (
            <View
              style={{
                width: `${activePct}%`,
                backgroundColor: colors.primary,
                opacity: 0.45,
              }}
              className="h-full"
            />
          ) : null}
        </View>
      </View>

      <View
        className={cn(
          'mt-2.5 gap-2',
          sideBySide ? 'flex-row flex-wrap' : 'flex-col',
        )}
      >
        {stats.map((stat) => (
          <View
            key={stat.tone}
            className={cn(
              'min-w-0',
              sideBySide
                ? count >= 4
                  ? 'w-[48%] flex-grow'
                  : 'flex-1'
                : 'w-full',
            )}
            style={
              sideBySide && count >= 4
                ? { flexBasis: '47%', maxWidth: '48%' }
                : undefined
            }
          >
            <ProgressStat {...stat} colors={colors} />
          </View>
        ))}
      </View>
    </View>
  );
}

function ProgressStat({
  icon: Icon,
  label,
  tone,
  colors,
}: ProgressStatItem & {
  colors: ReturnType<typeof useThemeColors>;
}) {
  const iconColor =
    tone === 'done'
      ? colors.success
      : tone === 'active'
        ? colors.primary
        : tone === 'ready'
          ? colors.info
          : colors.mutedForeground;

  return (
    <View
      className={cn(
        'w-full flex-row items-center justify-center gap-1.5 rounded-xl border px-2.5 py-1.5',
        tone === 'done' && 'border-success/35 bg-success/15',
        tone === 'active' && 'border-primary/35 bg-primary/15',
        tone === 'ready' && 'border-info/35 bg-info/15',
        (tone === 'waiting' || tone === 'upstream') &&
          'border-border bg-background',
      )}
    >
      <Icon size={14} color={iconColor} />
      <Text
        variant="label"
        numberOfLines={1}
        tone={
          tone === 'done'
            ? 'success'
            : tone === 'active'
              ? 'primary'
              : 'muted'
        }
        className={cn(
          'min-w-0 shrink tabular-nums',
          tone === 'ready' && 'text-info',
        )}
      >
        {label}
      </Text>
    </View>
  );
}
