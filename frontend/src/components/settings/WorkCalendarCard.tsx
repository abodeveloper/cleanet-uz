import { CalendarDays } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { SectionHeader } from '@/components/common';
import { HolidayEditor } from '@/components/attendance/HolidayEditor';
import { WeekdayPicker } from '@/components/attendance/WeekdayPicker';
import { useTranslation } from '@/i18n';
import type { AttendanceHoliday } from '@/modules/attendance';

export type WorkCalendarValue = {
  workDays: number[];
  holidays: AttendanceHoliday[];
};

/**
 * SEXNING ISH KUNLARI — tayyor bo'lish muddati faqat shu kunlarni sanaydi.
 * Davomat sozlamasidagi «Ish kunlari» va «Bayram kunlari» bilan BIR
 * ma'lumot (backend `work-calendar.ts`): bu yerda o'zgartirilsa davomatda
 * ham o'zgaradi. Davomatni yoqmagan korxona ham kalendarni shu yerdan
 * kiritadi.
 */
export function WorkCalendarCard({
  value,
  onChange,
}: {
  value: WorkCalendarValue;
  onChange: (next: WorkCalendarValue) => void;
}) {
  const { t } = useTranslation();
  return (
    <Card>
      <SectionHeader
        icon={CalendarDays}
        title={t('settings.company.workCalendar.title')}
        description={t('settings.company.workCalendar.description')}
      />
      <CardContent className="space-y-5">
        <div className="space-y-2">
          <p className="text-sm font-medium">{t('settings.company.workCalendar.days')}</p>
          <WeekdayPicker
            value={value.workDays}
            onChange={(workDays) =>
              // Bitta ham ish kuni qolmasa muddatni sanab bo'lmaydi.
              workDays.length > 0 && onChange({ ...value, workDays })
            }
          />
        </div>
        <div className="space-y-2">
          <p className="text-sm font-medium">{t('settings.company.workCalendar.holidays')}</p>
          <HolidayEditor
            value={value.holidays}
            onChange={(holidays) => onChange({ ...value, holidays })}
          />
        </div>
      </CardContent>
    </Card>
  );
}
