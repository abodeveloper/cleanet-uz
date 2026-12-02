import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, MessageSquareText, Phone, RotateCw } from 'lucide-react';
import { extractUzPhoneDigits } from '@/lib/phone';
import type { CustomerAppCodeSent } from '@/modules/customer-app';
import { haptic, useApp, type T } from './shared';
import { CenterSheet, IconBadge, PrimaryButton } from './ui';

/**
 * Telefon raqami → 4 xonali kod. Ikki joyda BITTA oqim:
 * - brauzerdagi Kabinetga kirish (kod mijozning o'ziga — SMS yoki bot);
 * - yaqinining kartasini kuzatish (kod karta EGASIGA — u rozi bo'lsa aytadi);
 * - asosiy raqamni almashtirish (kod YANGI raqamga — u mijozniki ekanining isboti).
 *
 * Kod javobda hech qachon kelmaydi. Raqam bazada bo'lmasa ham kirishda
 * «kod yuborildi» deyiladi — server kim mijoz ekanini aytmaydi.
 */
export function CodeSheet({
  title,
  text,
  phoneLabel,
  codeText,
  requestCode,
  verify,
  onDone,
  onClose,
  contactHint,
  footer,
  onSmsUnavailable,
}: {
  title: string;
  text: string;
  /** Maydon nomi — kirishda «Telefon raqamingiz», oilada yaqinining raqami. */
  phoneLabel?: string;
  /** Kod bosqichidagi izoh — `{{phone}}` yashirin raqam. */
  codeText: (phone: string) => string;
  requestCode: (phone: string) => Promise<CustomerAppCodeSent>;
  verify: (phone: string, code: string) => Promise<unknown>;
  onDone: () => void;
  onClose: () => void;
  /** Kirishda: kod kelmasa nima qilish (raqam bazada boshqacha yozilgan bo'lishi mumkin). */
  contactHint?: boolean;
  /** Raqam bosqichi ostida — boshqa kirish usuli («yoki Telegram orqali»). */
  footer?: React.ReactNode;
  /**
   * Korxonada SMS kod bilan kirish hozir yo'q (sabab — ichki ish, mijozga
   * aytilmaydi): boshqa usul bo'lsa shu chaqiriladi va oyna o'shanga o'tadi.
   */
  onSmsUnavailable?: () => void;
}) {
  const { t, webApp } = useApp();
  const [digits, setDigits] = useState('');
  const [sent, setSent] = useState<CustomerAppCodeSent | null>(null);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [left, setLeft] = useState(0);
  const codeRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (left <= 0) return;
    const id = window.setTimeout(() => setLeft((s) => s - 1), 1000);
    return () => window.clearTimeout(id);
  }, [left]);

  const phone = `+998${digits}`;
  const ask = async () => {
    if (digits.length !== 9 || busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await requestCode(phone);
      haptic(webApp, 'success');
      setSent(res);
      setCode('');
      setLeft(res.resendInSeconds);
      window.setTimeout(() => codeRef.current?.focus(), 50);
    } catch (e) {
      haptic(webApp, 'error');
      const err = codeError(t, e);
      if (err.unavailable && onSmsUnavailable) {
        onSmsUnavailable();
        return;
      }
      setError(err.text);
      if (err.wait) setLeft(err.wait);
    } finally {
      setBusy(false);
    }
  };

  const submit = async (value: string) => {
    if (value.length !== 4 || busy) return;
    setBusy(true);
    setError(null);
    try {
      await verify(phone, value);
      haptic(webApp, 'success');
      onDone();
    } catch (e) {
      haptic(webApp, 'error');
      setError(codeError(t, e).text);
      setCode('');
      codeRef.current?.focus();
    } finally {
      setBusy(false);
    }
  };

  // Android Chrome: SMS kelishi bilan kodni o'zi qo'yadi (WebOTP; SMS
  // oxirida «@domen #kod» qatori bor — `smsLoginCode`). iPhone buni
  // `autocomplete="one-time-code"` orqali klaviatura ustida taklif qiladi.
  // Faqat kirishda: oila kodi BOSHQA odamning telefoniga boradi.
  useEffect(() => {
    if (!sent || !contactHint || !('OTPCredential' in window)) return;
    const ctrl = new AbortController();
    navigator.credentials
      .get({ otp: { transport: ['sms'] }, signal: ctrl.signal } as CredentialRequestOptions)
      .then((cred) => {
        const value = ((cred as { code?: string } | null)?.code ?? '').replace(/\D/g, '').slice(0, 4);
        if (value.length === 4) {
          setCode(value);
          void submit(value);
        }
      })
      .catch(() => undefined);
    return () => ctrl.abort();
    // Yangi kod so'ralganda qayta tinglaydi (`sent` almashadi); `submit` ning
    // shu yerda kerakli qismi (raqam) `sent` bilan birga o'zgarmaydi.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sent, contactHint]);

  return (
    <CenterSheet onClose={onClose}>
      {!sent ? (
        <form
          className="space-y-5 px-1 pb-1"
          onSubmit={(e) => {
            e.preventDefault();
            void ask();
          }}
        >
          <div className="flex items-start gap-3 pr-9">
            <IconBadge icon={Phone} tone="brand" size={44} />
            <div className="min-w-0">
              <p className="text-[18px] font-extrabold leading-snug">{title}</p>
              <p className="mt-0.5 text-[13.5px] leading-snug text-(--muted)">{text}</p>
            </div>
          </div>
          <label className="block">
            <span className="mb-1.5 block text-[13px] font-bold text-(--muted)">{phoneLabel ?? t('customerApp.code.phoneLabel')}</span>
            <span className="flex h-13 items-center gap-2 rounded-[14px] bg-(--card-2) px-4 focus-within:ring-2 focus-within:ring-(--accent)">
              <span className="text-[17px] font-bold text-(--muted)">+998</span>
              <input
                id="ca-code-phone"
                type="tel"
                inputMode="numeric"
                autoComplete="tel-national"
                autoFocus
                value={groupLocal(digits)}
                placeholder="90 123 45 67"
                onChange={(e) => {
                  setDigits(extractUzPhoneDigits(e.target.value));
                  // Kutish va chegara RAQAMGA bog'liq — boshqa raqamda yo'q.
                  setLeft(0);
                  setError(null);
                }}
                className="min-w-0 flex-1 bg-transparent text-[17px] font-bold tracking-wide outline-none placeholder:font-medium placeholder:text-(--muted)/60"
              />
            </span>
          </label>
          {error ? <p className="text-[13.5px] font-semibold text-(--danger)">{error}</p> : null}
          {/* Chegara tugaguncha tugma o'chiq va QACHON ochilishini aytadi —
              ilgari faol turar, bosilsa yana o'sha xato chiqardi. */}
          <PrimaryButton className="h-12" onClick={() => void ask()} busy={busy} disabled={digits.length !== 9 || busy || left > 0}>
            {left > 90
              ? t('customerApp.code.sendAt', { time: unlockLabel(t, left) })
              : left > 0
                ? t('customerApp.code.resendIn', { time: clock(left) })
                : t('customerApp.code.send')}
          </PrimaryButton>
          {footer}
        </form>
      ) : (
        // Kod bosqichi — markazda, bosqichlar orasida HAVO: ilgari sarlavha,
        // kataklar va pastki havolalar bir-biriga yopishib turardi (egasi,
        // 2026-12-02). Asosiy amal — kod; «Qayta yuborish» — tugma, «Raqamni
        // o'zgartirish» — uning ostida ikkinchi darajali havola.
        <div className="px-1 pb-1 pt-3 text-center">
          <span
            className="mx-auto flex size-14 items-center justify-center rounded-full"
            style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
          >
            <MessageSquareText className="size-6" />
          </span>
          <p className="mt-3.5 text-[19px] font-extrabold leading-snug">{t('customerApp.code.enterTitle')}</p>
          <p className="mx-auto mt-1 max-w-[290px] text-[14px] leading-snug text-(--muted)">{codeText(sent.phone)}</p>
          <div className="mt-6">
            <CodeBoxes
              inputRef={codeRef}
              value={code}
              disabled={busy}
              onChange={(v) => {
                setCode(v);
                if (v.length === 4) void submit(v);
              }}
            />
          </div>
          {error ? <p className="mt-3 text-[13.5px] font-semibold text-(--danger)">{error}</p> : null}
          {contactHint && left <= 0 ? (
            <p className="mt-3 text-[13px] leading-snug text-(--muted)">{t('customerApp.code.noCodeNew')}</p>
          ) : null}
          <PrimaryButton
            variant="soft"
            className="mt-6 h-12 text-[15px] disabled:opacity-70"
            onClick={() => void ask()}
            disabled={left > 0 || busy}
          >
            <RotateCw className="size-4" />
            {left > 0 ? t('customerApp.code.resendIn', { time: clock(left) }) : t('customerApp.code.resend')}
          </PrimaryButton>
          <button
            type="button"
            className="ca-press mx-auto mt-2 flex h-10 items-center gap-1.5 px-3 text-[14px] font-bold text-(--muted)"
            onClick={() => {
              setSent(null);
              setError(null);
            }}
          >
            <ArrowLeft className="size-4" />
            {t('customerApp.code.changePhone')}
          </button>
        </div>
      )}
    </CenterSheet>
  );
}

/** To'rt katak — bitta yashirin maydon ustida (SMS kodini telefon o'zi qo'ya olsin). */
function CodeBoxes({
  value,
  onChange,
  disabled,
  inputRef,
}: {
  value: string;
  onChange: (v: string) => void;
  disabled: boolean;
  inputRef: React.RefObject<HTMLInputElement | null>;
}) {
  return (
    <label className="relative mx-auto flex w-fit gap-3" onClick={() => inputRef.current?.focus()}>
      {[0, 1, 2, 3].map((i) => (
        <span
          key={i}
          className="flex h-16 w-14 items-center justify-center rounded-[16px] bg-(--card-2) text-[28px] font-extrabold tabular-nums"
          style={value.length === i ? { boxShadow: 'inset 0 0 0 2px var(--accent)' } : undefined}
        >
          {value[i] ?? ''}
        </span>
      ))}
      <input
        ref={inputRef}
        id="ca-code-value"
        aria-label="code"
        type="text"
        inputMode="numeric"
        autoComplete="one-time-code"
        maxLength={4}
        disabled={disabled}
        value={value}
        onChange={(e) => onChange(e.target.value.replace(/\D/g, '').slice(0, 4))}
        className="absolute inset-0 opacity-0"
      />
    </label>
  );
}

const groupLocal = (d: string) =>
  [d.slice(0, 2), d.slice(2, 5), d.slice(5, 7), d.slice(7, 9)].filter(Boolean).join(' ');

const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

/**
 * Chegara ochiladigan vaqt — Toshkent soati bilan («14:30», ertaga bo'lsa
 * «ertaga 09:15»). Chegara oxirgi 24 soat bo'yicha, kalendar kuni emas.
 */
function unlockLabel(t: T, waitSeconds: number): string {
  const tz = (ms: number) => new Date(ms + 5 * 3_600_000);
  const at = tz(Date.now() + waitSeconds * 1000);
  const today = tz(Date.now());
  const time = `${String(at.getUTCHours()).padStart(2, '0')}:${String(at.getUTCMinutes()).padStart(2, '0')}`;
  return at.getUTCDate() === today.getUTCDate() ? time : t('customerApp.code.tomorrowAt', { time });
}

/** Server xato KODI → mijoz tilidagi matn (server matni faqat o'zbekcha). */
function codeError(t: T, e: unknown): { text: string; wait?: number; unavailable?: boolean } {
  const data = (e as { response?: { data?: { code?: string; waitSeconds?: number } } })?.response?.data;
  switch (data?.code) {
    case 'CODE_COOLDOWN':
      return { text: t('customerApp.code.errors.cooldown', { seconds: data.waitSeconds ?? 60 }), wait: data.waitSeconds };
    // Aniq vaqt bilan (yangi server `waitSeconds` beradi); eski serverda — oddiy gap.
    case 'CODE_DAILY':
      return data.waitSeconds
        ? { text: t('customerApp.code.errors.dailyAt', { time: unlockLabel(t, data.waitSeconds) }), wait: data.waitSeconds }
        : { text: t('customerApp.code.errors.daily') };
    case 'FAMILY_DAILY':
      return data.waitSeconds
        ? { text: t('customerApp.code.errors.familyDailyAt', { time: unlockLabel(t, data.waitSeconds) }), wait: data.waitSeconds }
        : { text: t('customerApp.code.errors.familyDaily') };
    case 'CODE_BUSY':
      return { text: t('customerApp.code.errors.busy') };
    // Ichki sabab (sozlama, shablon tasdig'i) mijozga AYTILMAYDI — bitta
    // oddiy gap; boshqa usul bo'lsa oyna o'zi unga o'tadi.
    case 'WEB_LOGIN_OFF':
    case 'WEB_LOGIN_PENDING':
      return { text: t('customerApp.code.errors.unavailable'), unavailable: true };
    case 'PHONE_INVALID':
      return { text: t('customerApp.code.errors.phone') };
    case 'CODE_WRONG':
      return { text: t('customerApp.code.errors.wrong') };
    case 'CODE_EXPIRED':
      return { text: t('customerApp.code.errors.expired') };
    case 'CODE_ATTEMPTS':
      return { text: t('customerApp.code.errors.attempts') };
    case 'CODE_NOT_SENT':
      return { text: t('customerApp.code.errors.notSent') };
    case 'FAMILY_NOT_FOUND':
      return { text: t('customerApp.code.errors.familyNotFound') };
    case 'FAMILY_OWN':
      return { text: t('customerApp.code.errors.familyOwn') };
    case 'FAMILY_DUPLICATE':
      return { text: t('customerApp.code.errors.familyDuplicate') };
    case 'FAMILY_LIMIT':
      return { text: t('customerApp.code.errors.familyLimit') };
    case 'PHONE_TAKEN':
      return { text: t('customerApp.code.errors.phoneTaken') };
    case 'PHONE_SAME':
      return { text: t('customerApp.code.errors.phoneSame') };
    default:
      return { text: t('customerApp.error') };
  }
}
