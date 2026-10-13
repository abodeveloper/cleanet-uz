import { useEffect, useRef, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { Check, CheckCircle2, Copy, ExternalLink, Loader2, Tablet } from 'lucide-react';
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
  useRenewAttendanceKioskPairing,
  type AttendanceKiosk,
  type AttendanceKioskPairing,
} from '@/modules/attendance';

/**
 * Berilgan kodlar — faqat shu sahifa XOTIRASIDA (bazada xeshi, diskka
 * yozilmaydi). Oyna yopilib qayta ochilsa O'SHA kod qolgan vaqti bilan
 * chiqadi; aks holda har ochilishda yangi kod berilib, sanoq yana 10
 * daqiqadan boshlanar va planshetga yozib bo'lingan kod o'lardi.
 */
const issued = new Map<string, AttendanceKioskPairing>();

function stillValid(id: string | undefined): AttendanceKioskPairing | null {
  const p = id ? issued.get(id) : undefined;
  if (!p?.pairingExpiresAt) return null;
  // Tugashiga 15 soniyadan kam qolgan kodni ko'rsatish befoyda.
  return new Date(p.pairingExpiresAt).getTime() - Date.now() > 15_000 ? p : null;
}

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
 *
 * `kiosk` berilsa — hali ULANMAGAN qurilmaning oynasi qayta ochilmoqda: kod
 * bazada xesh, uni qayta ko'rsatib bo'lmaydi, shuning uchun darhol YANGI kod
 * olinadi (eskisi ishlamay qoladi). Avval oyna bir yopilsa qator «Ulanmoqda»
 * bo'lib qolar va kodni hech qayerdan olib bo'lmasdi.
 */
export function KioskPairingDialog({
  kiosk,
  onClose,
}: {
  kiosk?: AttendanceKiosk | null;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const create = useCreateAttendanceKiosk();
  const renew = useRenewAttendanceKioskPairing();
  const [name, setName] = useState('');
  const [pairing, setPairingState] = useState<AttendanceKioskPairing | null>(() =>
    stillValid(kiosk?.id),
  );
  /** Hozir YANGI kod berildimi (eskisi o'ldi) — izoh faqat shunda chiqadi. */
  const [renewed, setRenewed] = useState(false);
  const setPairing = (p: AttendanceKioskPairing) => {
    issued.set(p.id, p);
    setPairingState(p);
  };
  const [copied, setCopied] = useState(false);
  const renewKiosk = renew.mutateAsync;
  const kioskId = kiosk?.id;

  // Bir marta: takror so'rov (StrictMode) ekrandagi kodni o'ldirib qo'yardi.
  // Natija PROMISE orqali olinadi: `mutate(…, { onSuccess })` chaqiruvi
  // StrictMode'dagi qayta ulanishda javobini yo'qotadi va oyna abadiy
  // «yuklanmoqda» bo'lib qolardi.
  const asked = useRef(false);
  useEffect(() => {
    if (!kioskId || asked.current || stillValid(kioskId)) return;
    asked.current = true;
    renewKiosk(kioskId)
      .then((p) => {
        setRenewed(true);
        setPairing(p);
      })
      .catch((err) => {
        appToast.fromError(err);
        onClose();
      });
    // Faqat oyna ochilganda: har renderda yangi kod eskisini o'ldirardi.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kioskId]);
  const kiosks = useAttendanceKiosks(Boolean(pairing), pairing ? 3000 : undefined);
  const paired = Boolean(pairing && kiosks.data?.find((k) => k.id === pairing.id)?.paired);
  const [left, setLeft] = useState(() =>
    pairing?.pairingExpiresAt
      ? Math.max(0, Math.round((new Date(pairing.pairingExpiresAt).getTime() - Date.now()) / 1000))
      : 0,
  );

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

  /** Muddati o'tgan kod — O'SHA qurilmaga yangisi (yangi qator ochilmaydi). */
  const again = () => {
    if (!pairing) return;
    renewKiosk(pairing.id)
      .then((p) => setPairing(p))
      .catch((err) => appToast.fromError(err));
  };

  /** Kodli havola: planshetda ochilsa kod o'zi to'ldiriladi. */
  const copyLink = async () => {
    if (!pairing) return;
    try {
      await navigator.clipboard.writeText(kioskUrl(pairing.code));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      appToast.error(t('attendance.kiosk.pair.copyFailed'));
    }
  };

  const mmss = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t('attendance.kiosk.pair.title')}</DialogTitle>
        </DialogHeader>
        <DialogBody className="space-y-4">
          {!pairing && kiosk ? (
            <div className="flex justify-center py-10">
              <Loader2 className="size-6 animate-spin text-muted-foreground" />
            </div>
          ) : !pairing ? (
            <>
              <p className="text-sm text-muted-foreground">{t('attendance.kiosk.pair.intro')}</p>
              <label className="flex flex-col gap-1.5 text-xs font-medium text-muted-foreground">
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
              {kiosk && (
                <p className="text-sm text-muted-foreground">
                  <span className="font-semibold text-foreground">{pairing.name}</span>
                  {renewed && ` · ${t('attendance.kiosk.pair.renewed')}`}
                </p>
              )}
              <ol className="space-y-3 text-sm">
                <li className="flex gap-2.5">
                  <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-semibold text-primary">1</span>
                  <div className="min-w-0 flex-1 space-y-2">
                    <p>{t('attendance.kiosk.pair.step1')}</p>
                    <p className="truncate rounded-lg bg-muted/50 px-3 py-2 font-mono text-xs">
                      {kioskUrl()}
                    </p>
                    <div className="flex flex-wrap gap-2">
                      <Button type="button" variant="outline" size="sm" onClick={copyLink}>
                        {copied ? <Check className="size-4" /> : <Copy className="size-4" />}
                        {t(
                          copied
                            ? 'attendance.kiosk.pair.linkCopied'
                            : 'attendance.kiosk.pair.copyLink',
                        )}
                      </Button>
                      <Button type="button" variant="outline" size="sm" asChild>
                        <a href={kioskUrl(pairing.code)} target="_blank" rel="noreferrer">
                          <ExternalLink className="size-4" />
                          {t('attendance.kiosk.pair.open')}
                        </a>
                      </Button>
                    </div>
                  </div>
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
          {!pairing && kiosk ? (
            <Button type="button" variant="outline" onClick={onClose}>
              {t('common.actions.cancel')}
            </Button>
          ) : !pairing ? (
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
              disabled={renew.isPending}
              onClick={again}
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
