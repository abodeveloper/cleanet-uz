import { useState } from 'react';
import { useLocation } from 'react-router-dom';
import { LogIn } from 'lucide-react';
import { useTranslation } from '@/i18n';
import { Button } from '@/components/ui/button';
import {
  businessNowMinute,
  formatMinuteOfDay,
  isReminderTime,
  useAttendanceMe,
} from '@/modules/attendance';
import { AttendanceCheckScreen } from './AttendanceCheckScreen';

/**
 * Ertalabki eslatma: bugun ishga kelganini hali belgilamagan xodimga har
 * sahifa tepasida bitta qator. Ish TO'SILMAYDI — belgilamagan xodim ham
 * ishlay oladi; qator faqat eslatadi va belgilagach yo'qoladi.
 *
 * Ish boshlanishidan bir soat oldindan ish tugaguncha (`isReminderTime`).
 * Dam olish kunida va «Davomat» sahifasining o'zida chiqmaydi (u yerda
 * xuddi shu amal katta karta bo'lib turibdi).
 */
export function AttendanceReminder({ enabled }: { enabled: boolean }) {
  const { t } = useTranslation();
  const { pathname } = useLocation();
  const { data: me } = useAttendanceMe(enabled);
  const [checking, setChecking] = useState(false);

  if (!me?.tracked) return null;
  // Rahbar «sababsiz kelmadi» deb qo'ygan kun — qaror berilgan, eslatilmaydi.
  const waiting =
    (me.day.state === 'not_yet' || me.day.state === 'absent') &&
    !me.day.record?.absenceKind;
  // Faqat ish vaqti atrofida: tunda yoki ish tugagach eslatish o'rinsiz.
  const due = waiting && me.next === 'in' && isReminderTime(me.schedule, businessNowMinute());
  // Oyna ochiq turganda holat o'zgarsa ham (belgilandi) natija ko'rinib tursin.
  if (!checking && (!due || pathname.startsWith('/attendance'))) {
    return null;
  }
  const canCheck = me.phoneAllowed && me.hasFace && me.engineReady;

  return (
    <>
      {/* Oq karta: sahifa foniga (kulrang) qorishib ketmasin — avval och
          yashil shaffof tasma edi va fon bilan birlashib ko'rinardi. */}
      <div className="mb-4 flex flex-wrap items-center gap-x-4 gap-y-3 rounded-2xl bg-card p-4 shadow-sm ring-1 ring-border/60 sm:px-5">
        <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
          <LogIn className="size-5" />
        </span>
        <div className="min-w-0 flex-1 space-y-0.5">
          <p className="text-sm font-semibold sm:text-base">
            {t(
              !me.hasFace
                ? 'attendance.my.noFace'
                : canCheck
                  ? 'attendance.reminder.text'
                  : 'attendance.reminder.kiosk',
            )}
          </p>
          <p className="text-xs text-muted-foreground sm:text-sm">
            {t('attendance.reminder.schedule', {
              start: formatMinuteOfDay(me.schedule.workStart),
              end: formatMinuteOfDay(me.schedule.workEnd),
            })}
          </p>
        </div>
        {canCheck && (
          <Button
            type="button"
            className="h-10 w-full rounded-xl px-5 font-semibold sm:w-auto"
            onClick={() => setChecking(true)}
          >
            <LogIn className="size-4" />
            {t('attendance.my.checkIn')}
          </Button>
        )}
      </div>
      {checking && (
        <AttendanceCheckScreen
          direction="in"
          locationChecked={me.locationChecked}
          locationRequired={me.locationRequired === true}
          workshop={me.workshop ?? null}
          onClose={() => setChecking(false)}
        />
      )}
    </>
  );
}
