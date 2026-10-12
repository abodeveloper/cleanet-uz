import { useState } from 'react';
import { useTranslation } from '@/i18n';
import { LoadingState } from '@/components/common';
import { Card, CardContent } from '@/components/ui/card';
import { cn } from '@/lib/utils';
import {
  businessToday,
  durationText,
  monthRange,
  personMonthNotes,
  useMyAttendanceHistory,
  type AttendanceTone,
} from '@/modules/attendance';
import { AttendanceMonthCalendar } from './AttendanceMonthCalendar';
import { MonthSwitcher } from './AttendanceTimesheet';

const NOTE_CLASS: Record<AttendanceTone, string> = {
  ok: 'text-emerald-700 dark:text-emerald-400',
  warn: 'text-amber-700 dark:text-amber-400',
  bad: 'text-destructive',
  muted: 'text-muted-foreground',
};

/**
 * Xodimning o'z oyi: jami bitta qatorda (necha kun, qancha vaqt, nima
 * kamchilik) va rahbar ko'radigan AYNAN o'sha kalendar. Kun bosilsa
 * ostida nima bo'lgani va tarixi ochiladi.
 *
 * Ilgari bu sanalar ro'yxati edi (har qatorda sana, vaqt, belgi va
 * ochiluvchi tarix) — foydalanuvchi «judayam yomon» degan. Rahbar va
 * xodim bitta kunni ikki xil ekranda ko'rmasligi ham kerak.
 */
export function AttendanceMyMonth() {
  const { t } = useTranslation();
  const [month, setMonth] = useState(businessToday().slice(0, 7));
  const { from, to } = monthRange(month);
  const { data, isLoading } = useMyAttendanceHistory(from, to);

  const notes = data ? personMonthNotes(data.totals) : [];
  const worked = data ? durationText(data.totals.workedMinutes) : null;

  return (
    <Card>
      <CardContent className="space-y-4 p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-base font-semibold">{t('attendance.my.monthTitle')}</p>
          <MonthSwitcher month={month} onChange={setMonth} />
        </div>

        {isLoading || !data ? (
          <LoadingState />
        ) : (
          <>
            <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
              <p className="text-2xl font-bold tracking-tight tabular-nums">
                {t('attendance.month.daysCount', { count: data.totals.workedDays })}
              </p>
              {worked && data.totals.workedMinutes > 0 && (
                <p className="text-sm text-muted-foreground tabular-nums">
                  {t(worked.key, worked.params)}
                </p>
              )}
            </div>
            {notes.length > 0 && (
              <p className="flex flex-wrap gap-x-3 text-sm">
                {notes.map((n) => (
                  <span key={n.key} className={cn('font-medium', NOTE_CLASS[n.tone])}>
                    {t(n.key, n.params)}
                  </span>
                ))}
              </p>
            )}
            {/* Oy almashganda tanlangan kun yangi oydan olinsin. */}
            <AttendanceMonthCalendar key={month} row={data} viewer={{ kind: 'self' }} />
          </>
        )}
      </CardContent>
    </Card>
  );
}
