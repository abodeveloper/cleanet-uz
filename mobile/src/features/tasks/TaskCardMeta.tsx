import { Linking, Pressable, View } from 'react-native';
import { Phone, User, UserCheck, UserRound, Users } from 'lucide-react-native';
import type { DriverTask } from '@/modules/orders';
import { Text } from '~/components/ui';
import { useTranslation } from '~/i18n';
import { formatPhoneOrDash, normalizePhone } from '~/lib/phone';
import { useThemeColors } from '~/theme/ThemeProvider';

/** Xizmat nomi va o'lchov birligi. */
export function TaskCardSubject({
  serviceName,
  unitLabel,
}: {
  serviceName: string;
  unitLabel?: string | null;
}) {
  return (
    <View className="flex-row flex-wrap items-center gap-2">
      <Text variant="bodyStrong" numberOfLines={2} className="shrink">
        {serviceName}
      </Text>
      {unitLabel ? (
        <View className="rounded-md bg-primary/10 px-2 py-0.5">
          <Text variant="caption" tone="primary" className="font-semibold">
            {unitLabel}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

/** Buyurtma raqami va mijoz. */
export function TaskCardOrderRef({
  orderNumber,
  customerName,
}: {
  orderNumber: string | number;
  customerName: string;
}) {
  const colors = useThemeColors();

  return (
    <View className="flex-row flex-wrap items-center gap-2.5">
      <View className="rounded-md border border-border bg-muted/60 px-2 py-0.5">
        <Text variant="caption" className="font-mono font-semibold">
          #{orderNumber}
        </Text>
      </View>
      <View className="h-3.5 w-px bg-border" />
      <User size={13} color={colors.mutedForeground} />
      {/* 2 qatorgacha: yonida summa turganda ism «Kamola Naz…» bo'lib
          kesilardi — mijozni ismidan taniydigan haydovchi uchun yomon. */}
      <Text variant="caption" numberOfLines={2} className="min-w-0 flex-1 font-medium">
        {customerName}
      </Text>
    </View>
  );
}

/** Mijoz telefoni — bosib qo'ng'iroq qilish mumkin. */
export function TaskCardPhoneRow({ phone }: { phone?: string | null }) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const formatted = formatPhoneOrDash(phone);
  if (formatted === '—') return null;
  const tel = normalizePhone(phone ?? '');

  return (
    <Pressable
      className="flex-row items-center gap-3 rounded-xl border border-border bg-muted/20 px-3 py-2.5"
      disabled={!tel}
      onPress={() => tel && void Linking.openURL(`tel:${tel}`)}
    >
      <View className="size-8 items-center justify-center rounded-lg bg-emerald-100 dark:bg-emerald-950/50">
        <Phone size={16} color={colors.success} />
      </View>
      <View className="min-w-0 flex-1">
        <Text variant="caption" tone="muted">
          {t('common.fields.phone')}
        </Text>
        <Text variant="bodyStrong" tone={tel ? 'primary' : 'default'} numberOfLines={1}>
          {formatted}
        </Text>
      </View>
    </Pressable>
  );
}

/** Haydovchi biriktirish holati (ochiq navbat / sizga / boshqaga). */
export function DriverAssignmentHint({
  task,
  phase,
}: {
  task: DriverTask;
  phase: 'pickup' | 'delivery';
}) {
  const { t } = useTranslation();
  const colors = useThemeColors();

  type HintKind = 'pool' | 'mine' | 'other';
  let kind: HintKind | null = null;

  if (phase === 'pickup' && task.status === 'pending') {
    kind = task.isAssignedToMe ? 'mine' : task.driverId ? 'other' : 'pool';
  } else if (phase === 'delivery' && task.status === 'ready_for_delivery') {
    kind = task.isAssignedToMe
      ? 'mine'
      : task.deliveryDriverId
        ? 'other'
        : 'pool';
  }

  if (!kind) return null;

  const config = {
    pool: {
      Icon: Users,
      box: 'border-sky-200 bg-sky-50 dark:border-sky-900/50 dark:bg-sky-950/40',
      color: colors.info,
      text: t('tasks.driver.openPool'),
    },
    mine: {
      Icon: UserCheck,
      box: 'border-emerald-200 bg-emerald-50 dark:border-emerald-900/50 dark:bg-emerald-950/40',
      color: colors.success,
      text: t('tasks.driver.assignedToMe'),
    },
    other: {
      Icon: UserRound,
      box: 'border-amber-200 bg-amber-50 dark:border-amber-900/50 dark:bg-amber-950/40',
      color: colors.warning,
      text: t('tasks.driver.assignedOther'),
    },
  } satisfies Record<
    HintKind,
    {
      Icon: typeof Users;
      box: string;
      color: string;
      text: string;
    }
  >;

  const { Icon, box, color, text } = config[kind];

  return (
    <View className={`flex-row items-start gap-2.5 rounded-xl border px-3 py-2.5 ${box}`}>
      <Icon size={16} color={color} style={{ marginTop: 2 }} />
      <Text variant="body" className="flex-1 font-medium leading-snug">
        {text}
      </Text>
    </View>
  );
}
