import { useState } from 'react';
import { CalendarClock, Check, MapPin, UserMinus } from 'lucide-react';
import { useTranslation } from '@/i18n';
import { appToast } from '@/lib/app-toast';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { cn } from '@/lib/utils';
import {
  formatMinuteOfDay,
  hasOwnHours,
  parseMinuteOfDay,
  useSetAttendanceSchedule,
  type AttendanceUserSchedule,
} from '@/modules/attendance';
import { WeekdayPicker } from './WeekdayPicker';

export interface AttendanceScheduleTarget {
  userId: string;
  fullName: string;
  /** Xodimning shaxsiy jadvali (bo'lsa). */
  own: AttendanceUserSchedule | null;
  /** Hozir amal qilayotgan jadval — forma shu bilan to'ldiriladi. */
  effective: { workStart: number; workEnd: number; workDays: number[] };
  /** `false` — korxonada joy umuman tekshirilmaydi (tanlov ko'rsatilmaydi). */
  locationApplies?: boolean;
}

/**
 * Xodimning shaxsiy jadvali: smena yoki boshqa ish kunlari. «Korxona
 * jadvali» ga qaytarish — shaxsiy jadvalni o'chirish, boshqa hech narsa emas.
 *
 * Joy tekshiruvi ham shu yerda, xodim bo'yicha: lavozim sozlamasidan USTUN
 * (bitta lavozim ichida ham ish turlicha). Ish vaqti faqat TEGILGANDA
 * saqlanadi — aks holda joy qoidasini o'zgartirish xodimning jadvalini
 * korxonanikidan uzib, muzlatib qo'yardi.
 */
type LocationChoice = 'role' | 'checked' | 'free';
const LOCATION_CHOICES: { value: LocationChoice; key: string }[] = [
  { value: 'role', key: 'attendance.schedule.locationByRole' },
  { value: 'checked', key: 'attendance.schedule.locationChecked' },
  { value: 'free', key: 'attendance.schedule.locationFree' },
];

