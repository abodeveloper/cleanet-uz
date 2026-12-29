import { useState } from 'react';
import { LogIn, LogOut, ScanFace, Tablet, TreePalm } from 'lucide-react';
import { useFormatDate, useTranslation } from '@/i18n';
import { InfoCallout } from '@/components/common';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { cn } from '@/lib/utils';
import {
  businessNowMinute,
  durationText,
  formatMinuteOfDay,
  formatTimeOf,
  minutesUntilWorkEnd,
  shownLeave,
  reviewReasonKey,
  type AttendanceDirection,
  type AttendanceMe,
} from '@/modules/attendance';
import { AttendanceCheckScreen } from './AttendanceCheckScreen';

type TrackedMe = Extract<AttendanceMe, { tracked: true }>;
type TFn = (k: string, p?: Record<string, string | number>) => string;

/** Bugungi holat BITTA jumla bilan — vaqtlar uning ostida. */
function headline(me: TrackedMe, t: TFn) {
  const { day } = me;
  const r = day.record;
  if (r?.checkInAt && r.checkOutAt) return t('attendance.my.leftShort');
  if (r?.checkInAt && day.state !== 'absent') return t('attendance.my.presentShort');
  if (day.state === 'day_off') return t('attendance.my.dayOff');
  const leave = shownLeave(day);
  if (leave) return t(`attendance.leave.my.${leave.kind}`);
  if (day.state === 'excused') return t('attendance.my.excused');
  if (day.state === 'absent') return t('attendance.my.absent');
  return t('attendance.my.notYet');
}

/** Bitta ko'rsatkich: yorliq, katta qiymat, ostida kichik izoh. */
function Stat({ label, value, hint, tone }: { label: string; value: string; hint?: string | null; tone?: 'warn' }) {
  return (
    <div className="min-w-0 rounded-xl bg-muted/40 px-3 py-2.5 sm:px-3.5 sm:py-3">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="mt-0.5 truncate text-base font-bold tracking-tight tabular-nums sm:text-lg">{value}</p>
      {hint && (
        <p
          className={cn(
            'text-[11px] leading-snug sm:text-xs',
            tone === 'warn' ? 'font-medium text-amber-700 dark:text-amber-400' : 'text-muted-foreground',
          )}
        >
          {hint}
        </p>
      )}
    </div>
  );
}

/**
 * Xodimning bugungi davomati: holat bitta jumla bilan, yagona katta amal
 * («Ishga keldim» yoki «Ishdan ketdim») va uch ko'rsatkich — Keldi, Ketdi,
 * Ishladi. Belgilamagan bo'lsa ko'rsatkichlar o'rnida ish vaqti turadi.
 */
