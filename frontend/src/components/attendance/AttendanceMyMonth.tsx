import { useState } from 'react';
import { useFormatDate, useTranslation } from '@/i18n';
import { LoadingState } from '@/components/common';
import { Card, CardContent } from '@/components/ui/card';
import {
  businessToday,
  durationText,
  monthRange,
  personMonthNotes,
  useAttendanceTimesheet,
  useMyAttendanceHistory,
} from '@/modules/attendance';
import { MonthNoteChips } from './MonthNoteChips';
import { AttendanceMonthCalendar } from './AttendanceMonthCalendar';
import { MonthSwitcher } from './AttendanceTimesheet';
import {
  AttendanceRecordDialog,
  type AttendanceEditTarget,
} from './AttendanceRecordDialog';

/**
 * Bir xodimning oyi: jami bitta qatorda (necha kun, qancha vaqt, nima
 * kamchilik) va AYNAN o'sha kalendar. Kun bosilsa ostida nima bo'lgani va
 * tarixi ochiladi.
 *
 * Ikki joyda ishlatiladi — ikkinchi nusxa yozilmasin:
 * - `person` yo'q — xodimning O'ZI («Mening davomatim», faqat o'qish);
 * - `person` bor — rahbar/menejer xodim sahifasida (tuzatish va suratlar).
 *
 * Ilgari bu sanalar ro'yxati edi (har qatorda sana, vaqt, belgi va
 * ochiluvchi tarix) — foydalanuvchi «judayam yomon» degan. Rahbar va
 * xodim bitta kunni ikki xil ekranda ko'rmasligi ham kerak.
 */
export function AttendanceMyMonth({
  person,
}: {
  person?: { userId: string; fullName: string };
} = {}) {
  const { t } = useTranslation();
  const { formatDateAbsolute } = useFormatDate();
  const [month, setMonth] = useState(businessToday().slice(0, 7));
  const [editing, setEditing] = useState<AttendanceEditTarget | null>(null);
  const { from, to } = monthRange(month);
  const mine = useMyAttendanceHistory(from, to, !person);
  const sheet = useAttendanceTimesheet(from, to, Boolean(person));
  const data = person
    ? sheet.data?.rows.find((r) => r.userId === person.userId)
    : mine.data;
  const isLoading = person ? sheet.isLoading : mine.isLoading;

  const notes = data ? personMonthNotes(data.totals) : [];
  const worked = data ? durationText(data.totals.workedMinutes) : null;

  return (
    <Card>
      <CardContent className="space-y-4 p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-base font-semibold">{t('attendance.my.monthTitle')}</p>
          <MonthSwitcher month={month} onChange={setMonth} />
        </div>

        {isLoading ? (
          <LoadingState kind="data" />
        ) : !data ? (
          <p className="rounded-xl bg-muted/40 px-4 py-8 text-center text-sm text-muted-foreground">
            {t('attendance.person.noMonth')}
          </p>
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
            <MonthNoteChips notes={notes} />
            {/* Oy almashganda tanlangan kun yangi oydan olinsin. */}
            <AttendanceMonthCalendar
              key={month}
              row={data}
              viewer={
                person
                  ? {
                      kind: 'manager',
                      userId: person.userId,
                      onEditDay: (day) =>
                        setEditing({
                          userId: person.userId,
                          fullName: person.fullName,
                          day,
                          focus: day.missingCheckout ? 'checkout' : undefined,
                          firstActivityAt: day.workedUnmarked ? day.firstActivityAt : null,
                        }),
                    }
                  : { kind: 'self' }
              }
            />
          </>
        )}
      </CardContent>
      {editing && (
        <AttendanceRecordDialog
          target={editing}
          dateLabel={formatDateAbsolute(`${editing.day.workDate}T12:00:00+05:00`)}
          onClose={() => setEditing(null)}
        />
      )}
    </Card>
  );
}
