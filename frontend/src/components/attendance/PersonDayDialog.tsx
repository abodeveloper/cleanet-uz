import { useFormatDate } from '@/i18n';
import {
  monthRange,
  useAttendanceTimesheet,
  type AttendanceDay,
} from '@/modules/attendance';
import { AttendanceMonthDialog } from './AttendanceMonthDialog';

/**
 * Bir xodimning bir kuni — «Oy bo'yicha» dagi AYNAN o'sha oyna (kalendar,
 * tanlangan kun: vaqt, usul, joy va xarita, surat, tuzatish sababi va
 * o'zgarishlar tarixi), boshqa joydan ochish uchun.
 *
 * «Bugun» jadvalida faqat qisqa ma'lumot bor edi va to'liq ko'rish uchun
 * «Oy bo'yicha» tabiga o'tib, xodimni qayta izlash kerak edi
 * (foydalanuvchi: «to'liq imkoniyat yo'q»). Ikkinchi nusxa yozilmadi —
 * oy ma'lumoti olinib, o'sha komponent ochiladi.
 */
export function PersonDayDialog({
  userId,
  date,
  onEditDay,
  onClose,
}: {
  userId: string;
  /** `YYYY-MM-DD` — shu kun tanlangan holda ochiladi. */
  date: string;
  onEditDay: (day: AttendanceDay) => void;
  onClose: () => void;
}) {
  const { formatMonth } = useFormatDate();
  const month = date.slice(0, 7);
  const { from, to } = monthRange(month);
  const { data } = useAttendanceTimesheet(from, to);
  const row = data?.rows.find((r) => r.userId === userId);
  if (!row) return null;
  const [y, m] = month.split('-').map(Number);
  return (
    <AttendanceMonthDialog
      row={row}
      monthLabel={formatMonth(y, m - 1)}
      focusDate={date}
      onEditDay={onEditDay}
      onClose={onClose}
    />
  );
}
