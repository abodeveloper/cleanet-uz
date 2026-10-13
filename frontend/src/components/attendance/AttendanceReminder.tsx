import { useState } from 'react';
import { useLocation } from 'react-router-dom';
import { LogIn } from 'lucide-react';
import { useTranslation } from '@/i18n';
import { Button } from '@/components/ui/button';
import { useAttendanceMe } from '@/modules/attendance';
import { AttendanceCheckScreen } from './AttendanceCheckScreen';

/**
 * Ertalabki eslatma: bugun ishga kelganini hali belgilamagan xodimga har
 * sahifa tepasida bitta qator. Ish TO'SILMAYDI — belgilamagan xodim ham
 * ishlay oladi; qator faqat eslatadi va belgilagach yo'qoladi.
 *
 * Dam olish kunida va «Davomat» sahifasining o'zida chiqmaydi (u yerda
 * xuddi shu amal katta karta bo'lib turibdi).
 */
export function AttendanceReminder({ enabled }: { enabled: boolean }) {
  const { t } = useTranslation();
  const { pathname } = useLocation();
  const { data: me } = useAttendanceMe(enabled);
  const [checking, setChecking] = useState(false);

  if (!me?.tracked) return null;
  const waiting = me.day.state === 'not_yet' || me.day.state === 'absent';
  // Oyna ochiq turganda holat o'zgarsa ham (belgilandi) natija ko'rinib tursin.
  if (!checking && (!waiting || me.next !== 'in' || pathname.startsWith('/attendance'))) {
    return null;
  }
  const canCheck = me.phoneAllowed && me.hasFace && me.engineReady;

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center gap-3 rounded-xl bg-primary/[0.07] px-4 py-3">
        <LogIn className="size-5 shrink-0 text-primary" />
        <p className="min-w-0 flex-1 text-sm font-medium">
          {t(
            !me.hasFace
              ? 'attendance.my.noFace'
              : canCheck
                ? 'attendance.reminder.text'
                : 'attendance.reminder.kiosk',
          )}
        </p>
        {canCheck && (
          <Button type="button" size="sm" onClick={() => setChecking(true)}>
            {t('attendance.my.checkIn')}
          </Button>
        )}
      </div>
      {checking && (
        <AttendanceCheckScreen
          direction="in"
          locationChecked={me.locationChecked}
          locationRequired={me.locationRequired === true}
          onClose={() => setChecking(false)}
        />
      )}
    </>
  );
}
