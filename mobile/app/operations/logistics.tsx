import { useRouter } from 'expo-router';
import { AlertTriangle, CheckCircle2, ChevronRight, Phone, PhoneCall, Users } from 'lucide-react-native';
import { useState } from 'react';
import { Linking, Pressable, View } from 'react-native';
import type {
  DeskAttention,
  DeskTone,
  DriverDeskState,
  LogisticsDemand,
  LogisticsDriver,
  LogisticsOrderCard,
  LogisticsReport,
} from '@/modules/operations';
import {
  attentionActions,
  attentionCardNote,
  attentionIndex,
  attentionText,
  canMoveTo,
  demandText,
  deskAttention,
  deskRows,
  deskStateLabel,
  driverLoad,
  driverPresenceLabel,
  driverSideIssue,
  driverRoute,
  findOrder,
  minutesSince,
  offDuty,
  queueRows,
  stepLabel,
  todayProgress,
  useLogisticsOps,
} from '@/modules/operations';
import { formatTimeOf } from '@/modules/attendance';
import { useCallDrivers } from '@/modules/dispatch';
import { formatRemaining } from '@/modules/notifications/lib/notification-format';
import {
  Avatar,
  Button,
  Card,
  ConfirmSheet,
  Screen,
  ScreenHeader,
  Sheet,
  SkeletonMetrics,
  Text,
} from '~/components/ui';
import { AssignDriverSheet } from '~/features/operations/AssignDriverSheet';
import { useFormatDate, useTranslation } from '~/i18n';
import { cn } from '~/lib/utils';
import { useThemeColors } from '~/theme/ThemeProvider';

const L = 'operations.logistics';
const D = 'operations.logistics.desk';

/**
 * Logistika — haydovchilar nazorati (web «Logistika → Haydovchilar» bilan
 * BIR XIL tuzilish va mantiq — `modules/operations/logistics-desk.ts`):
 *  1. nima joyida emas — amallar ro'yxati;
 *  2. har haydovchi bitta qator, bosilsa uning bugungi ishi;
 *  3. hech kimga berilmagan ishlar va kimga bersa bo'ladi.
 */
export default function LogisticsScreen() {
  const { t } = useTranslation();
  const { data, isLoading, refetch, isRefetching, dataUpdatedAt } = useLogisticsOps();
  const [assignTarget, setAssignTarget] = useState<LogisticsOrderCard | null>(null);
  const [openDriverId, setOpenDriverId] = useState<string | null>(null);
  const now = dataUpdatedAt;
  const rows = data ? deskRows(data, now) : [];
  const open = rows.find((r) => r.driver.workerId === openDriverId) ?? null;

  return (
    <>
      <ScreenHeader title={t(`${L}.title`)} subtitle={t(`${D}.description`)} />

      <Screen onRefresh={() => void refetch()} refreshing={isRefetching}>
        {isLoading || !data ? (
          <SkeletonMetrics count={2} />
        ) : (
          <>
            {data.demand ? <DemandCard demand={data.demand} /> : null}
            <AttentionCard
              report={data}
              onAssign={setAssignTarget}
              onOpenDriver={setOpenDriverId}
            />
            <DriversCard report={data} rows={rows} onOpen={setOpenDriverId} />
            <QueueCard report={data} now={now} onAssign={setAssignTarget} />
          </>
        )}
      </Screen>

      <DriverSheet
        driver={open?.driver ?? null}
        state={open?.state ?? null}
        report={data ?? null}
        now={now}
        onClose={() => setOpenDriverId(null)}
        onReassign={(o) => {
          setOpenDriverId(null);
          setAssignTarget(o);
        }}
      />
      <AssignDriverSheet
        target={assignTarget}
        drivers={data?.drivers ?? []}
        onClose={() => setAssignTarget(null)}
      />
    </>
  );
}

// ─────────────── haydovchi ehtiyoji ───────────────

/**
 * «Nechta haydovchi kerak» — web `DemandStrip` bilan bir matn
 * (`demandText`): xulosa, isboti va yetmasa «Haydovchilarni chaqirish».
 */
