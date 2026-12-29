import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CalendarCheck2,
  Clock,
  MapPinCheck,
  MapPinOff,
  Pencil,
  ScanFace,
  TriangleAlert,
  UserMinus,
  type LucideIcon,
} from 'lucide-react';
import { useTranslation } from '@/i18n';
import { InfoCallout, LoadingState } from '@/components/common';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { cn } from '@/lib/utils';
import {
  formatMinuteOfDay,
  hasOwnHours,
  scheduleDiff,
  useAttendanceStaff,
} from '@/modules/attendance';
import {
  AttendanceScheduleDialog,
  type AttendanceScheduleTarget,
} from './AttendanceScheduleDialog';
import { useAuthStore } from '@/stores/auth-store';
import { UserLeavesCard } from './UserLeavesCard';
import { AttendanceMyMonth } from './AttendanceMyMonth';
import { useManagerAccess } from '@/lib/use-manager-access';

type TileTone = 'primary' | 'ok' | 'warn' | 'muted';

interface Tile {
  key: string;
  icon: LucideIcon;
  tone: TileTone;
  label: string;
  value: string;
  sub?: string;
  /** Qiymat korxonaniki bilan bir xil (shaxsiy jadvalda farq boshqa joyda). */
  valueMuted?: boolean;
  /** O'ng burchakdagi kichik belgi («korxona jadvali», «shaxsiy»). */
  badge?: string;
  badgeStrong?: boolean;
  extra?: React.ReactNode;
}

const ICON_TONE: Record<TileTone, string> = {
  primary: 'bg-primary/10 text-primary',
  ok: 'bg-emerald-100 text-emerald-600 dark:bg-emerald-400/12 dark:text-emerald-400',
  warn: 'bg-amber-100 text-amber-700 dark:bg-amber-400/12 dark:text-amber-400',
  muted: 'bg-muted text-muted-foreground',
};

/**
 * Bitta qoida: ikonka (holat rangida), nomi, katta qiymat va ostida nima
 * degani. Ilgari kulrang fonda uchta matn bloki edi — qaysi biri yaxshi,
 * qaysi biri e'tibor talab qiladi, faqat so'zni o'qib bilinardi.
 */
