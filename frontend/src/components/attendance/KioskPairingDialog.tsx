import { useEffect, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { CheckCircle2, Tablet } from 'lucide-react';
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
import {
  useAttendanceKiosks,
  useCreateAttendanceKiosk,
  type AttendanceKioskPairing,
} from '@/modules/attendance';

/** Planshetda ochiladigan manzil — joriy sayt bo'yicha. */
function kioskUrl(code?: string): string {
  const base = `${window.location.origin}/kiosk`;
  return code ? `${base}?code=${encodeURIComponent(code)}` : base;
}

/**
 * Qurilma qo'shish: rahbar O'Z kompyuterida nom yozadi va ulash kodini
 * oladi; planshetda `/kiosk` ochib kodni kiritadi (yoki QR'ni skaner
 * qiladi). Planshetda hech kim tizimga KIRMAYDI.
 *
 * Kod ko'rsatilayotganda ro'yxat har 3 soniyada yangilanadi — planshet
 * ulanishi bilan oyna «Ulandi» ga o'tadi.
 */
export function KioskPairingDialog({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation();
  const create = useCreateAttendanceKiosk();
  const [name, setName] = useState('');
  const [pairing, setPairing] = useState<AttendanceKioskPairing | null>(null);
  const kiosks = useAttendanceKiosks(Boolean(pairing), pairing ? 3000 : undefined);
  const paired = Boolean(pairing && kiosks.data?.find((k) => k.id === pairing.id)?.paired);
  const [left, setLeft] = useState(0);

  useEffect(() => {
    if (!pairing?.pairingExpiresAt || paired) return;
    const end = new Date(pairing.pairingExpiresAt).getTime();
    const tick = () => setLeft(Math.max(0, Math.round((end - Date.now()) / 1000)));
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [pairing, paired]);

  const start = () =>
    create.mutate(name.trim(), {
      onSuccess: (p) => setPairing(p),
      onError: (err) => appToast.fromError(err),
    });

  const mmss = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t('attendance.kiosk.pair.title')}</DialogTitle>
        </DialogHeader>
        <DialogBody className="space-y-4">
          {!pairing ? (
            <>
              <p className="text-sm text-muted-foreground">{t('attendance.kiosk.pair.intro')}</p>
              <label className="block space-y-1.5 text-xs font-medium text-muted-foreground">
                {t('attendance.kiosk.name')}
                <Input
                  autoFocus
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={t('attendance.kiosk.namePlaceholder')}
                  maxLength={80}
                />
              </label>
            </>
          ) : paired ? (
            <div className="flex flex-col items-center gap-3 py-6 text-center">
              <CheckCircle2 className="size-14 text-emerald-500" />
              <p className="text-lg font-semibold">
                {t('attendance.kiosk.pair.done', { name: pairing.name })}
              </p>
              <p className="text-sm text-muted-foreground">{t('attendance.kiosk.pair.doneHint')}</p>
            </div>
          ) : left === 0 ? (
            <div className="space-y-2 py-4 text-center">
              <p className="text-base font-semibold">{t('attendance.kiosk.pair.expired')}</p>
              <p className="text-sm text-muted-foreground">{t('attendance.kiosk.pair.expiredHint')}</p>
            </div>
          ) : (
            <>
              <ol className="space-y-2 text-sm">
                <li className="flex gap-2.5">
                  <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-semibold text-primary">1</span>
                  <span>
                    {t('attendance.kiosk.pair.step1')}{' '}
                    <span className="font-semibold break-all">{kioskUrl()}</span>
                  </span>
                </li>
                <li className="flex gap-2.5">
                  <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-semibold text-primary">2</span>
                  <span>{t('attendance.kiosk.pair.step2')}</span>
                </li>
              </ol>
              <div className="flex items-center gap-4 rounded-2xl bg-muted/40 p-4">
                <div className="rounded-xl bg-white p-2">
                  <QRCodeSVG value={kioskUrl(pairing.code)} size={112} />
                </div>
                <div className="min-w-0 space-y-1">
                  <p className="text-xs text-muted-foreground">{t('attendance.kiosk.pair.code')}</p>
                  <p className="font-mono text-3xl font-bold tracking-widest">{pairing.code}</p>
                  <p className="text-xs text-muted-foreground">
                    {t('attendance.kiosk.pair.expiresIn', { time: mmss })}
                  </p>
                </div>
              </div>
              <p className="flex items-center gap-2 text-xs text-muted-foreground">
                <Tablet className="size-3.5" />
                {t('attendance.kiosk.pair.waiting')}
              </p>
            </>
          )}
        </DialogBody>
        <DialogFooter>
          {!pairing ? (
            <>
              <Button type="button" variant="outline" onClick={onClose}>
                {t('common.actions.cancel')}
              </Button>
              <Button
                type="button"
                disabled={name.trim().length < 2 || create.isPending}
                onClick={start}
              >
                {t('attendance.kiosk.pair.getCode')}
              </Button>
            </>
          ) : !paired && left === 0 ? (
            <Button
              type="button"
              onClick={() => {
                setPairing(null);
                start();
              }}
            >
              {t('attendance.kiosk.pair.newCode')}
            </Button>
          ) : (
            <Button type="button" variant={paired ? 'default' : 'outline'} onClick={onClose}>
              {t(paired ? 'attendance.kiosk.pair.finish' : 'common.actions.cancel')}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
