import { useState, type ReactNode } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  Clock,
  ListOrdered,
  CalendarClock,
  MapPin,
  Moon,
  PauseCircle,
  Phone,
  Route,
  Timer,
} from 'lucide-react-native';
import { Linking, Pressable, View } from 'react-native';
import type { DriverTask } from '@/modules/orders';
import { useOptimizeDriverStops } from '@/modules/orders';
import {
  planMatchesOrder,
  routeFacts,
  routeHeadline,
  routeHowItems,
  routeLateItems,
  routeOptimizeResult,
  routeOrderSource,
  type RouteEstimate,
} from '@/modules/orders/utils/driver-route-plan';
import { Button, Callout, Text } from '~/components/ui';
import { useFormatDate, useTranslation } from '~/i18n';
import { useThemeColors } from '~/theme/ThemeProvider';
import { DriverRescheduleSheet } from './DriverRescheduleSheet';
import type { DispatchLeg } from '@/modules/dispatch';

const FACT_ICON = {
  from: MapPin,
  stop: Timer,
  order: ListOrdered,
  afterHours: Moon,
  plan: CalendarClock,
  pause: PauseCircle,
  mode: AlertTriangle,
} as const;

/**
 * Ro'yxat tepasidagi REYS SARLAVHASI — web `DriverTasksList` bilan bir xil
 * model: avval oddiy gap («7 ta mijoz», qachon tugaydi), ostida hisob
 * qoidalari alohida qatorda (qayerdan hisoblandi, manzilda qancha turish,
 * tartib kimniki), eng pastda ochiladigan batafsil izoh. «Optimal tartib»
 * bosilganda yuklanish va natija (nima o'zgardi) ko'rinadi.
 */
