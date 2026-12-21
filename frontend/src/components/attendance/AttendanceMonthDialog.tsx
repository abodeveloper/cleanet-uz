import { useLabels, useTranslation } from '@/i18n';
import { PersonCell } from '@/components/common/PersonCell';
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  durationText,
  personMonthNotes,
  type AttendanceDay,
  type AttendanceTimesheetRow,
} from '@/modules/attendance';
import { MonthNoteChips } from './MonthNoteChips';
import { AttendanceMonthCalendar } from './AttendanceMonthCalendar';


/**
 * Tabeldan ochiladigan oyna: xodim, oyi so'z bilan va kalendar
 * (`AttendanceMonthCalendar` — xodimning o'z sahifasi bilan bitta komponent).
 *
 * Kunlar tabel ro'yxatida EMAS, shu oynada: har xodim qatorida alohida
 * kunlar tasmasi turganda foydalanuvchi «chalkashtiryapti» degan.
 */
export function AttendanceMonthDialog({
  row,
  monthLabel,
  focusDate,
  onEditDay,
  onClose,
}: {
  row: AttendanceTimesheetRow;
  monthLabel: string;
  /** Xabardan kelinganda: shu kun tanlanadi va tarixi ochiq turadi. */
  focusDate?: string | null;
  onEditDay: (day: AttendanceDay) => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const labels = useLabels();
  const notes = personMonthNotes(row.totals);
  const worked = durationText(row.totals.workedMinutes);

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        className="sm:max-w-md"
        // Aks holda oyna birinchi katakni (1-sana) fokuslab, unga halqa
        // chizadi — tanlangan kun ikkita bo'lib ko'rinardi.
        onOpenAutoFocus={(e) => e.preventDefault()}
      >
        <DialogHeader>
          <DialogTitle className="capitalize">{monthLabel}</DialogTitle>
        </DialogHeader>
        <DialogBody className="space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <PersonCell
              name={row.fullName}
              role={row.role}
              roleLabel={labels.positions[row.role as keyof typeof labels.roles]}
            />
            <div className="text-right">
              <p className="text-sm font-semibold tabular-nums">
                {t('attendance.month.daysCount', { count: row.totals.workedDays })}
              </p>
              {row.totals.workedMinutes > 0 && (
                <p className="text-xs text-muted-foreground tabular-nums">
                  {t(worked.key, worked.params)}
                </p>
              )}
            </div>
          </div>

          <MonthNoteChips notes={notes} />

          <AttendanceMonthCalendar
            row={row}
            focusDate={focusDate}
            viewer={{ kind: 'manager', userId: row.userId, onEditDay }}
          />
        </DialogBody>
      </DialogContent>
    </Dialog>
  );
}
