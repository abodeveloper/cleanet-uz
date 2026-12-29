import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { AlarmClock, ChevronRight, DoorOpen, LogOut, ScanFace, UserX, type LucideIcon } from 'lucide-react';
import { useFormatDate, useLabels, useTranslation } from '@/i18n';
import { EmptyState, LoadingState, UserAvatar } from '@/components/common';
import { PersonCell } from '@/components/common/PersonCell';
import { Card, CardContent } from '@/components/ui/card';
import { MetricCard, type MetricTone } from '@/pages/dashboard/_components';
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
  monthMetrics,
  monthVerdict,
  personMonthNotes,
  shiftMonth,
  useAttendanceTimesheet,
  type MonthMetricKind,
} from '@/modules/attendance';
import { AttendanceMonthDialog } from './AttendanceMonthDialog';
import { MonthNoteChips } from './MonthNoteChips';

/** Jadvalda o'z ustuni bor kamchiliklar. */
const IN_COLUMNS = new Set([
  'attendance.month.note.absent',
  'attendance.month.note.late',
  'attendance.month.note.earlyLeave',
]);
import { AttendanceVerdictCard, PeriodSwitcher } from './AttendanceVerdictCard';
import {
  AttendanceRecordDialog,
  type AttendanceEditTarget,
} from './AttendanceRecordDialog';


const METRIC_ICON: Record<MonthMetricKind, LucideIcon> = {
  absent: UserX,
  late: AlarmClock,
  earlyLeave: LogOut,
  missing: DoorOpen,
  unmarked: ScanFace,
};

const METRIC_TONE: Record<MonthMetricKind, MetricTone> = {
  absent: 'red',
  late: 'amber',
  earlyLeave: 'amber',
  missing: 'amber',
  unmarked: 'amber',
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
    <PeriodSwitcher
      label={<span className="capitalize">{formatMonth(y, m - 1)}</span>}
      prevLabel={t('attendance.timesheet.prevMonth')}
      nextLabel={t('attendance.timesheet.nextMonth')}
      onPrev={() => onChange(shiftMonth(month, -1))}
      onNext={() => onChange(shiftMonth(month, 1))}
      nextDisabled={month >= current}
    />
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
  const metrics = monthMetrics(all);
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
      <AttendanceVerdictCard
        switcher={<MonthSwitcher month={month} onChange={setMonth} />}
        tone={verdict.tone}
        title={data ? t(verdict.key, verdict.params) : undefined}
      />

      {data && verdict.key !== 'attendance.month.verdictEmpty' && (
        <div
          className={cn(
            'grid grid-cols-2 gap-3',
            metrics.length > 4 ? 'lg:grid-cols-5' : 'lg:grid-cols-4',
          )}
        >
          {metrics.map((metric) => (
            <MetricCard
              key={metric.kind}
              label={t(`attendance.month.metric.${metric.kind}`)}
              value={metric.count}
              icon={METRIC_ICON[metric.kind]}
              tone={metric.count > 0 ? METRIC_TONE[metric.kind] : 'default'}
              sub={
                metric.people > 0
                  ? t('attendance.month.metric.people', { count: metric.people })
                  : undefined
              }
            />
          ))}
        </div>
      )}

      {isLoading || !data ? (
        <LoadingState kind="data" />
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
                            roleLabel={labels.positions[row.role as keyof typeof labels.roles]}
                          />
                        </div>
                        {/* Ustunlarda bor sonlar (kelmagan, kechikish, erta
                            ketish) chipda TAKRORLANMAYDI — faqat ustuni
                            yo'q kamchiliklar. */}
                        <MonthNoteChips
                          notes={notes.filter((n) => !IN_COLUMNS.has(n.key))}
                          className="mt-1.5 pl-[3.25rem]"
                        />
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
            setEditing({
              userId: opened.userId,
              fullName: opened.fullName,
              day,
              // Ketishi belgilanmagan kun — yagona ish ketish vaqtini yozish.
              focus: day.missingCheckout ? 'checkout' : undefined,
              firstActivityAt: day.workedUnmarked ? day.firstActivityAt : null,
            })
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
