import { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, Check as CheckIcon, LockKeyhole } from 'lucide-react';
import { customerAppApi } from '@/modules/customer-app';
import { Retry, haptic, useApp, useBackButton } from './shared';
import { takePendingConsent } from './consent-store';
import { BottomSheet, Card, Hero, IconBadge, PrimaryButton, Reveal, ScreenPortal, ScreenSkeleton } from './ui';

/**
 * Shaxsiy ma'lumotlarga rozilik (2026-12-01, rahbar: «Qatepa'dagidek»).
 * Kirishdan OLDIN oyna: shaxsiy ma'lumot belgisi BO'SH turadi va
 * belgilanmaguncha tugma ishlamaydi (rahbar qarori); aksiya SMS belgisi ham
 * bo'sh (qonun — oldindan rozilik). Kirgach tanlov serverga yoziladi
 * (`takePendingConsent`). Botda yoki operator ochgan eski mijoz — Kabinetni
 * birinchi ochganda shu oyna darvoza bo'lib chiqadi (`ConsentGate`). Qaror
 * serverda: rozilik yo'q bo'lsa shaxsiy endpointlar yopiq.
 */

/**
 * Belgi qatori — butun qator bosiladi, belgi o'zimizniki (brauzer checkbox'i
 * har telefonda boshqacha va «xunuk» chiqardi, rahbar 2026-12-01). Asl
 * `input` ko'rinmas holda qoladi: ekran o'quvchi va klaviatura uchun.
 */
function Check({ checked, onChange, children }: { checked: boolean; onChange: (v: boolean) => void; children: React.ReactNode }) {
  return (
    <label className="ca-press flex cursor-pointer items-start gap-3 px-4 py-3.5 text-left">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="peer sr-only" />
      <span
        aria-hidden
        className={`mt-px flex size-[22px] shrink-0 items-center justify-center rounded-[7px] border-2 transition-colors duration-150 peer-focus-visible:ring-2 peer-focus-visible:ring-(--accent)/40 ${
          checked ? 'border-(--accent) bg-(--accent) text-white' : 'border-(--muted)/45 bg-(--card)'
        }`}
      >
        <CheckIcon className={`size-[15px] transition-transform duration-150 ${checked ? 'scale-100' : 'scale-0'}`} strokeWidth={3.2} />
      </span>
      <span className="text-[15px] leading-snug">{children}</span>
    </label>
  );
}

/**
 * Rozilik oynasi. `gate` — kirgan, lekin rozilik bermagan mijoz: yopib
 * bo'lmaydi (faqat siyosatni o'qish mumkin).
 *
 * Siyosat — matn ichidagi havola (boshqa ilovalardagidek) va oyna USTIDA
 * to'liq ekran bo'lib ochiladi; «Orqaga» — shu oynaga, belgilar joyida.
 * Ilgari havola oynani yopib, `privacy` sahifasiga o'tardi: qaytganda oyna
 * yo'q edi va kirish boshidan boshlanardi (rahbar 2026-12-01).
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
  const { t, webApp } = useApp();
  const [pd, setPd] = useState(false);
  const [promo, setPromo] = useState(false);
  const [policyOpen, setPolicyOpen] = useState(false);
  const closePolicy = useCallback(() => setPolicyOpen(false), []);
  return (
    <>
      {/* Pastdan chiquvchi varaq (Qatepa'dagidek): klaviatura yo'q, markaziy oyna shart emas. */}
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
        <div className="mt-5 divide-y divide-(--line) overflow-hidden rounded-2xl border border-(--line)">
          <Check checked={pd} onChange={(v) => { haptic(webApp, 'select'); setPd(v); }}>
            {t('customerApp.consent.pdPre')}
            <button
              type="button"
              onClick={(e) => {
                // Qator ichida — belgini almashtirmasin, faqat siyosatni ochsin.
                e.preventDefault();
                e.stopPropagation();
                haptic(webApp, 'tap');
                setPolicyOpen(true);
              }}
              className="font-semibold text-(--accent) underline decoration-(--accent)/35 underline-offset-[3px]"
            >
              {t('customerApp.consent.pdLink')}
            </button>
            {t('customerApp.consent.pdPost')}
          </Check>
          {askPromo ? (
            <Check checked={promo} onChange={(v) => { haptic(webApp, 'select'); setPromo(v); }}>
              {t('customerApp.consent.promo')}
            </Check>
          ) : null}
        </div>
        {error ? <p className="mt-3 text-center text-[13.5px] font-semibold text-(--danger)">{t('customerApp.consent.failed')}</p> : null}
        <PrimaryButton className="mt-5" disabled={!pd} busy={busy} onClick={() => onAccept(promo)}>
          {t('customerApp.consent.continue')}
        </PrimaryButton>
      </BottomSheet>
      {policyOpen ? <PolicyOverlay onBack={closePolicy} /> : null}
    </>
  );
}

