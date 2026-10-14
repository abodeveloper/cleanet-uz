import { useTranslation } from '@/i18n';
import { cn } from '@/lib/utils';
import type { AttendanceTone, TextKey } from '@/modules/attendance';
import { ATTENDANCE_DOT_CLASS, ATTENDANCE_TONE_CLASS } from './attendance-tone';

type Note = TextKey & { tone: AttendanceTone };

/**
 * Oyning kamchiliklari — har biri alohida yumshoq chip (rangli nuqta bilan).
 * Avval rangli matn bo'shliq bilan tizilardi («2 kun kelmadi  1 kun
 * ketishi belgilanmagan  1 kun sababli»): qayerda biri tugab, ikkinchisi
 * boshlanishi bilinmas edi; foydalanuvchi «dizayn jihatidan yoqmayapti».
 * Uch joy shuni ishlatadi: «Oy bo'yicha» jadvali, xodim oynasi va
 * «Mening davomatim».
 */
export function MonthNoteChips({
  notes,
  className,
}: {
  notes: Note[];
  className?: string;
}) {
  const { t } = useTranslation();
  if (notes.length === 0) return null;
  return (
    <ul className={cn('flex flex-wrap gap-1.5', className)}>
      {notes.map((n) => (
        <li
          key={n.key}
          className={cn(
            'inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium',
            ATTENDANCE_TONE_CLASS[n.tone],
          )}
        >
          <span className={cn('size-1.5 rounded-full', ATTENDANCE_DOT_CLASS[n.tone])} />
          {t(n.key, n.params)}
        </li>
      ))}
    </ul>
  );
}