export function AttendanceScheduleDialog({
  target,
  onClose,
}: {
  target: AttendanceScheduleTarget;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const save = useSetAttendanceSchedule();
  const [exempt, setExempt] = useState(target.own?.exempt === true);
  const [start, setStart] = useState(formatMinuteOfDay(target.effective.workStart));
  const [end, setEnd] = useState(formatMinuteOfDay(target.effective.workEnd));
  const [days, setDays] = useState(target.effective.workDays);
  const [hoursTouched, setHoursTouched] = useState(hasOwnHours(target.own));
  const [location, setLocation] = useState<LocationChoice>(target.own?.location ?? 'role');

  const startMinute = parseMinuteOfDay(start);
  const endMinute = parseMinuteOfDay(end);
  const valid =
    exempt ||
    !hoursTouched ||
    (startMinute !== null && endMinute !== null && days.length > 0);

  const build = (): AttendanceUserSchedule | null => {
    if (exempt) return { exempt: true };
    const out: AttendanceUserSchedule = {};
    if (hoursTouched) {
      out.workStart = startMinute as number;
      out.workEnd = endMinute as number;
      out.workDays = days;
    }
    if (location !== 'role') out.location = location;
    return Object.keys(out).length > 0 ? out : null;
  };

  const submit = (schedule: AttendanceUserSchedule | null) =>
    save.mutate(
      { userId: target.userId, schedule },
      {
        onSuccess: () => {
          appToast.success('attendance.schedule.savedToast');
          onClose();
        },
        onError: (err) => appToast.fromError(err),
      },
    );

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t('attendance.schedule.title')}</DialogTitle>
        </DialogHeader>
        <DialogBody className="space-y-5">
          <div className="flex items-center justify-between gap-3 rounded-2xl bg-muted/40 px-4 py-3">
            <p className="min-w-0 truncate text-sm font-semibold">{target.fullName}</p>
            <p className="shrink-0 text-xs text-muted-foreground">
              {t(
                hasOwnHours(target.own)
                  ? 'attendance.schedule.ownNow'
                  : 'attendance.schedule.companyNow',
              )}
            </p>
          </div>

          <div className={cn('space-y-4 transition-opacity', exempt && 'pointer-events-none opacity-40')}>
            <div className="flex items-center gap-2 text-sm font-semibold">
              <CalendarClock className="size-4 text-muted-foreground" />
              {t('attendance.schedule.hours')}
            </div>
            <div className="grid grid-cols-2 gap-3">
              <label className="flex flex-col gap-1.5 text-xs font-medium text-muted-foreground">
                {t('attendance.settings.workStart')}
                <Input
                  type="time"
                  value={start}
                  onChange={(e) => {
                    setStart(e.target.value);
                    setHoursTouched(true);
                  }}
                />
              </label>
              <label className="flex flex-col gap-1.5 text-xs font-medium text-muted-foreground">
                {t('attendance.settings.workEnd')}
                <Input
                  type="time"
                  value={end}
                  onChange={(e) => {
                    setEnd(e.target.value);
                    setHoursTouched(true);
                  }}
                />
              </label>
            </div>
            <div className="space-y-1.5">
              <p className="text-xs font-medium text-muted-foreground">
                {t('attendance.settings.workDays')}
              </p>
              <WeekdayPicker
                value={days}
                onChange={(v) => {
                  setDays(v);
                  setHoursTouched(true);
                }}
              />
            </div>

            {target.locationApplies !== false && (
              <div className="space-y-2">
                <div className="flex items-center gap-2 text-sm font-semibold">
                  <MapPin className="size-4 text-muted-foreground" />
                  {t('attendance.schedule.location')}
                </div>
                {/* Uch qator, har birida nomi va nima bo'lishi. Avval yonma-yon
                    segment edi: tanlangani deyarli bilinmas, uzun nom esa
                    («Lavozim bo'yicha», ruscha «Не проверяется») kesilardi. */}
                <div className="space-y-1.5" role="radiogroup">
                  {LOCATION_CHOICES.map((c) => {
                    const on = location === c.value;
                    return (
                      <button
                        key={c.value}
                        type="button"
                        role="radio"
                        aria-checked={on}
                        onClick={() => setLocation(c.value)}
                        className={cn(
                          'flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition',
                          on
                            ? 'bg-primary/10 ring-1 ring-primary/40'
                            : 'bg-muted/40 hover:bg-muted/70',
                        )}
                      >
                        <span
                          className={cn(
                            'flex size-5 shrink-0 items-center justify-center rounded-full',
                            on
                              ? 'bg-primary text-primary-foreground'
                              : 'bg-background ring-1 ring-border',
                          )}
                        >
                          {on && <Check className="size-3" strokeWidth={3} />}
                        </span>
                        <span className="min-w-0">
                          <span className="block text-sm font-medium">{t(c.key)}</span>
                          <span className="block text-xs text-muted-foreground">
                            {t(`attendance.schedule.locationNote.${c.value}`)}
                          </span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          <label className="flex items-center gap-3 rounded-2xl bg-muted/40 p-3">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-background text-muted-foreground">
              <UserMinus className="size-5" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-semibold">
                {t('attendance.schedule.exempt')}
              </span>
              <span className="block text-xs text-muted-foreground">
                {t('attendance.schedule.exemptHint')}
              </span>
            </span>
            <Switch checked={exempt} onCheckedChange={setExempt} />
          </label>
        </DialogBody>
        <DialogFooter>
          {target.own && (
            <Button
              type="button"
              variant="ghost"
              className="sm:mr-auto"
              disabled={save.isPending}
              onClick={() => submit(null)}
            >
              {t('attendance.schedule.reset')}
            </Button>
          )}
          <Button type="button" variant="outline" onClick={onClose}>
            {t('common.actions.cancel')}
          </Button>
          <Button
            type="button"
            disabled={!valid || save.isPending}
            onClick={() => submit(build())}
          >
            {t('common.actions.save')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