function DemandCard({ demand }: { demand: LogisticsDemand }) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const duration = useDuration();
  const call = useCallDrivers();
  const [confirming, setConfirming] = useState(false);
  const text = demandText(demand, t, duration);
  const canCall = demand.status === 'short' && demand.callable > 0;
  const tint =
    text.tone === 'warn' ? colors.warning : text.tone === 'ok' ? colors.primary : colors.mutedForeground;
  return (
    <Card className="gap-3 p-4">
      <View className="flex-row gap-3">
        <View
          className={cn(
            'size-10 items-center justify-center rounded-lg',
            text.tone === 'warn' ? 'bg-amber-500/15' : text.tone === 'ok' ? 'bg-primary/10' : 'bg-muted',
          )}
        >
          <Users size={20} color={tint} />
        </View>
        <View className="flex-1">
          <Text variant="bodyStrong">{text.title}</Text>
          {text.detail ? (
            <Text variant="caption" tone="muted">
              {text.detail}
            </Text>
          ) : null}
        </View>
      </View>
      {canCall ? (
        <Button
          label={t('dispatch.call.action')}
          icon={PhoneCall}
          variant="outline"
          onPress={() => setConfirming(true)}
        />
      ) : null}
      <ConfirmSheet
        visible={confirming}
        onClose={() => setConfirming(false)}
        onConfirm={() => call.mutate(undefined, { onSuccess: () => setConfirming(false) })}
        title={t('dispatch.call.title')}
        description={t('dispatch.call.text', { count: demand.callable })}
        confirmLabel={t('dispatch.call.confirm', { count: demand.callable })}
        loading={call.isPending}
      />
    </Card>
  );
}

// ─────────────── umumiy bo'laklar ───────────────

const DOT: Record<DeskTone, string> = {
  bad: 'bg-red-500',
  warn: 'bg-amber-500',
  road: 'bg-sky-500',
  busy: 'bg-foreground/40',
  idle: 'bg-emerald-500',
  off: 'bg-muted-foreground/30',
};

function Dot({ tone }: { tone: DeskTone }) {
  return <View className={cn('mt-1.5 size-2 rounded-full', DOT[tone])} />;
}

function useDuration() {
  const { t } = useTranslation();
  return (m: number) => formatRemaining(m, t);
}

function usePresenceText() {
  const { t } = useTranslation();
  return (d: LogisticsDriver) => {
    const p = driverPresenceLabel(d);
    return t(p.key, { time: p.time ? formatTimeOf(p.time) : '' });
  };
}

function StateText({
  state,
  issue,
}: {
  state: DriverDeskState;
  /** Nuqta rangining sababi — hozirgi ishdan boshqa muammo (web bilan bir qoida). */
  issue?: { text: string; tone: 'bad' | 'warn' } | null;
}) {
  const { t } = useTranslation();
  const duration = useDuration();
  const o = state.order;
  return (
    <View className="flex-1 gap-0.5">
      <Text variant="body" numberOfLines={2}>
        <Text variant="bodyStrong" tone={state.tone === 'off' ? 'muted' : 'default'}>
          {deskStateLabel(t, state)}
        </Text>
        {o && state.key !== 'waiting' ? (
          <Text tone="muted">{` · #${o.orderNumber} ${o.customerName}`}</Text>
        ) : null}
      </Text>
      {state.minutes != null && state.minutes > 0 ? (
        <Text variant="caption" tone="muted">
          {t(`${D}.since`, { duration: duration(state.minutes) })}
        </Text>
      ) : null}
      {issue ? (
        <Text variant="caption" tone={issue.tone === 'bad' ? 'destructive' : 'warning'}>
          {issue.text}
        </Text>
      ) : null}
    </View>
  );
}

function CardTitle({ children }: { children: string }) {
  return (
    <Text variant="bodyStrong" className="mb-1">
      {children}
    </Text>
  );
}

// ─────────────── 1. nima joyida emas ───────────────

const ATTENTION_VISIBLE = 3;

