import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { useRouter } from 'expo-router';
import { AlertTriangle, CheckCircle2, ChevronLeft, ChevronRight, Info } from 'lucide-react-native';
import {
  kmText,
  shiftMonth,
  useVehicleReport,
  vehicleDurationText,
  vehicleReportVerdict,
  type VehicleMonthReport,
} from '@/modules/driver-tracking';
import {
  Card,
  CardHeader,
  IconButton,
  MetricCard,
  MetricGrid,
  Screen,
  ScreenHeader,
  SkeletonList,
  StatRow,
  Text,
} from '~/components/ui';
import { useFormatDate, useTranslation } from '~/i18n';
import { canAccessVehicles } from '~/lib/role-access';
import { useCurrentRole } from '~/stores/auth-store';

const thisMonth = () => new Date(Date.now() + 5 * 3600_000).toISOString().slice(0, 7);

/**
 * Oylik mashinalar hisoboti — web «Hisobot» bilan bir manba va bir hukm
 * (`vehicleReportVerdict`): avval xulosa so'z bilan, keyin raqamlar,
 * mashinalar va haydovchilar. Mobilda jadval o'rniga karta.
 */
export default function VehicleReportScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const role = useCurrentRole();
  const { formatMonth, formatDateAbsolute } = useFormatDate();
  const [month, setMonth] = useState(thisMonth);
  const { data, isLoading, refetch, isRefetching } = useVehicleReport(month);
  const coarse = (m: number | null) => vehicleDurationText(t, m, true);
  const [y, m] = month.split('-').map(Number);

  useEffect(() => {
    if (role && !canAccessVehicles(role)) router.replace('/');
  }, [role, router]);

  const verdict = data ? vehicleReportVerdict(data) : null;
  const issues = data ? data.totals.overspeed + data.totals.afterHours + data.totals.powerCut : 0;

  return (
    <>
      <ScreenHeader title={t('vehicles.tabs.report')} onBack={() => router.back()} />
      <Screen onRefresh={() => void refetch()} refreshing={isRefetching}>
        <View className="flex-row items-center justify-between">
          <IconButton
            icon={ChevronLeft}
            accessibilityLabel={t('attendance.timesheet.prevMonth')}
            onPress={() => setMonth(shiftMonth(month, -1))}
          />
          <Text variant="bodyStrong" className="capitalize">
            {formatMonth(y, m - 1)}
          </Text>
          <IconButton
            icon={ChevronRight}
            accessibilityLabel={t('attendance.timesheet.nextMonth')}
            onPress={() => setMonth(shiftMonth(month, 1))}
            disabled={month >= thisMonth()}
          />
        </View>

        {isLoading || !data || !verdict ? (
          <SkeletonList count={4} />
        ) : (
          <>
            <Card className="gap-1">
              <CardHeader
                icon={verdict.tone === 'ok' ? CheckCircle2 : verdict.tone === 'warn' ? AlertTriangle : Info}
                iconTone={verdict.tone === 'ok' ? 'success' : verdict.tone === 'warn' ? 'warning' : 'muted'}
                title={
                  verdict.empty
                    ? t('vehicles.report.empty')
                    : t('vehicles.report.verdict', {
                        count: verdict.activeVehicles,
                        km: kmText(data.totals.distanceKm),
                      })
                }
              />
              {!verdict.empty ? (
                <Text tone="muted">
                  {verdict.issues.length === 0
                    ? t('vehicles.report.noIssues')
                    : verdict.issues
                        .map((i) =>
                          i.key === 'unassigned'
                            ? t('vehicles.report.issue.unassigned', { km: kmText(i.count) })
                            : t(`vehicles.report.issue.${i.key}`, { count: i.count }),
                        )
                        .join(' · ')}
                </Text>
              ) : null}
              {data.dataFrom && data.dataFrom.slice(0, 7) === month && data.dataFrom > `${month}-01` ? (
                <Text variant="caption" tone="muted">
                  {t('vehicles.report.dataFrom', { date: formatDateAbsolute(data.dataFrom) })}
                </Text>
              ) : null}
            </Card>

            {!verdict.empty ? (
              <>
                <MetricGrid>
                  <MetricCard label={t('vehicles.report.metric.distance')} value={kmText(data.totals.distanceKm)} />
                  <MetricCard label={t('vehicles.report.metric.moving')} value={coarse(data.totals.movingMinutes)} />
                  <MetricCard
                    label={t('vehicles.report.metric.idle')}
                    value={coarse(data.totals.idleMinutes)}
                    hint={t('vehicles.report.metric.idleSub')}
                    tone={(data.totals.idleMinutes ?? 0) >= 120 ? 'warning' : 'default'}
                  />
                  <MetricCard
                    label={t('vehicles.report.metric.issues')}
                    value={String(issues)}
                    tone={issues > 0 ? 'warning' : 'default'}
                  />
                </MetricGrid>
                <VehiclesCard report={data} onOpen={(id) => router.push(`/vehicles/${id}`)} />
                <DriversCard report={data} />
              </>
            ) : null}
          </>
        )}
      </Screen>
    </>
  );
}