/**
 * Siyosat — rozilik oynasi ustida to'liq ekran. O'z «Orqaga» tugmasi bor
 * (brauzerdagi umumiy tugma oyna ostida qolardi), Telegram'da tizim tugmasi ham.
 */
function PolicyOverlay({ onBack }: { onBack: () => void }) {
  const { t } = useApp();
  useBackButton(onBack, true);
  return (
    <ScreenPortal>
      <div className="ca-up fixed inset-0 z-[60] overflow-y-auto bg-(--bg)" role="dialog" aria-modal>
        <div className="sticky top-0 z-10 flex items-center gap-2 border-b border-(--line) bg-(--card)/95 px-2 pb-2 pt-[max(8px,env(safe-area-inset-top))] backdrop-blur">
          <button
            type="button"
            onClick={onBack}
            aria-label={t('customerApp.consent.policyBack')}
            className="ca-press flex size-10 items-center justify-center rounded-full"
          >
            <ArrowLeft className="size-5" />
          </button>
          <p className="text-[16px] font-bold">{t('customerApp.consent.policyShort')}</p>
        </div>
        <PolicyBody />
      </div>
    </ScreenPortal>
  );
}

/** Siyosat matni (server, korxona nomi va telefoni bilan) — sahifa va oyna uchun bitta. */
function PolicyBody({ hero = false }: { hero?: boolean }) {
  const { t, locale } = useApp();
  const { data, isError, refetch } = useQuery({
    queryKey: ['customer-app', 'privacy', locale],
    queryFn: () => customerAppApi.privacy(locale),
    staleTime: 10 * 60_000,
  });
  if (isError) return <Retry t={t} onRetry={() => void refetch()} />;
  if (!data) return <ScreenSkeleton />;
  const updated = t('customerApp.consent.updated', { date: data.updatedAt.split('-').reverse().join('.') });
  const cards = (
    <>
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
    </>
  );
  if (!hero) {
    return (
      <div className="mx-auto max-w-lg space-y-3 px-4 pb-[max(env(safe-area-inset-bottom),24px)] pt-4">
        {/* Nom yuqoridagi panelda — bu yerda faqat sana (takror sarlavha yo'q). */}
        <p className="px-1 text-[13px] text-(--muted)">{updated}</p>
        {cards}
      </div>
    );
  }
  return (
    <div className="pb-16">
      <Hero className="pb-16">
        <h1 className="text-[28px] font-extrabold tracking-tight">{data.title}</h1>
        <p className="mt-1 text-[13px] opacity-85">{updated}</p>
      </Hero>
      <div className="relative z-10 mx-auto -mt-10 max-w-lg space-y-3 px-4">{cards}</div>
    </div>
  );
}

/** «Maxfiylik siyosati» sahifasi (Profil → korxona bo'limi). */
export function PrivacyScreen() {
  const { go } = useApp();
  const back = useCallback(() => go(), [go]);
  useBackButton(back, true);
  return <PolicyBody hero />;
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
