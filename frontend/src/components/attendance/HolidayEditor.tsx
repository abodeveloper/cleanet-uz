import { useState } from 'react';
import { Plus, Sparkles, Trash2 } from 'lucide-react';
import { useFormatDate, useTranslation } from '@/i18n';
import { DateField } from '@/components/ui/date-field';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  businessToday,
  UZ_FIXED_HOLIDAYS,
  type AttendanceHoliday,
} from '@/modules/attendance';

/**
 * Bayram va maxsus dam olish kunlari. Bu kunlarda hech kim «kelmadi» deb
 * sanalmaydi. O'tgan bayramlar ro'yxatni to'ldirmasin — faqat kelgusilari
 * ko'rsatiladi (o'tganlari saqlanadi: o'sha kunlarning hukmi o'zgarmasin).
 */
export function HolidayEditor({
  value,
  onChange,
}: {
  value: AttendanceHoliday[];
  onChange: (next: AttendanceHoliday[]) => void;
}) {
  const { t } = useTranslation();
  const { formatDateAbsolute } = useFormatDate();
  const today = businessToday();
  const [date, setDate] = useState('');
  const [name, setName] = useState('');

  const upsert = (items: AttendanceHoliday[]) => {
    const byDate = new Map(value.map((h) => [h.date, h]));
    for (const h of items) byDate.set(h.date, h);
    onChange([...byDate.values()].sort((a, b) => a.date.localeCompare(b.date)));
  };

  const year = Number(today.slice(0, 4));
  // Bu yilning qolgan va keyingi yilning qat'iy bayramlari.
  const presets = [year, year + 1]
    .flatMap((y) => UZ_FIXED_HOLIDAYS.map((h) => ({ date: `${y}-${h.monthDay}`, name: h.name })))
    .filter((h) => h.date >= today);
  const missingPresets = presets.filter((p) => !value.some((h) => h.date === p.date));
  const upcoming = value.filter((h) => h.date >= today);

  return (
    <div className="space-y-3">
      {upcoming.length > 0 ? (
        <ul className="divide-y divide-border/50 rounded-xl bg-muted/40 dark:divide-white/10">
          {upcoming.map((h) => (
            <li key={h.date} className="flex items-center gap-3 px-3.5 py-2.5">
              <span className="w-32 shrink-0 text-sm font-semibold tabular-nums">
                {formatDateAbsolute(`${h.date}T12:00:00+05:00`)}
              </span>
              <span className="min-w-0 flex-1 truncate text-sm text-muted-foreground">
                {h.name || '—'}
              </span>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label={t('attendance.holidays.remove')}
                onClick={() => onChange(value.filter((x) => x.date !== h.date))}
              >
                <Trash2 className="size-4" />
              </Button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="rounded-xl bg-muted/40 px-3.5 py-3 text-sm text-muted-foreground">
          {t('attendance.holidays.empty')}
        </p>
      )}

      <div className="flex flex-wrap gap-2">
        <DateField
          value={date}
          min={today}
          onChange={(next) => setDate(next)}
          className="w-44"
        />
        <Input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder={t('attendance.holidays.namePlaceholder')}
          maxLength={60}
          className="min-w-40 flex-1"
        />
        <Button
          type="button"
          variant="outline"
          disabled={!date}
          onClick={() => {
            upsert([{ date, name: name.trim() }]);
            setDate('');
            setName('');
          }}
        >
          <Plus className="size-4" />
          {t('attendance.holidays.add')}
        </Button>
      </div>

      {missingPresets.length > 0 && (
        <Button type="button" variant="ghost" size="sm" onClick={() => upsert(missingPresets)}>
          <Sparkles className="size-4" />
          {t('attendance.holidays.addUz', { count: missingPresets.length })}
        </Button>
      )}
      <p className="text-xs text-muted-foreground">{t('attendance.holidays.movableHint')}</p>
    </div>
  );
}
