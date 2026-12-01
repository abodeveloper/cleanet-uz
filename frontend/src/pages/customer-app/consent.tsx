import { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { LockKeyhole } from 'lucide-react';
import { customerAppApi } from '@/modules/customer-app';
import { Retry, haptic, useApp, useBackButton } from './shared';
import { takePendingConsent } from './consent-store';
import { BottomSheet, Card, Hero, IconBadge, PrimaryButton, Reveal, ScreenSkeleton } from './ui';

/**
 * Shaxsiy ma'lumotlarga rozilik (2026-12-01, rahbar: «Qatepa'dagidek»).
 * Kirishdan OLDIN oyna: shaxsiy ma'lumot belgisi BO'SH turadi va
 * belgilanmaguncha tugma ishlamaydi (rahbar qarori); aksiya SMS belgisi ham
 * bo'sh (qonun — oldindan rozilik). Kirgach tanlov serverga yoziladi
 * (`takePendingConsent`). Botda yoki operator ochgan eski mijoz — Kabinetni
 * birinchi ochganda shu oyna darvoza bo'lib chiqadi (`ConsentGate`). Qaror
 * serverda: rozilik yo'q bo'lsa shaxsiy endpointlar yopiq.
 */

function Check({ checked, onChange, children }: { checked: boolean; onChange: (v: boolean) => void; children: React.ReactNode }) {
  return (
    <label className="flex cursor-pointer items-start gap-3 py-2 text-left">
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="mt-0.5 size-5 shrink-0 accent-(--accent)"
      />
      <span className="text-[14.5px] leading-snug">{children}</span>
    </label>
  );
}

/**
 * Rozilik oynasi. `gate` — kirgan, lekin rozilik bermagan mijoz: yopib
 * bo'lmaydi (faqat siyosatni o'qish mumkin).
 */
export function ConsentSheet({
  mode,
  askPromo,
  busy,
  error,
  onAccept,
  onClose,
}: {
  mode: 'signIn' | 'gate';
  askPromo: boolean;
  busy?: boolean;
  error?: boolean;
  onAccept: (promoSms: boolean) => void;
  onClose?: () => void;
}) {
  const { t, go, webApp } = useApp();
  const [pd, setPd] = useState(false);
  const [promo, setPromo] = useState(false);
  return (
    // Pastdan chiquvchi varaq (Qatepa'dagidek): klaviatura yo'q, markaziy oyna shart emas.
    <BottomSheet onClose={() => onClose?.()}>
      <div className="pt-1 text-center">
        <span className="mx-auto block w-fit">
          <IconBadge icon={LockKeyhole} tone="brand" size={56} />
        </span>
        <p className="mt-3 text-[20px] font-extrabold leading-snug">
          {mode === 'gate' ? t('customerApp.consent.gateTitle') : t('customerApp.consent.signInTitle')}
        </p>
        <p className="mx-auto mt-1 max-w-[300px] text-[14px] leading-snug text-(--muted)">
          {mode === 'gate' ? t('customerApp.consent.gateText') : t('customerApp.consent.signInText')}
        </p>
      </div>
      <div className="mx-auto mt-4 max-w-[340px]">
        <Check checked={pd} onChange={(v) => { haptic(webApp, 'select'); setPd(v); }}>
          {t('customerApp.consent.pd')}
        </Check>
        {askPromo ? (
          <Check checked={promo} onChange={(v) => { haptic(webApp, 'select'); setPromo(v); }}>
            {t('customerApp.consent.promo')}
          </Check>
        ) : null}
      </div>
      {error ? <p className="mt-2 text-center text-[13.5px] font-semibold">{t('customerApp.consent.failed')}</p> : null}
      <PrimaryButton className="mt-4" disabled={!pd} busy={busy} onClick={() => onAccept(promo)}>
        {t('customerApp.consent.continue')}
      </PrimaryButton>
      <button
        type="button"
        onClick={() => {
          haptic(webApp, 'tap');
          onClose?.();
          go('privacy');
        }}
        className="ca-press mx-auto mt-4 block max-w-[280px] text-center text-[13px] leading-snug text-(--muted) underline underline-offset-2"
      >
        {t('customerApp.consent.policy')}
      </button>
    </BottomSheet>
  );
}

/** «Maxfiylik siyosati» — server matni (korxona nomi va telefoni bilan). */
export function PrivacyScreen() {
  const { t, locale, go } = useApp();
  const back = useCallback(() => go(), [go]);
  useBackButton(back, true);
  const { data, isError, refetch } = useQuery({
    queryKey: ['customer-app', 'privacy', locale],
    queryFn: () => customerAppApi.privacy(locale),
    staleTime: 10 * 60_000,
  });
  if (isError) return <Retry t={t} onRetry={() => void refetch()} />;
  if (!data) return <ScreenSkeleton />;
  return (
    <div className="pb-16">
      <Hero className="pb-16">
        <h1 className="text-[28px] font-extrabold tracking-tight">{data.title}</h1>
        <p className="mt-1 text-[13px] opacity-85">{t('customerApp.consent.updated', { date: data.updatedAt.split('-').reverse().join('.') })}</p>
      </Hero>
      <div className="relative z-10 mx-auto -mt-10 max-w-lg space-y-3 px-4">
        <Reveal>
          <Card className="p-4 text-[14.5px] leading-relaxed">{data.intro}</Card>
        </Reveal>
        {data.sections.map((s, i) => (
          <Reveal key={s.title} delay={Math.min(i, 5) * 40}>
            <Card className="p-4">
              <p className="text-[15.5px] font-extrabold">{s.title}</p>
              <ul className="mt-2 space-y-1.5">
                {s.items.map((item) => (
                  <li key={item} className="flex gap-2 text-[14px] leading-snug">
                    <span aria-hidden className="mt-[7px] size-1.5 shrink-0 rounded-full bg-(--accent)" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </Card>
          </Reveal>
        ))}
      </div>
    </div>
  );
}

/**
 * Kirgan, lekin rozilik bermagan mijoz — bir martalik oyna. Kirish paytidagi
 * tanlov bo'lsa (`takePendingConsent`) — oynasiz o'zi yoziladi. Siyosat
 * sahifasida oyna yashirinadi (o'qib qaytadi).
 */
export function ConsentGate({ askPromo, onDone }: { askPromo: boolean; onDone: () => Promise<void> }) {
  const { companyId, webApp } = useApp();
  const onPolicy = useLocation().pathname.endsWith('/privacy');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const accept = useCallback(
    async (promoSms: boolean) => {
      setBusy(true);
      setError(false);
      try {
        await customerAppApi.acceptPrivacy(promoSms);
        haptic(webApp, 'success');
        await onDone();
      } catch {
        setError(true);
      } finally {
        setBusy(false);
      }
    },
    [onDone, webApp],
  );
  const [auto] = useState(() => takePendingConsent(companyId));
  const autoTried = useRef(false);
  useEffect(() => {
    if (!auto || autoTried.current) return;
    autoTried.current = true;
    void accept(auto.promoSms);
  }, [auto, accept]);
  // Kirishda rozi bo'lgan — yozilguncha oyna ko'rsatilmaydi (xato bo'lsa chiqadi).
  if (onPolicy || (auto && !error)) return null;
  return <ConsentSheet mode="gate" askPromo={askPromo} busy={busy} error={error} onAccept={(p) => void accept(p)} />;
}
