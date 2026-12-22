import { useEffect, useMemo, useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { BackButton } from '@/components/common/HeaderActions';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form';
import { OtpInput } from '@/components/ui/otp-input';
import { PasswordInput } from '@/components/ui/password-input';
import { PhoneInput } from '@/components/ui/phone-input';
import { useTranslation } from '@/i18n';
import { getErrorMessage } from '@/lib/app-toast';
import { formatPhoneDisplay } from '@/lib/phone';
import { cn } from '@/lib/utils';
import { authApi } from '@/modules/auth';
import {
  createNewPasswordSchema,
  createResetPhoneSchema,
  PASSWORD_MIN,
  type NewPasswordData,
  type ResetPhoneData,
} from './login-schemas';
import { LOGIN_INPUT, LoginHeading, LoginSubmit } from './parts';

const OTP_LENGTH = 4;
const STEPS = ['phone', 'code', 'password'] as const;
type Step = (typeof STEPS)[number];

/** Yuborilgan kod: kanali (serverning matni faqat o'zbekcha) va muddatlari (`Date.now()`). */
interface SentCode {
  channel: 'telegram' | 'sms' | 'unknown';
  expiresAt: number;
  resendAt: number;
}

/**
 * Muddatgacha qolgan soniya. Har soniya bittadan AYIRILMAYDI: brauzer fondagi
 * varaqda taymerni sekinlatadi — odam kodni Telegram'dan olib qaytganda soat
 * orqada qolgan bo'lardi.
 */
function useSecondsLeft(deadline: number): number {
  const [now, setNow] = useState(() => Date.now());
  const left = Math.max(0, Math.ceil((deadline - now) / 1000));
  const running = left > 0;
  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [running, deadline]);
  return left;
}