function VehiclesCard({ report, onOpen }: { report: VehicleMonthReport; onOpen: (id: string) => void }) {
  const { t } = useTranslation();
  const coarse = (m: number | null) => vehicleDurationText(t, m, true);
  return (
    <Card className="gap-3">
      <CardHeader title={t('vehicles.report.byVehicle')} />
      {report.vehicles.map((v, index) => {
        const notes = [
          ...(['overspeed', 'afterHours', 'powerCut'] as const)
            .filter((k) => v.events[k] > 0)
            .map((k) => t(`vehicles.report.issue.${k}`, { count: v.events[k] })),
          ...(v.unassignedKm > 0 ? [t('vehicles.report.issue.unassigned', { km: kmText(v.unassignedKm) })] : []),
        ];
        return (
          <View key={v.id} className={index > 0 ? 'gap-1 border-t border-border pt-3' : 'gap-1'}>
            <StatRow
              label={v.plateNumber ? `${v.name} · ${v.plateNumber}` : v.name}
              value={kmText(v.distanceKm)}
              action={
                <IconButton
                  icon={ChevronRight}
                  size={32}
                  accessibilityLabel={v.name}
                  onPress={() => onOpen(v.id)}
                />
              }
            />
            <Text variant="caption" tone="muted">
              {[
                `${t('vehicles.report.col.moving')}: ${coarse(v.movingMinutes)}`,
                `${t('vehicles.report.col.idle')}: ${coarse(v.idleMinutes)}`,
                `${t('vehicles.report.col.days')}: ${v.activeDays}`,
              ].join(' · ')}
            </Text>
            {notes.length > 0 ? (
              <Text variant="caption" tone="warning">
                {notes.join(' · ')}
              </Text>
            ) : null}
          </View>
        );
      })}
    </Card>
  );
}

function DriversCard({ report }: { report: VehicleMonthReport }) {
  const { t } = useTranslation();
  const coarse = (m: number | null) => vehicleDurationText(t, m, true);
  if (report.drivers.length === 0 && report.totals.unassignedKm === 0) return null;
  return (
    <Card className="gap-3">
      <CardHeader title={t('vehicles.report.byDriver')} />
      {report.drivers.map((d) => (
        <View key={d.id} className="gap-1">
          <StatRow label={d.name} value={kmText(d.distanceKm)} />
          <Text variant="caption" tone="muted">
            {[
              `${t('vehicles.report.col.moving')}: ${coarse(d.movingMinutes)}`,
              `${t('vehicles.report.col.days')}: ${d.activeDays}`,
              d.vehicles.join(', '),
            ].join(' · ')}
          </Text>
        </View>
      ))}
      {report.totals.unassignedKm > 0 ? (
        <View className="gap-1">
          <StatRow
            label={t('vehicles.report.unassignedRow')}
            tone="warning"
            value={kmText(report.totals.unassignedKm)}
          />
          <Text variant="caption" tone="muted">
            {t('vehicles.report.unassignedHint')}
          </Text>
        </View>
      ) : null}
    </Card>
  );
}
