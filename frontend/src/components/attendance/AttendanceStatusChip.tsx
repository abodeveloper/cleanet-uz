import { useTranslation } from '@/i18n';
import { cn } from '@/lib/utils';
import { dayStatus, type AttendanceDay } from '@/modules/attendance';
import { ATTENDANCE_TONE_CLASS } from './attendance-tone';

export function AttendanceStatusChip({
  day,
  className,
}: {
  day: Pick<AttendanceDay, 'state' | 'late' | 'review' | 'earlyLeave'>;
  className?: string;
}) {
  const { t } = useTranslation();
  const { key, tone } = dayStatus(day);
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium whitespace-nowrap',
        ATTENDANCE_TONE_CLASS[tone],
        className,
      )}
    >
      {t(key)}
    </span>
  );
}
