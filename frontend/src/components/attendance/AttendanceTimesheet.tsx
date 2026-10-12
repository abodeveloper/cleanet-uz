import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { CalendarRange, ChevronLeft, ChevronRight } from 'lucide-react';
import { useFormatDate, useLabels, useTranslation } from '@/i18n';
import { EmptyState, LoadingState, UserAvatar } from '@/components/common';
import { PersonCell } from '@/components/common/PersonCell';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { cn } from '@/lib/utils';
import {
  businessToday,
  durationText,
  monthIssueScore,
  monthRange,
  monthVerdict,
  personMonthNotes,
  shiftMonth,
  useAttendanceTimesheet,
  type AttendanceTone,
} from '@/modules/attendance';
import { AttendanceMonthDialog } from './AttendanceMonthDialog';
import {
  AttendanceRecordDialog,
  type AttendanceEditTarget,
} from './AttendanceRecordDialog';

const TONE_CLASS: Record<AttendanceTone, string> = {
  ok: 'text-emerald-700 dark:text-emerald-400',
  warn: 'text-amber-700 dark:text-amber-400',
  bad: 'text-destructive',
  muted: 'text-muted-foreground',
};

/** Oy tanlovi — tabel va xodimning o'z oyi ulashadi. */
export function MonthSwitcher({
  month,
  onChange,
}: {
  month: string;
  onChange: (month: string) => void;
}) {
  const { t } = useTranslation();
  const { formatMonth } = useFormatDate();
  const [y, m] = month.split('-').map(Number);
  const current = businessToday().slice(0, 7);
  return (
    <div className="-ml-2 flex items-center">
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="size-8"
        aria-label={t('attendance.timesheet.prevMonth')}
        onClick={() => onChange(shiftMonth(month, -1))}
      >
        <ChevronLeft className="size-4" />
      </Button>
      <p className="px-1 text-sm font-medium text-muted-foreground capitalize">
        {formatMonth(y, m - 1)}
      </p>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="size-8"
        aria-label={t('attendance.timesheet.nextMonth')}
        disabled={month >= current}
        onClick={() => onChange(shiftMonth(month, 1))}
      >
        <ChevronRight className="size-4" />
      </Button>
    </div>
  );
}

/**
 * Tabel — oy bo'yicha har xodimga BITTA qator: oyi so'z bilan va to'rt
 * raqam (kelgan kun, kechikish, kelmagan, ishlangan vaqt). Kamchiligi
 * borlar tepada. Kunlar ro'yxatda YO'Q: qator bosilsa o'sha xodimning oyi
 * oddiy kalendar bo'lib ochiladi (`AttendanceMonthDialog`).
 *
 * Ikki marta rad etilgan: 31 ustunli nuqtalar jadvali, keyin har xodim
 * qatorida alohida kunlar tasmasi — «chalkashtiryapti, elementlar
 * ko'payib ketgan». Rahbarning savoli «kimda muammo bor?» — javob
 * qatorda; «qaysi kuni?» — ichkarida.
 */