function RuleTile({ tile }: { tile: Tile }) {
  const Icon = tile.icon;
  return (
    <div
      className={cn(
        'flex min-w-0 flex-col gap-3 rounded-2xl bg-card p-4 ring-1',
        tile.tone === 'warn' ? 'ring-amber-300/70 dark:ring-amber-500/40' : 'ring-border/60',
      )}
    >
      <div className="flex items-center gap-2.5">
        <span className={cn('flex size-9 shrink-0 items-center justify-center rounded-xl', ICON_TONE[tile.tone])}>
          <Icon className="size-4.5" />
        </span>
        <p className="min-w-0 flex-1 truncate text-xs font-medium text-muted-foreground">{tile.label}</p>
        {tile.badge && (
          <span
            className={cn(
              'shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium',
              tile.badgeStrong ? 'bg-primary/10 text-primary' : 'bg-muted text-muted-foreground',
            )}
          >
            {tile.badge}
          </span>
        )}
      </div>
      <div className="space-y-1">
        <p
          className={cn(
            'text-lg leading-tight font-semibold tracking-tight tabular-nums',
            tile.tone === 'warn' && 'text-amber-700 dark:text-amber-400',
            (tile.tone === 'muted' || tile.valueMuted) && 'text-muted-foreground',
          )}
        >
          {tile.value}
        </p>
        {tile.sub && <p className="text-xs leading-relaxed text-muted-foreground">{tile.sub}</p>}
      </div>
      {tile.extra}
    </div>
  );
}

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
  const { attendance: mayCorrect } = useManagerAccess();
  const myId = useAuthStore((s) => s.user?.id);
  const { data, isLoading } = useAttendanceStaff(userId);
  const [scheduling, setScheduling] = useState<AttendanceScheduleTarget | null>(null);

  if (isLoading || !data) return <LoadingState kind="data" />;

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
  // «Shaxsiy» — korxonanikidan FARQ qilsa; faqat farq qilgan qism to'q
  // (xodimlar jadvali bilan bir qoida — `scheduleDiff`).
  const diff = data.company
    ? scheduleDiff(own, data.company)
    : { hours: hasOwnHours(own), days: Boolean(own?.workDays) };
  const custom = !exempt && (diff.hours || diff.days);
  const WEEK = [1, 2, 3, 4, 5, 6, 7];

  const tiles: Tile[] = exempt
    ? [
        {
          key: 'exempt',
          icon: UserMinus,
          tone: 'muted',
          label: t('attendance.person.status'),
          value: t('attendance.schedule.exemptShort'),
          sub: t('attendance.schedule.exemptHint'),
        },
      ]
    : [
        {
          key: 'hours',
          icon: Clock,
          tone: 'primary',
          label: t('attendance.person.hours'),
          badge: t(custom ? 'attendance.schedule.ownNow' : 'attendance.schedule.companyNow'),
          badgeStrong: custom,
          value: `${formatMinuteOfDay(data.effective.workStart)} – ${formatMinuteOfDay(data.effective.workEnd)}`,
          valueMuted: custom && !diff.hours,
          // Ish kunlari — vergulli ro'yxat emas, hafta: qaysi kun dam
          // olish ekani ham bir qarashda ko'rinsin.
          extra: (
            <div className="flex gap-1">
              {WEEK.map((d) => {
                const on = data.effective.workDays.includes(d);
                return (
                  <span
                    key={d}
                    className={cn(
                      'flex h-6 min-w-0 flex-1 items-center justify-center rounded-md text-[10px] font-semibold uppercase',
                      on
                        ? diff.days
                          ? 'bg-primary text-primary-foreground'
                          : 'bg-primary/12 text-primary'
                        : 'bg-muted/60 text-muted-foreground/50',
                    )}
                  >
                    {t(`attendance.weekdays.${d}`)}
                  </span>
                );
              })}
            </div>
          ),
        },
        ...(data.locationApplies
          ? [
              {
                key: 'location',
                icon: data.locationChecked ? MapPinCheck : MapPinOff,
                tone: data.locationChecked ? ('primary' as const) : ('muted' as const),
                label: t('attendance.schedule.location'),
                badge: own?.location ? t('attendance.schedule.locationOwn') : undefined,
                badgeStrong: true,
                value: t(
                  data.locationChecked
                    ? 'attendance.schedule.locationChecked'
                    : 'attendance.schedule.locationFree',
                ),
                sub: t(
                  data.locationChecked
                    ? 'attendance.schedule.locationNote.checked'
                    : 'attendance.schedule.locationNote.free',
                ),
              },
            ]
          : []),
        {
          key: 'face',
          icon: data.hasFace ? ScanFace : TriangleAlert,
          tone: data.hasFace ? 'ok' : 'warn',
          label: t('attendance.person.face'),
          value: t(data.hasFace ? 'faceLogin.staff.enrolledShort' : 'faceLogin.staff.filterMissing'),
          // Yuzsiz xodim telefonda ham, qurilmada ham belgilay olmaydi.
          sub: data.hasFace
            ? t('attendance.person.faceReadyHint')
            : t(isAdmin ? 'attendance.person.noFaceHint' : 'attendance.person.noFaceHintManager'),
        },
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
            {mayCorrect ? (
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
            ) : null}
          </div>
          <div className={cn('grid gap-3', tiles.length > 1 && 'sm:grid-cols-2 lg:grid-cols-3')}>
            {tiles.map((tile) => (
              <RuleTile key={tile.key} tile={tile} />
            ))}
          </div>
        </CardContent>
      </Card>

      {data.tracked && (
        <UserLeavesCard
          userId={userId}
          fullName={fullName}
          // O'ziga hech kim ta'til yozmaydi (server ham rad etadi).
          canEdit={mayCorrect && userId !== myId}
        />
      )}

      {data.tracked && <AttendanceMyMonth person={{ userId, fullName }} />}

      {scheduling && (
        <AttendanceScheduleDialog target={scheduling} onClose={() => setScheduling(null)} />
      )}
    </div>
  );
}