export function DriverRouteOptimizeBar({
  phase,
  tasks,
  plan,
  mixed,
}: {
  phase: 'pickup' | 'delivery';
  tasks: DriverTask[];
  plan: RouteEstimate | undefined;
  /**
   * «Bugungi reys» (olib kelish + yetkazish): optimallash umumiy navbatda,
   * har manzil o'z turida, sarlavha ostida tartib tanlovi (web bilan bir xil).
   */
  mixed?: {
    phaseOf: (task: DriverTask) => 'pickup' | 'delivery';
    manual: boolean;
    pending: boolean;
    run: (done: (orderKey: string) => void) => void;
    extra: ReactNode;
    /** Reysning to'liq tartibi (sex to'xtashi ham) — natija shu bilan solishtiriladi. */
    orderIds?: string[];
    /** Boshqa reys tartibi kamroq kechiktirsa — o'sha tartibga o'tish. */
    switchMode?: (mode: 'delivery_first' | 'mixed' | 'pickup_first') => void;
  };
}) {
  const { t } = useTranslation();
  const { formatDateTime } = useFormatDate();
  const colors = useThemeColors();
  const optimize = useOptimizeDriverStops(phase);
  const [howOpen, setHowOpen] = useState(false);
  const [optimized, setOptimized] = useState<{
    before: RouteEstimate['summary'];
    orderKey: string;
  } | null>(null);
  const [reschedule, setReschedule] = useState<{
    id: string;
    leg: DispatchLeg;
  } | null>(null);

  const headline = routeHeadline(t, tasks.length, plan);
  const facts = routeFacts(
    t,
    plan,
    mixed ? (mixed.manual ? 'custom' : 'default') : routeOrderSource(tasks, phase),
  );
  const pending = mixed ? mixed.pending : optimize.isPending;
  const orderIds = mixed?.orderIds ?? tasks.map((x) => x.id);
  const result =
    optimized &&
    plan &&
    optimized.orderKey === orderIds.join(',') &&
    planMatchesOrder(plan, orderIds)
      ? routeOptimizeResult(t, optimized.before)
      : null;
  const same = result === t('tasks.driver.routeOptimizedSame');
  const runOptimize = () => {
    const before = plan?.summary ?? null;
    setOptimized(null);
    if (mixed) {
      mixed.run((orderKey) => {
        if (before) setOptimized({ before, orderKey });
      });
      return;
    }
    optimize.mutate(undefined, {
      onSuccess: (res) => {
        if (before && res?.orderIds?.length) {
          setOptimized({ before, orderKey: res.orderIds.join(',') });
        }
      },
    });
  };
  const lateItems = routeLateItems(t, tasks, plan, mixed ? mixed.phaseOf : phase, formatDateTime);

  return (
    <View className="gap-2 pb-3">
      <View className="rounded-2xl border border-border bg-card">
        <View className="gap-3 p-3">
          <View className="flex-row items-start gap-3">
            <View className="size-9 items-center justify-center rounded-lg bg-primary/10">
              <Route size={18} color={colors.primary} />
            </View>
            <View className="flex-1">
              <Text className="font-semibold">{headline.title}</Text>
              {headline.finish ? (
                <Text variant="caption" tone="muted">
                  {headline.finish}
                </Text>
              ) : null}
            </View>
          </View>
          <Button
            label={t(
              pending ? 'tasks.driver.routeOptimizing' : 'tasks.driver.routeOptimize',
            )}
            icon={Route}
            variant="outline"
            size="sm"
            fullWidth
            loading={pending}
            disabled={tasks.length < 2}
            onPress={runOptimize}
          />
        </View>
        {mixed ? <View className="border-t border-border p-3">{mixed.extra}</View> : null}
        <View className="gap-2 border-t border-border p-3">
          {facts.map((f) => {
            const Icon =
              f.tone === 'best' ? CheckCircle2 : f.tone === 'worse' ? AlertTriangle : FACT_ICON[f.kind];
            const color =
              f.tone === 'best'
                ? colors.primary
                : f.tone === 'worse'
                  ? colors.warning
                  : colors.mutedForeground;
            return (
              <View key={f.kind} className="gap-2">
                <View className="flex-row items-center gap-2">
                  <Icon size={15} color={color} />
                  <Text variant="caption" tone={f.tone ? undefined : 'muted'} className="flex-1">
                    {f.text}
                  </Text>
                </View>
                {/* Tavsiyadan chetga chiqilgan — bir bosishda qaytarish. */}
                {f.tone === 'worse' ? (
                  <Button
                    label={
                      f.kind === 'mode'
                        ? t('tasks.driver.routeSwitchMode')
                        : t('tasks.driver.routeApplyRecommended')
                    }
                    variant="outline"
                    size="sm"
                    disabled={pending}
                    onPress={() =>
                      f.kind === 'mode' && f.mode && mixed?.switchMode
                        ? mixed.switchMode(f.mode)
                        : runOptimize()
                    }
                  />
                ) : null}
              </View>
            );
          })}
          <Pressable
            onPress={() => setHowOpen((v) => !v)}
            accessibilityRole="button"
            accessibilityState={{ expanded: howOpen }}
            className="min-h-11 flex-row items-center gap-1.5"
          >
            <View style={{ transform: [{ rotate: howOpen ? '180deg' : '0deg' }] }}>
              <ChevronDown size={16} color={colors.primary} />
            </View>
            <Text variant="caption" className="font-medium text-primary">
              {t('tasks.driver.routeHowTitle')}
            </Text>
          </Pressable>
          {howOpen ? (
            <View className="gap-2.5 rounded-xl bg-muted/40 p-3">
              {routeHowItems(
                t,
                plan?.summary.stopMinutes ?? 10,
                mixed ? { byLeg: plan?.summary.stopMinutesByLeg } : undefined,
              ).map((item, i) => (
                <View key={item.title} className="flex-row gap-2.5">
                  <View className="mt-0.5 size-5 items-center justify-center rounded-full bg-primary/10">
                    <Text variant="caption" className="font-semibold text-primary">
                      {i + 1}
                    </Text>
                  </View>
                  <Text variant="caption" className="flex-1">
                    <Text variant="caption" className="font-medium">
                      {item.title}.{' '}
                    </Text>
                    <Text variant="caption" tone="muted">
                      {item.text}
                    </Text>
                  </Text>
                </View>
              ))}
            </View>
          ) : null}
        </View>
      </View>
      {result ? (
        <Callout
          tone="primary"
          icon={CheckCircle2}
          title={same ? result : t('tasks.driver.routeOptimizedTitle')}
          description={same ? undefined : result}
        />
      ) : null}
      {lateItems.length > 0 ? (
        <Callout tone="warning" icon={Clock} title={t('tasks.driver.routeLateTitle')}>
          {/* Har buyurtma alohida qator va qo'ng'iroq shu yerda (web bilan bir xil). */}
          <View className="gap-2">
            {lateItems.map((item) => (
              <View
                key={item.id}
                className="flex-row items-center gap-3 rounded-xl bg-card/70 px-3 py-2.5"
              >
                <View className="min-w-0 flex-1 gap-0.5">
                  <Text variant="bodyStrong" numberOfLines={1}>
                    #{item.number} · {item.customer ?? '—'}
                  </Text>
                  <Text variant="caption" tone="muted">
                    {item.agreed}
                  </Text>
                  <Text variant="caption" tone="muted">
                    {item.eta}
                    {item.lateBy ? (
                      <Text variant="caption" className="font-semibold text-destructive">
                        {' · '}
                        {item.lateBy}
                      </Text>
                    ) : null}
                  </Text>
                </View>
                <View className="shrink-0 gap-1.5">
                  {item.phone ? (
                    <Button
                      label={t('tasks.driver.callShort')}
                      icon={Phone}
                      variant="outline"
                      size="sm"
                      onPress={() => void Linking.openURL(`tel:${item.phone}`)}
                    />
                  ) : null}
                  <Button
                    label={t('dispatch.reschedule.action')}
                    icon={CalendarClock}
                    variant="outline"
                    size="sm"
                    onPress={() => setReschedule({ id: item.id, leg: item.phase })}
                  />
                </View>
              </View>
            ))}
          </View>
        </Callout>
      ) : null}
      {reschedule ? (
        <DriverRescheduleSheet
          visible
          onClose={() => setReschedule(null)}
          orderId={reschedule.id}
          leg={reschedule.leg}
        />
      ) : null}
    </View>
  );
}