export function AttendanceTimesheet() {
  const { t } = useTranslation();
  const labels = useLabels();
  const { formatDateAbsolute, formatMonth } = useFormatDate();
  // Xabardan kelinganda (`?user=&date=`) o'sha xodimning o'sha kuni ochiladi.
  const [params] = useSearchParams();
  const focusDate = params.get('date');
  const [month, setMonth] = useState((focusDate ?? businessToday()).slice(0, 7));
  const { from, to } = monthRange(month);
  const { data, isLoading } = useAttendanceTimesheet(from, to);
  const [openUserId, setOpenUserId] = useState<string | null>(params.get('user'));
  const [editing, setEditing] = useState<AttendanceEditTarget | null>(null);

  const all = data?.rows ?? [];
  const verdict = monthVerdict(all);
  const absent = all.reduce((n, r) => n + r.totals.absentDays, 0);
  const late = all.reduce((n, r) => n + r.totals.lateCount, 0);
  const rows = [...all].sort(
    (a, b) =>
      monthIssueScore(b.totals) - monthIssueScore(a.totals) ||
      a.fullName.localeCompare(b.fullName),
  );
  // Ma'lumot yangilanganda ochiq oyna ham yangi qatorni ko'rsatsin.
  const opened = openUserId ? (all.find((r) => r.userId === openUserId) ?? null) : null;
  const [y, m] = month.split('-').map(Number);

  return (
    <div className="space-y-4">
      <Card>
        <CardContent className="flex items-start gap-4 p-5 sm:p-6">
          <span className="hidden size-12 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary sm:flex">
            <CalendarRange className="size-6" />
          </span>
          <div className="min-w-0 flex-1 space-y-1">
            <MonthSwitcher month={month} onChange={setMonth} />
            {data && (
              <>
                <p
                  className={cn(
                    'text-2xl font-bold tracking-tight sm:text-3xl',
                    verdict.tone === 'muted' ? 'text-foreground' : TONE_CLASS[verdict.tone],
                  )}
                >
                  {t(verdict.key, verdict.params)}
                </p>
                {absent + late > 0 && (
                  <p className="text-sm text-muted-foreground">
                    {t('attendance.month.summary', { absent, late })}
                  </p>
                )}
              </>
            )}
          </div>
        </CardContent>
      </Card>

      {isLoading || !data ? (
        <LoadingState />
      ) : rows.length === 0 ? (
        <EmptyState
          title={t('attendance.board.emptyTitle')}
          description={t('attendance.board.emptyHint')}
        />
      ) : (
        <Card>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t('attendance.columns.employee')}</TableHead>
                  <TableHead className="text-right">{t('attendance.timesheet.workedDays')}</TableHead>
                  <TableHead className="text-right">{t('attendance.timesheet.late')}</TableHead>
                  <TableHead className="text-right">{t('attendance.timesheet.early')}</TableHead>
                  <TableHead className="text-right">{t('attendance.timesheet.absent')}</TableHead>
                  <TableHead className="text-right">{t('attendance.timesheet.hours')}</TableHead>
                  <TableHead className="w-10" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((row) => {
                  const notes = personMonthNotes(row.totals);
                  const worked = durationText(row.totals.workedMinutes);
                  return (
                    <TableRow
                      key={row.userId}
                      className="cursor-pointer"
                      onClick={() => setOpenUserId(row.userId)}
                    >
                      <TableCell>
                        <div className="flex items-center gap-3">
                          <UserAvatar
                            avatarUrl={row.avatarUrl}
                            fullName={row.fullName}
                            className="size-10"
                          />
                          <PersonCell
                            name={row.fullName}
                            role={row.role}
                            roleLabel={labels.roles[row.role as keyof typeof labels.roles]}
                          />
                        </div>
                        {notes.length > 0 && (
                          <p className="mt-1.5 flex flex-wrap gap-x-3 pl-[3.25rem] text-xs">
                            {notes.map((n) => (
                              <span key={n.key} className={cn('font-medium', TONE_CLASS[n.tone])}>
                                {t(n.key, n.params)}
                              </span>
                            ))}
                          </p>
                        )}
                      </TableCell>
                      <TableCell className="text-right text-base font-semibold tabular-nums">
                        {row.totals.workedDays}
                      </TableCell>
                      <TableCell
                        className={cn(
                          'text-right tabular-nums',
                          row.totals.lateCount > 0
                            ? 'font-semibold text-amber-700 dark:text-amber-400'
                            : 'text-muted-foreground',
                        )}
                      >
                        {row.totals.lateCount || '—'}
                      </TableCell>
                      <TableCell
                        className={cn(
                          'text-right tabular-nums',
                          (row.totals.earlyLeaveCount ?? 0) > 0
                            ? 'font-semibold text-amber-700 dark:text-amber-400'
                            : 'text-muted-foreground',
                        )}
                      >
                        {row.totals.earlyLeaveCount || '—'}
                      </TableCell>
                      <TableCell
                        className={cn(
                          'text-right tabular-nums',
                          row.totals.absentDays > 0
                            ? 'font-semibold text-destructive'
                            : 'text-muted-foreground',
                        )}
                      >
                        {row.totals.absentDays || '—'}
                      </TableCell>
                      <TableCell className="text-right whitespace-nowrap tabular-nums">
                        {row.totals.workedMinutes > 0 ? t(worked.key, worked.params) : '—'}
                      </TableCell>
                      <TableCell>
                        <ChevronRight
                          className="size-4 text-muted-foreground"
                          aria-label={t('attendance.month.openDetail')}
                        />
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}

      {opened && !editing && (
        <AttendanceMonthDialog
          row={opened}
          monthLabel={formatMonth(y, m - 1)}
          focusDate={focusDate}
          onClose={() => setOpenUserId(null)}
          onEditDay={(day) =>
            setEditing({ userId: opened.userId, fullName: opened.fullName, day })
          }
        />
      )}
      {editing && (
        <AttendanceRecordDialog
          target={editing}
          dateLabel={formatDateAbsolute(`${editing.day.workDate}T12:00:00+05:00`)}
          onClose={() => setEditing(null)}
        />
      )}
    </div>
  );
}
