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
  holdWorkNudge,
  onCheckInRequired,
  onWorkStarted,
  releaseWorkNudge,
  shouldNudgeWorkStart,
  useAttendanceMe,
  type CheckInBlockReason,
} from '@/modules/attendance';
import { AttendanceCheckScreen } from './AttendanceCheckScreen';

/**
 * Ikki holat, bitta oyna:
 * - ESLATMA — xodim ish BOSHLAGANDA kelgani hali belgilanmagan bo'lsa bir
 *   marta so'raydi; ish allaqachon bajarilgan, «Keyinroq» bosilsa bir soat
 *   qayta so'ralmaydi;
 * - TO'SIQ — korxona «kelmasdan ish boshlab bo'lmaydi» ni yoqqan va server
 *   ishni rad etdi: oyna nega ekanini aytadi va belgilashni shu yerda
 *   ochadi (xato toast'i chiqmaydi — `isHandledByDialog`).
 *
 * Signal umumiy api qatlamidan keladi (`announceWorkStarted`), shuning uchun
 * ish boshlanadigan har ekranga alohida ulash shart emas.
 */
export function AttendanceWorkNudge({ enabled }: { enabled: boolean }) {
  const { t } = useTranslation();
  const me = useAttendanceMe(enabled);
  const [open, setOpen] = useState(false);
  // `null` — eslatma; aks holda server ishni rad etgan sabab.
  const [blocked, setBlocked] = useState<CheckInBlockReason | null>(null);
  const [checking, setChecking] = useState(false);
  const lastNudged = useRef<number | null>(null);
  const refetch = useRef(me.refetch);
  refetch.current = me.refetch;
  // Navbatdagi boshqa savol (mashina) shu oyna va belgilash ekrani yopilguncha kutadi.
  const holding = useRef(false);
  const release = () => {
    if (!holding.current) return;
    holding.current = false;
    releaseWorkNudge();
  };

  useEffect(() => {
    if (!enabled) return;
    return onWorkStarted(() => {
      // Javob kelguncha navbat band — mashina savoli bundan oldin ochilmasin.
      if (!holding.current) {
        holding.current = true;
        holdWorkNudge();
      }
      // Boshqa qurilmada belgilagan bo'lishi mumkin — eski keshga ishonmaymiz.
      void refetch.current().then(({ data }) => {
        const now = Date.now();
        if (!shouldNudgeWorkStart(data, lastNudged.current, now)) {
          release();
          return;
        }
        lastNudged.current = now;
        setBlocked(null);
        setOpen(true);
      });
    });
  }, [enabled]);

  useEffect(() => {
    if (!enabled) return;
    return onCheckInRequired((reason) => {
      void refetch.current();
      setBlocked(reason);
      setOpen(true);
    });
  }, [enabled]);

  useEffect(() => {
    if (!open && !checking) release();
  }, [open, checking]);
  useEffect(() => release, []);

  // To'siq oynasi `me` hali kelmagan bo'lsa ham chiqadi — xato toast'i
  // o'chirilgan, aks holda odam hech qanday javob ko'rmasdi.
  const data = me.data?.tracked ? me.data : null;
  if (!data && !blocked) return null;
  const canCheck = Boolean(data?.phoneAllowed && data.hasFace && data.engineReady);

  return (
    <>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>
              {t(
                blocked === 'checked_out'
                  ? 'attendance.nudge.checkedOutTitle'
                  : blocked
                    ? 'attendance.nudge.requiredTitle'
                    : 'attendance.nudge.title',
              )}
            </DialogTitle>
            <DialogDescription>
              {t(
                blocked === 'checked_out'
                  ? 'attendance.nudge.checkedOutText'
                  : data && !data.hasFace
                    ? 'attendance.my.noFace'
                    : blocked
                      ? canCheck
                        ? 'attendance.nudge.requiredText'
                        : 'attendance.nudge.requiredKiosk'
                      : canCheck
                        ? 'attendance.nudge.text'
                        : 'attendance.nudge.textKiosk',
              )}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              {t(
                blocked
                  ? 'attendance.nudge.cancel'
                  : canCheck
                    ? 'attendance.nudge.later'
                    : 'attendance.nudge.ok',
              )}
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
      {checking && data && (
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