export function AttendanceMyCard({ me }: { me: TrackedMe }) {
  const { t } = useTranslation();
  const { formatDateAbsolute } = useFormatDate();
  // Yo'nalish oyna OCHILGANDA muzlatiladi: belgilangach `next` almashadi
  // va natija ekranining sarlavhasi «Ishdan ketdim» ga o'zgarib qolardi.
  const [checking, setChecking] = useState<AttendanceDirection | null>(null);
  const { day, next } = me;
  const r = day.record;
  const here = Boolean(r?.checkInAt) && !r?.checkOutAt && day.state !== 'absent';
  const marked = Boolean(r?.checkInAt) && day.state !== 'absent';
  const worked = r?.workedMinutes != null ? durationText(r.workedMinutes) : null;
  const late = r && r.lateMinutes > 0 ? durationText(r.lateMinutes) : null;
  const early = r && r.checkOutAt && r.earlyLeaveMinutes > 0 ? durationText(r.earlyLeaveMinutes) : null;
  const leave = shownLeave(day);
  const date = (d: string) => formatDateAbsolute(`${d}T12:00:00+05:00`);
  const rejected = r?.reviewStatus === 'rejected';
  // Tugmani bosishdan OLDIN aytiladi: hozir ketilsa erta ketish yoziladi.
  const untilEnd =
    here && next === 'out' ? minutesUntilWorkEnd(me.schedule, businessNowMinute()) : 0;
  const left = durationText(untilEnd);
  const canCheck = me.phoneAllowed && me.hasFace && me.engineReady;

  return (
    <Card>
      <CardContent className="space-y-5 p-5 sm:p-6">
        <div className="flex flex-wrap items-center gap-4">
          <span
            className={cn(
              'flex size-12 shrink-0 items-center justify-center rounded-xl',
              here
                ? 'bg-emerald-100 text-emerald-600 dark:bg-emerald-400/12 dark:text-emerald-400'
                : 'bg-primary/10 text-primary',
            )}
          >
            {leave ? <TreePalm className="size-6" /> : here ? <LogIn className="size-6" /> : <ScanFace className="size-6" />}
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium text-muted-foreground">
              {t('attendance.board.todayDate', {
                date: formatDateAbsolute(`${day.workDate}T12:00:00+05:00`),
              })}
            </p>
            <p className="text-2xl font-bold tracking-tight sm:text-3xl">{headline(me, t)}</p>
          </div>
          {canCheck && (
            <Button
              type="button"
              size="lg"
              variant={next === 'out' || leave ? 'outline' : 'default'}
              className="h-12 w-full px-6 text-base sm:w-auto"
              onClick={() => setChecking(next)}
            >
              {next === 'out' ? <LogOut className="size-5" /> : <LogIn className="size-5" />}
              {t(
                leave
                  ? 'attendance.leave.my.back'
                  : next === 'out'
                    ? 'attendance.my.checkOut'
                    : 'attendance.my.checkIn',
              )}
            </Button>
          )}
        </div>

        {marked && r ? (
          <div className="grid grid-cols-3 gap-2">
            <Stat
              label={t('attendance.columns.checkIn')}
              value={formatTimeOf(r.checkInAt)}
              hint={
                late
                  ? t('attendance.board.lateBy', { duration: t(late.key, late.params) })
                  : r.checkInSource && t(`attendance.source.${r.checkInSource}`)
              }
              tone={late ? 'warn' : undefined}
            />
            <Stat
              label={t('attendance.columns.checkOut')}
              value={r.checkOutAt ? formatTimeOf(r.checkOutAt) : '—'}
              hint={
                early
                  ? t('attendance.board.earlyBy', { duration: t(early.key, early.params) })
                  : r.checkOutAt
                    ? r.checkOutSource && t(`attendance.source.${r.checkOutSource}`)
                    : t('attendance.my.scheduleEnd', {
                        end: formatMinuteOfDay(me.schedule.workEnd),
                      })
              }
              tone={early ? 'warn' : undefined}
            />
            <Stat
              label={t('attendance.columns.worked')}
              value={worked ? t(worked.key, worked.params) : '—'}
              hint={worked ? null : t('attendance.my.workedPending')}
            />
          </div>
        ) : leave ? (
          <div className="space-y-1 rounded-xl bg-muted/40 px-3.5 py-3 text-sm">
            <p>{t('attendance.leave.lastDay', { date: date(leave.to) })}</p>
            {leave.returnsOn && (
              <p>
                {t('attendance.leave.my.returns', {
                  date: date(leave.returnsOn),
                  time: formatMinuteOfDay(me.schedule.workStart),
                })}
              </p>
            )}
            {leave.paid !== null && (
              <p className="text-muted-foreground">
                {t(leave.paid ? 'attendance.leave.my.paid' : 'attendance.leave.my.unpaid')}
              </p>
            )}
          </div>
        ) : (
          <p className="rounded-xl bg-muted/40 px-3.5 py-3 text-sm text-muted-foreground">
            {t('attendance.my.schedule', {
              start: formatMinuteOfDay(me.schedule.workStart),
              end: formatMinuteOfDay(me.schedule.workEnd),
            })}
          </p>
        )}

        {untilEnd > 0 && (
          <InfoCallout tone="warning">
            {t('attendance.my.earlyWarning', {
              time: formatMinuteOfDay(me.schedule.workEnd),
              duration: t(left.key, left.params),
            })}
          </InfoCallout>
        )}
        {!me.hasFace && (
          <InfoCallout tone="warning">{t('attendance.my.noFace')}</InfoCallout>
        )}
        {me.hasFace && !me.phoneAllowed && (
          <InfoCallout tone="info" icon={Tablet}>
            {t('attendance.my.kioskOnly')}
          </InfoCallout>
        )}
        {rejected && (
          <InfoCallout tone="warning">{t('attendance.my.rejected')}</InfoCallout>
        )}
        {day.review && r && (
          <InfoCallout tone="info">
            {t('attendance.my.underReview')}{' '}
            {r.reviewReasons.map((x) => t(reviewReasonKey(x))).join(', ')}
          </InfoCallout>
        )}
      </CardContent>

      {checking && (
        <AttendanceCheckScreen
          direction={checking}
          locationChecked={me.locationChecked}
          locationRequired={me.locationRequired === true}
          workshop={me.workshop ?? null}
          onClose={() => setChecking(null)}
        />
      )}
    </Card>
  );
}
