import { useState } from 'react';
import { Link } from 'react-router-dom';
import { CalendarCheck2, Pencil } from 'lucide-react';
import { useTranslation } from '@/i18n';
import { InfoCallout, LoadingState } from '@/components/common';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { cn } from '@/lib/utils';
import {
  formatMinuteOfDay,
  hasOwnHours,
  useAttendanceStaff,
} from '@/modules/attendance';
import {
  AttendanceScheduleDialog,
  type AttendanceScheduleTarget,
} from './AttendanceScheduleDialog';
import { AttendanceMyMonth } from './AttendanceMyMonth';

/**
 * Xodim sahifasidagi «Davomat» tabi: shu xodimning QOIDALARI (ish vaqti,
 * joy tekshiruvi, yuzi bormi) va OYI — «Oy bo'yicha» dagi o'sha kalendar.
 * Ilgari xodim haqida savol tug'ilganda rahbar uning sahifasini ochar,
 * davomatni esa boshqa bo'limdan qayta izlardi.
 *
 * Yangi ekran YOZILMAGAN: oy — `AttendanceMyMonth` (`person` bilan),
 * jadval oynasi — `AttendanceScheduleDialog`. Bir narsa ikki joyda ikki
 * xil chizilmasin.
 */
export function UserAttendancePanel({
  userId,
  fullName,
  isAdmin,
}: {
  userId: string;
  fullName: string;
  isAdmin: boolean;
}) {
  const { t } = useTranslation();
  const { data, isLoading } = useAttendanceStaff(userId);
  const [scheduling, setScheduling] = useState<AttendanceScheduleTarget | null>(null);

  if (isLoading || !data) return <LoadingState />;

  if (!data.enabled) {
    return (
      <InfoCallout tone="info">
        {t('attendance.person.notEnabled')}{' '}
        {isAdmin && (
          <Link to="/settings?tab=attendance" className="font-medium underline">
            {t('attendance.person.enableLink')}
          </Link>
        )}
      </InfoCallout>
    );
  }
  if (data.ownerRole) {
    return <InfoCallout tone="info">{t('attendance.person.owner')}</InfoCallout>;
  }

  const own = data.schedule;
  const exempt = own?.exempt === true;
  const custom = !exempt && hasOwnHours(own);
  const days = data.effective.workDays.map((d) => t(`attendance.weekdays.${d}`)).join(', ');

  const rows: { label: string; value: string; sub?: string | null; tone?: 'warn' | 'muted' }[] = [
    exempt
      ? { label: t('attendance.person.status'), value: t('attendance.schedule.exemptShort'), sub: t('attendance.schedule.exemptHint'), tone: 'muted' }
      : {
          label: t('attendance.person.hours'),
          value: `${formatMinuteOfDay(data.effective.workStart)}–${formatMinuteOfDay(data.effective.workEnd)}`,
          sub: `${days} · ${custom ? t('attendance.schedule.ownNow') : t('attendance.schedule.companyNow')}`,
        },
    ...(!exempt && data.locationApplies
      ? [
          {
            label: t('attendance.schedule.location'),
            value: t(
              data.locationChecked
                ? 'attendance.schedule.locationChecked'
                : 'attendance.schedule.locationFree',
            ),
            sub: own?.location ? t('attendance.schedule.locationOwn') : t('attendance.schedule.locationByRole'),
          },
        ]
      : []),
    ...(!exempt
      ? [
          {
            label: t('attendance.person.face'),
            value: t(data.hasFace ? 'faceLogin.staff.enrolledShort' : 'faceLogin.staff.filterMissing'),
            // Yuzsiz xodim telefonda ham, qurilmada ham belgilay olmaydi.
            sub: data.hasFace
              ? null
              : t(isAdmin ? 'attendance.person.noFaceHint' : 'attendance.person.noFaceHintManager'),
            tone: data.hasFace ? undefined : ('warn' as const),
          },
        ]
      : []),
  ];

  return (
    <div className="space-y-4">
      <Card>
        <CardContent className="space-y-4 p-5 sm:p-6">
          <div className="flex flex-wrap items-center gap-3">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <CalendarCheck2 className="size-4" />
            </span>
            <p className="min-w-0 flex-1 text-base font-semibold">{t('attendance.person.rulesTitle')}</p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() =>
                setScheduling({
                  userId,
                  fullName,
                  own,
                  locationApplies: data.locationApplies,
                  effective: data.effective,
                })
              }
            >
              <Pencil className="size-4" />
              {t('common.actions.edit')}
            </Button>
          </div>
          <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-3">
            {rows.map((r) => (
              <div key={r.label} className="min-w-0 rounded-xl bg-muted/40 px-4 py-3">
                <dt className="text-xs text-muted-foreground">{r.label}</dt>
                <dd
                  className={cn(
                    'mt-0.5 text-sm font-semibold tabular-nums',
                    r.tone === 'warn' && 'text-amber-700 dark:text-amber-400',
                    r.tone === 'muted' && 'text-muted-foreground',
                  )}
                >
                  {r.value}
                </dd>
                {r.sub && <dd className="mt-0.5 text-xs text-muted-foreground">{r.sub}</dd>}
              </div>
            ))}
          </dl>
        </CardContent>
      </Card>

      {data.tracked && <AttendanceMyMonth person={{ userId, fullName }} />}

      {scheduling && (
        <AttendanceScheduleDialog target={scheduling} onClose={() => setScheduling(null)} />
      )}
    </div>
  );
}