const clock = (seconds: number) =>
  `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;

/**
 * Parolni tiklash: raqam → kod → yangi parol. Xato FORMANING ichida chiqadi,
 * toast'da emas: telefonda toast sarlavha va tilni yopib qo'yardi.
 */
export function PasswordResetFlow({
  initialPhone,
  onExit,
  onDone,
}: {
  initialPhone: string;
  onExit: () => void;
  onDone: (phone: string) => void;
}) {
  const { t } = useTranslation();
  const [step, setStep] = useState<Step>('phone');
  const [phone, setPhone] = useState(initialPhone);
  const [code, setCode] = useState('');
  const [sent, setSent] = useState<SentCode | null>(null);

  const requestCode = async (value: string) => {
    const res = await authApi.requestPasswordReset(value);
    const now = Date.now();
    setPhone(value);
    setSent({
      channel: res.channel === 'telegram' || res.channel === 'sms' ? res.channel : 'unknown',
      expiresAt: now + (res.expiresInSeconds ?? 300) * 1000,
      resendAt: now + (res.resendInSeconds ?? 60) * 1000,
    });
    setStep('code');
  };

  const current = STEPS.indexOf(step);

  return (
    <>
      {/* Parol qadamidan KODGA qaytiladi: kod muddati shu yerda tugasa, yangisi
          o'sha qadamda so'raladi. */}
      {step === 'password' ? (
        <BackButton to="/login" label={t('login.reset.codeLabel')} onClick={() => setStep('code')} />
      ) : (
        <BackButton to="/login" label={t('login.reset.back')} onClick={onExit} />
      )}
      <div
        role="img"
        aria-label={t('login.reset.step', { current: current + 1, total: STEPS.length })}
        className="mt-3 mb-4 flex gap-1.5"
      >
        {STEPS.map((name, index) => (
          <span
            key={name}
            className={cn('h-1 w-8 rounded-full', index <= current ? 'bg-primary' : 'bg-muted')}
          />
        ))}
      </div>

      {step === 'phone' && <PhoneStep initialPhone={phone} onSubmit={requestCode} />}
      {step === 'code' && sent && (
        <CodeStep
          // Yangi kod — yangi qadam: kataklar bo'sh, taymerlar boshidan.
          key={sent.expiresAt}
          phone={phone}
          sent={sent}
          onResend={() => requestCode(phone)}
          onChangePhone={() => setStep('phone')}
          onVerified={(value) => {
            setCode(value);
            setStep('password');
          }}
        />
      )}
      {step === 'password' && (
        <PasswordStep phone={phone} code={code} onDone={() => onDone(phone)} />
      )}
    </>
  );
}

function StepError({ message }: { message?: string }) {
  if (!message) return null;
  return (
    <Alert variant="destructive" className="mb-5">
      <AlertDescription>{message}</AlertDescription>
    </Alert>
  );
}

function PhoneStep({
  initialPhone,
  onSubmit,
}: {
  initialPhone: string;
  onSubmit: (phone: string) => Promise<void>;
}) {
  const { t } = useTranslation();
  const resolver = useMemo(() => zodResolver(createResetPhoneSchema(t)), [t]);
  const form = useForm<ResetPhoneData>({ resolver, defaultValues: { phone: initialPhone } });
  const { errors, isSubmitting } = form.formState;

  const submit = async (data: ResetPhoneData) => {
    try {
      await onSubmit(data.phone);
    } catch (error) {
      form.setError('root', { message: getErrorMessage(error) ?? t('toast.error.generic') });
    }
  };

  return (
    <>
      <LoginHeading title={t('login.reset.title')} description={t('login.reset.description')} />
      <StepError message={errors.root?.message} />
      <Form {...form}>
        <form onSubmit={form.handleSubmit(submit)} noValidate className="space-y-5">
          <FormField
            control={form.control}
            name="phone"
            render={({ field }) => (
              <FormItem>
                <FormLabel className="block">{t('login.form.phoneLabel')}</FormLabel>
                <FormControl>
                  <PhoneInput
                    {...field}
                    className={LOGIN_INPUT}
                    autoComplete="username"
                    inputMode="tel"
                    placeholder={t('common.fields.phonePlaceholder')}
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          <LoginSubmit
            pending={isSubmitting}
            label={t('login.reset.submit')}
            pendingLabel={t('login.reset.sending')}
          />
        </form>
      </Form>
    </>
  );
}

function CodeStep({
  phone,
  sent,
  onResend,
  onChangePhone,
  onVerified,
}: {
  phone: string;
  sent: SentCode;
  onResend: () => Promise<void>;
  onChangePhone: () => void;
  onVerified: (code: string) => void;
}) {
  const { t } = useTranslation();
  const [code, setCode] = useState('');
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState<'verify' | 'resend' | null>(null);
  // Xatodan keyin kataklar bo'shab, kursor birinchisiga qaytadi.
  const [attempt, setAttempt] = useState(0);
  const expiresIn = useSecondsLeft(sent.expiresAt);
  const resendIn = useSecondsLeft(sent.resendAt);
  const expired = expiresIn === 0;

  const restart = (message: string) => {
    setCode('');
    setError(message);
    setAttempt((n) => n + 1);
  };

  const run = async (kind: 'verify' | 'resend', action: () => Promise<void>) => {
    setBusy(kind);
    try {
      await action();
    } catch (err) {
      restart(getErrorMessage(err) ?? t('toast.error.generic'));
    } finally {
      setBusy(null);
    }
  };

  const verify = (value: string) =>
    run('verify', async () => {
      await authApi.verifyPasswordReset({ phone, code: value });
      onVerified(value);
    });

  const resend = () => run('resend', onResend);

  return (
    <>
      <LoginHeading title={t('login.reset.codeTitle')} description={t(`login.reset.sent.${sent.channel}`)} />
      <div className="mb-5 flex items-center justify-between gap-3">
        <span className="text-sm font-medium tabular-nums">{formatPhoneDisplay(phone)}</span>
        <Button type="button" variant="link" className="px-0" onClick={onChangePhone}>
          {t('login.reset.changePhone')}
        </Button>
      </div>
      <StepError message={error} />
      <form
        className="space-y-5"
        onSubmit={(event) => {
          event.preventDefault();
          void verify(code);
        }}
      >
        <OtpInput
          key={attempt}
          length={OTP_LENGTH}
          value={code}
          onChange={(next) => {
            setCode(next);
            setError(undefined);
            if (next.length === OTP_LENGTH && next !== code) void verify(next);
          }}
          disabled={busy !== null || expired}
          autoFocus
          className="justify-start"
          aria-label={t('login.reset.codeLabel')}
        />
        <p className={cn('text-sm', expired ? 'text-destructive' : 'text-muted-foreground')}>
          {expired
            ? t('login.reset.expired')
            : t('login.reset.expiresIn', { time: clock(expiresIn) })}
        </p>
        <LoginSubmit
          pending={busy === 'verify'}
          disabled={busy !== null || expired || code.length !== OTP_LENGTH}
          label={t('login.reset.verify')}
          pendingLabel={t('login.reset.checking')}
        />
        <Button
          type="button"
          variant="ghost"
          className="w-full tabular-nums"
          disabled={resendIn > 0 || busy !== null}
          onClick={() => void resend()}
        >
          {resendIn > 0
            ? t('login.reset.resendIn', { time: clock(resendIn) })
            : t('login.reset.resend')}
        </Button>
      </form>
    </>
  );
}

function PasswordStep({
  phone,
  code,
  onDone,
}: {
  phone: string;
  code: string;
  onDone: () => void;
}) {
  const { t } = useTranslation();
  const resolver = useMemo(() => zodResolver(createNewPasswordSchema(t)), [t]);
  const form = useForm<NewPasswordData>({
    resolver,
    defaultValues: { newPassword: '', confirmPassword: '' },
  });
  const { errors, isSubmitting } = form.formState;

  const submit = async (data: NewPasswordData) => {
    try {
      await authApi.confirmPasswordReset({ phone, code, newPassword: data.newPassword });
      onDone();
    } catch (error) {
      form.setError('root', { message: getErrorMessage(error) ?? t('toast.error.generic') });
    }
  };

  return (
    <>
      <LoginHeading
        title={t('login.reset.newTitle')}
        description={t('login.reset.newDescription', { count: PASSWORD_MIN })}
      />
      <StepError message={errors.root?.message} />
      <Form {...form}>
        <form onSubmit={form.handleSubmit(submit)} noValidate className="space-y-5">
          {/* Parol saqlagich yangi parolni shu raqamga yozsin. */}
          <input type="text" name="username" autoComplete="username" value={phone} readOnly hidden />
          {(['newPassword', 'confirmPassword'] as const).map((name) => (
            <FormField
              key={name}
              control={form.control}
              name={name}
              render={({ field }) => (
                <FormItem>
                  <FormLabel className="block">{t(`login.reset.${name}`)}</FormLabel>
                  <FormControl>
                    <PasswordInput
                      {...field}
                      className={LOGIN_INPUT}
                      autoComplete="new-password"
                      showPasswordLabel={t('common.actions.showPassword')}
                      hidePasswordLabel={t('common.actions.hidePassword')}
                      autoFocus={name === 'newPassword'}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          ))}
          <LoginSubmit
            pending={isSubmitting}
            label={t('login.reset.save')}
            pendingLabel={t('login.reset.saving')}
          />
        </form>
      </Form>
    </>
  );
}