function AttentionCard({
  report,
  onAssign,
  onOpenDriver,
}: {
  report: LogisticsReport;
  onAssign: (o: LogisticsOrderCard) => void;
  onOpenDriver: (id: string) => void;
}) {
  const { t } = useTranslation();
  const duration = useDuration();
  const colors = useThemeColors();
  const items = deskAttention(report.attention);
  // Telefonda ro'yxat qolgan ekranni ko'mib tashlamasin — eng muhim 3 tasi.
  const [expanded, setExpanded] = useState(false);
  const visible = expanded ? items : items.slice(0, ATTENTION_VISIBLE);

  if (items.length === 0) {
    return (
      <Card>
        <View className="flex-row items-center gap-3">
          <CheckCircle2 size={20} color={colors.success} />
          <View className="flex-1">
            <Text variant="bodyStrong">{t(`${D}.attention.allClear`)}</Text>
            <Text variant="caption" tone="muted">
              {t(`${D}.attention.allClearHint`)}
            </Text>
          </View>
        </View>
      </Card>
    );
  }

  return (
    <Card>
      <CardTitle>{`${t(`${D}.attention.heading`)} · ${items.length}`}</CardTitle>
      {visible.map((entry, i) => (
        <AttentionRow
          key={i}
          entry={entry}
          first={i === 0}
          report={report}
          duration={duration}
          onAssign={onAssign}
          onOpenDriver={onOpenDriver}
        />
      ))}
      {items.length > ATTENTION_VISIBLE ? (
        <Pressable
          accessibilityRole="button"
          onPress={() => setExpanded((v) => !v)}
          className="border-t border-border pt-3"
        >
          <Text variant="caption" tone="primary">
            {expanded
              ? t(`${D}.attention.less`)
              : t(`${D}.attention.more`, { count: items.length - ATTENTION_VISIBLE })}
          </Text>
        </Pressable>
      ) : null}
    </Card>
  );
}

function AttentionRow({
  entry,
  first,
  report,
  duration,
  onAssign,
  onOpenDriver,
}: {
  entry: DeskAttention;
  first: boolean;
  report: LogisticsReport;
  duration: (m: number) => string;
  onAssign: (o: LogisticsOrderCard) => void;
  onOpenDriver: (id: string) => void;
}) {
  const { t } = useTranslation();
  const router = useRouter();
  let title: string;
  let detail: string;
  let tone: DeskTone = 'bad';
  const buttons: { label: string; onPress: () => void }[] = [];
  const call = (phone: string | null | undefined) =>
    phone
      ? buttons.push({
          label: t(`${L}.attention.call`),
          onPress: () => void Linking.openURL(`tel:${phone}`),
        })
      : undefined;

  if (entry.type === 'queueOverdue') {
    title = t(`${D}.attention.queueOverdue`, { count: entry.count });
    detail = t(`${D}.attention.queueOverdueHint`);
  } else if (entry.type === 'driverOverdue') {
    title = t(`${D}.attention.driverOverdue`, {
      driver: entry.driverName,
      count: entry.orderNumbers.length,
    });
    detail = entry.orderNumbers.map((n) => `#${n}`).join(', ');
    buttons.push({ label: t(`${D}.attention.openDriver`), onPress: () => onOpenDriver(entry.driverId) });
    call(entry.driverPhone);
  } else {
    const item = entry.item;
    const text = attentionText(item, t, duration);
    title = text.title;
    detail = text.detail;
    tone = item.severity;
    const order = findOrder(report, item.orderId);
    for (const a of attentionActions(item)) {
      if (a === 'call') call(item.driverPhone);
      else if (a === 'open' && item.orderId) {
        const id = item.orderId;
        buttons.push({ label: t(`${L}.attention.open`), onPress: () => router.push(`/orders/${id}`) });
      } else if (a === 'assign' || a === 'reassign') {
        const label = a === 'assign' ? t(`${D}.attention.assign`) : t(`${L}.attention.reassign`);
        if (order) buttons.push({ label, onPress: () => onAssign(order) });
        else if (item.driverId) {
          const id = item.driverId;
          buttons.push({ label, onPress: () => onOpenDriver(id) });
        }
      }
    }
  }

  return (
    <View className={cn('gap-2 py-3', !first && 'border-t border-border')}>
      <View className="flex-row gap-2.5">
        <Dot tone={tone} />
        <View className="flex-1">
          <Text variant="body" numberOfLines={2}>
            {title}
          </Text>
          <Text variant="caption" tone="muted">
            {detail}
          </Text>
        </View>
      </View>
      {buttons.length ? (
        <View className="flex-row flex-wrap gap-2 pl-4">
          {buttons.map((b) => (
            <Button key={b.label} label={b.label} size="sm" variant="outline" onPress={b.onPress} />
          ))}
        </View>
      ) : null}
    </View>
  );
}

// ─────────────── 2. haydovchilar ───────────────

