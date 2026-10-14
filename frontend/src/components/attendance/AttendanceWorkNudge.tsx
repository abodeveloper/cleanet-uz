import { useEffect, useRef, useState } from 'react';
import { LogIn } from 'lucide-react';
import { useTranslation } from '@/i18n';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  onWorkStarted,
  shouldNudgeWorkStart,
  useAttendanceMe,
} from '@/modules/attendance';
import { AttendanceCheckScreen } from './AttendanceCheckScreen';

/**
 * Xodim ish BOSHLAGANDA — kelgani hali belgilanmagan bo'lsa — bir marta
 * so'raydi. TO'SIQ EMAS: ish allaqachon bajarilgan, «Keyinroq» bosilsa bir
 * soat qayta so'ralmaydi. Belgilash shu yerning o'zida ochiladi.
 *
 * Signal umumiy api qatlamidan keladi (`announceWorkStarted`), shuning uchun
 * ish boshlanadigan har ekranga alohida ulash shart emas.
 */
export function AttendanceWorkNudge({ enabled }: { enabled: boolean }) {
  const { t } = useTranslation();
  const me = useAttendanceMe(enabled);
  const [open, setOpen] = useState(false);
  const [checking, setChecking] = useState(false);
  const lastNudged = useRef<number | null>(null);
  const refetch = useRef(me.refetch);
  refetch.current = me.refetch;

  useEffect(() => {
    if (!enabled) return;
    return onWorkStarted(() => {
      // Boshqa qurilmada belgilagan bo'lishi mumkin — eski keshga ishonmaymiz.
      void refetch.current().then(({ data }) => {
        const now = Date.now();
        if (!shouldNudgeWorkStart(data, lastNudged.current, now)) return;
        lastNudged.current = now;
        setOpen(true);
      });
    });
  }, [enabled]);

  const data = me.data;
  if (!data?.tracked) return null;
  const canCheck = data.phoneAllowed && data.hasFace && data.engineReady;

  return (
    <>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>{t('attendance.nudge.title')}</DialogTitle>
            <DialogDescription>
              {t(
                !data.hasFace
                  ? 'attendance.my.noFace'
                  : canCheck
                    ? 'attendance.nudge.text'
                    : 'attendance.nudge.textKiosk',
              )}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              {t(canCheck ? 'attendance.nudge.later' : 'attendance.nudge.ok')}
            </Button>
            {canCheck && (
              <Button
                type="button"
                onClick={() => {
                  setOpen(false);
                  setChecking(true);
                }}
              >
                <LogIn className="size-4" />
                {t('attendance.my.checkIn')}
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
      {checking && (
        <AttendanceCheckScreen
          direction="in"
          locationChecked={data.locationChecked}
          locationRequired={data.locationRequired === true}
          workshop={data.workshop ?? null}
          onClose={() => setChecking(false)}
        />
      )}
    </>
  );
}