function DriversCard({
  report,
  rows,
  onOpen,
}: {
  report: LogisticsReport;
  rows: { driver: LogisticsDriver; state: DriverDeskState }[];
  onOpen: (id: string) => void;
}) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const presenceText = usePresenceText();
  const duration = useDuration();
  const off = offDuty(report);
  const working = report.drivers.filter((d) => d.presence === 'working').length;
  const notWorking = report.drivers.length - working;
  const sideIssue = (d: LogisticsDriver, state: DriverDeskState) => {
    const r = driverSideIssue(d, state, report.attention);
    if (!r) return null;
    const i = r.item;
    const note = attentionCardNote(i, t, duration) ?? attentionText(i, t, duration).detail;
    return {
      text: [
        `${i.orderNumber != null ? `#${i.orderNumber} — ` : ''}${note}`,
        r.more ? t(`${D}.drivers.moreIssues`, { count: r.more }) : null,
      ]
        .filter(Boolean)
        .join(' · '),
      tone: i.severity,
    };
  };
  const p = todayProgress(report);

  return (
    <Card>
      <CardTitle>{t(`${D}.drivers.title`)}</CardTitle>
      <Text variant="caption" tone="muted">
        {[
          t(`${D}.drivers.working`, { count: working }),
          notWorking ? t(`${D}.drivers.off`, { count: notWorking }) : null,
          p.planned > 0 ? t(`${D}.progress`, { done: p.done, planned: p.planned }) : null,
        ]
          .filter(Boolean)
          .join(' · ')}
      </Text>
      {rows.length === 0 ? (
        <Text tone="muted" className="py-4 text-center">
          {report.drivers.length ? t(`${D}.drivers.noneWorking`) : t(`${L}.noDrivers`)}
        </Text>
      ) : (
        rows.map(({ driver: d, state }) => {
          const load = driverLoad(d);
          return (
            <Pressable
              key={d.workerId}
              accessibilityRole="button"
              onPress={() => onOpen(d.workerId)}
              className="mt-2 flex-row items-start gap-3 border-t border-border pt-3 active:opacity-70"
            >
              <Avatar name={d.workerName} url={d.avatarUrl} size={36} />
              <View className="flex-1 gap-1">
                <Text variant="bodyStrong" numberOfLines={1}>
                  {d.workerName}
                </Text>
                <View className="flex-row gap-2">
                  <Dot tone={state.tone} />
                  <StateText state={state} issue={sideIssue(d, state)} />
                </View>
                {load.delivery || load.pickup ? (
                  <Text variant="caption" tone="muted">
                    {[
                      load.delivery ? t(`${D}.drivers.loadDelivery`, { count: load.delivery }) : null,
                      load.pickup ? t(`${D}.drivers.loadPickup`, { count: load.pickup }) : null,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </Text>
                ) : null}
              </View>
              <ChevronRight size={18} color={colors.mutedForeground} />
            </Pressable>
          );
        })
      )}
      {off.length ? (
        <Text variant="caption" tone="muted" className="mt-3 border-t border-border pt-3">
          {`${t(`${D}.drivers.offDuty`)}: `}
          {off.map((d) => `${d.workerName} — ${presenceText(d).toLowerCase()}`).join(' · ')}
        </Text>
      ) : null}
    </Card>
  );
}

function DriverSheet({
  driver,
  state,
  report,
  now,
  onClose,
  onReassign,
}: {
  driver: LogisticsDriver | null;
  state: DriverDeskState | null;
  report: LogisticsReport | null;
  now: number;
  onClose: () => void;
  onReassign: (o: LogisticsOrderCard) => void;
}) {
  const { t } = useTranslation();
  const router = useRouter();
  const colors = useThemeColors();
  const duration = useDuration();
  const byOrder = attentionIndex(report?.attention ?? []).byOrder;
  const route = driver ? driverRoute(driver) : [];

  return (
    <Sheet
      visible={!!driver}
      onClose={onClose}
      title={driver?.workerName}
      subtitle={driver?.vehicle?.name ?? undefined}
      snapPoints={['85%']}
      scrollable
    >
      {driver && state ? (
        <View className="gap-3">
          <View className="flex-row gap-2.5 rounded-xl border border-border px-3 py-2.5">
            <Dot tone={state.tone} />
            <StateText state={state} />
          </View>
          {driver.phone ? (
            <Button
              label={t(`${L}.attention.call`)}
              icon={Phone}
              variant="outline"
              onPress={() => void Linking.openURL(`tel:${driver.phone}`)}
            />
          ) : null}
          <Text variant="bodyStrong">{t(`${D}.panel.route`)}</Text>
          {route.length === 0 ? (
            <Text tone="muted">{t(`${D}.panel.empty`)}</Text>
          ) : (
            route.map((o) => {
              const issue = byOrder.get(o.id);
              const note =
                issue && !(issue.kind === 'driver_overdue' && o.late)
                  ? attentionCardNote(issue, t, duration)
                  : null;
              const since = minutesSince(o.since, now);
              return (
                <View key={`${o.phase}-${o.id}`} className="gap-1 rounded-xl border border-border px-3 py-2.5">
                  <Text variant="caption" tone="muted">
                    {stepLabel(t, o)}
                    {o.step !== 'assigned' && since != null ? ` · ${duration(since)}` : ''}
                  </Text>
                  <Pressable onPress={() => router.push(`/orders/${o.id}`)}>
                    <Text variant="bodyStrong" numberOfLines={1}>
                      {`#${o.orderNumber} · ${o.customerName}`}
                    </Text>
                  </Pressable>
                  {o.address ? (
                    <Text variant="caption" tone="muted" numberOfLines={1}>
                      {o.address}
                    </Text>
                  ) : null}
                  {o.late ? (
                    <Text variant="caption" tone="destructive">
                      {t(`${L}.queue.overdueBy`, {
                        duration: duration(minutesSince(o.deadlineAt ?? o.scheduledAt, now) ?? 0),
                      })}
                    </Text>
                  ) : null}
                  {note ? (
                    <View className="flex-row items-start gap-1.5">
                      <AlertTriangle size={13} color={colors.warning} />
                      <Text variant="caption" tone="warning" className="flex-1">
                        {note}
                      </Text>
                    </View>
                  ) : null}
                  {canMoveTo(o, '') ? (
                    <Button
                      label={t(`${L}.attention.reassign`)}
                      size="sm"
                      variant="ghost"
                      onPress={() => onReassign(o)}
                    />
                  ) : null}
                </View>
              );
            })
          )}
        </View>
      ) : null}
    </Sheet>
  );
}

// ─────────────── 3. berilmagan ishlar ───────────────

function QueueCard({
  report,
  now,
  onAssign,
}: {
  report: LogisticsReport;
  now: number;
  onAssign: (o: LogisticsOrderCard) => void;
}) {
  const { t } = useTranslation();
  const { formatDateTime } = useFormatDate();
  const duration = useDuration();
  const rows = queueRows(report);

  return (
    <Card>
      <CardTitle>{`${t(`${D}.queue.title`)}${rows.length ? ` · ${rows.length}` : ''}`}</CardTitle>
      {rows.length === 0 ? (
        <Text variant="caption" tone="muted">
          {t(`${D}.queue.empty`)}
        </Text>
      ) : (
        rows.map(({ order: o, suggestion }, i) => (
          <View key={`${o.phase}-${o.id}`} className={cn('gap-1.5 py-3', i > 0 && 'border-t border-border')}>
            <View className="flex-row gap-2.5">
              <Dot tone={o.late ? 'bad' : o.isUrgent ? 'warn' : 'busy'} />
              <View className="flex-1 gap-0.5">
                <Text variant="body" numberOfLines={1}>
                  {`#${o.orderNumber} · ${o.customerName}`}
                </Text>
                <Text variant="caption" tone="muted" numberOfLines={1}>
                  {[o.phase === 'pickup' ? t(`${L}.phasePickup`) : t(`${L}.phaseDelivery`), o.address]
                    .filter(Boolean)
                    .join(' · ')}
                </Text>
                <Text variant="caption" tone={o.late ? 'destructive' : 'muted'}>
                  {o.late
                    ? t(`${L}.queue.overdueBy`, {
                        duration: duration(minutesSince(o.deadlineAt ?? o.scheduledAt, now) ?? 0),
                      })
                    : o.scheduledAt
                      ? formatDateTime(o.scheduledAt)
                      : t(`${L}.queue.noTime`)}
                </Text>
              </View>
            </View>
            <View className="flex-row items-center justify-between gap-2 pl-4">
              <Text variant="caption" tone="muted" className="flex-1" numberOfLines={1}>
                {suggestion
                  ? suggestion.distanceKm != null
                    ? t(`${D}.queue.suggest`, {
                        driver: suggestion.driver.workerName,
                        km: suggestion.distanceKm.toLocaleString('ru-RU'),
                      })
                    : t(`${D}.queue.suggestFree`, { driver: suggestion.driver.workerName })
                  : ''}
              </Text>
              <Button label={t(`${D}.queue.give`)} size="sm" variant="outline" onPress={() => onAssign(o)} />
            </View>
          </View>
        ))
      )}
    </Card>
  );
}
