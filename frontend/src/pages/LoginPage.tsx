import { useMemo, useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { PlatformLogo } from '@/components/common/PlatformLogo';
import { FaceChallengePanel } from '@/components/face-auth/FaceChallengePanel';
import { StaffSnow } from '@/components/snow/StaffSnow';
import { LoginForm } from '@/components/login/LoginForm';
import { LoginShowcase } from '@/components/login/LoginShowcase';
import { createLoginSchema } from '@/components/login/login-schemas';
import { PasswordResetFlow } from '@/components/login/PasswordResetFlow';
import { HeaderPreferences } from '@/components/preferences';
import { useTranslation, type Locale } from '@/i18n';
import { getErrorMessage } from '@/lib/app-toast';
import { getRememberedLogin, saveRememberedLogin } from '@/lib/login-remember';
import { useLogin, type LoginFormData } from '@/modules/auth';
import { isFaceRequired, type FaceChallenge } from '@/modules/face-auth';

/** Sayt uch tilda (`website/src/lib/site.ts`); qolganlari o'zbekcha lotinga tushadi. */
const SITE_PATH: Partial<Record<Locale, string>> = { 'uz-Cyrl': '/oz', ru: '/ru' };

export function LoginPage() {
  const { t, locale } = useTranslation();
  const login = useLogin();
  const [remembered] = useState(getRememberedLogin);
  const [remember, setRemember] = useState(remembered.remember);
  const [resetting, setResetting] = useState(false);
  // Yuz majburiy korxonada parol to'g'ri bo'lsa token emas, sinov keladi.
  const [challenge, setChallenge] = useState<FaceChallenge | null>(null);
  /** Formaga qaytgandagi xabar: yuz sinovi tugadi yoki parol yangilandi. */
  const [notice, setNotice] = useState<{ error?: string; success?: string }>({});

  const resolver = useMemo(() => zodResolver(createLoginSchema(t)), [t]);
  const form = useForm<LoginFormData>({
    resolver,
    // Namuna hisob faqat lokal ishlab chiqishda to'ldiriladi: build'da
    // `import.meta.env.DEV` false bo'ladi va bu satrlar bundle'ga tushmaydi.
    defaultValues: {
      phone: remembered.phone || (import.meta.env.DEV ? '+998901234567' : ''),
      password: import.meta.env.DEV ? 'admin123' : '',
    },
  });

  const submit = (data: LoginFormData) => {
    saveRememberedLogin(remember, data.phone);
    setNotice({});
    login.mutate(data, {
      onSuccess: (res) => {
        if (isFaceRequired(res)) setChallenge(res.challenge);
      },
    });
  };

  const loginError = login.error
    ? (getErrorMessage(login.error) ?? t('toast.error.generic'))
    : notice.error;

  return (
    <div className="safe-top safe-bottom min-h-dvh bg-card text-card-foreground lg:grid lg:grid-cols-[minmax(0,0.82fr)_minmax(0,1fr)]">
      <div className="relative isolate flex min-h-dvh flex-col px-5 pt-3 pb-5 sm:px-8 lg:min-h-0 lg:px-10 lg:py-6">
        <StaffSnow place="page" />
        <header className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <PlatformLogo className="size-8" variant="bare" />
            <span className="font-brand text-[19px] font-extrabold tracking-tighter">
              {t('common.brand.name')}
            </span>
          </div>
          <HeaderPreferences className="-mr-2.5" />
        </header>

        <main className="mx-auto w-full max-w-96 flex-1 pt-11 pb-10 sm:flex sm:flex-col sm:justify-center sm:pt-10">
          {/* Sinov butun ekranni yopadi — forma ortida Tab bilan bosilib turmasin. */}
          {/* O'z foni bor: qor forma yozuvlari orqasidan emas, atrofidan yog'adi. */}
          <div className="bg-card shadow-[0_0_12px_12px_var(--color-card)]">
            {challenge ? (
              <FaceChallengePanel
                key={challenge.id}
                challenge={challenge}
                onBack={(message) => {
                  setChallenge(null);
                  setNotice({ error: message });
                  // Sinov bir martalik — parol qaytadan kiritiladi.
                  form.setValue('password', '');
                  login.reset();
                }}
              />
            ) : resetting ? (
              <PasswordResetFlow
                initialPhone={form.getValues('phone')}
                onExit={() => setResetting(false)}
                onDone={(phone) => {
                  form.reset({ phone, password: '' });
                  setNotice({ success: t('login.reset.done') });
                  setResetting(false);
                }}
              />
            ) : (
              <LoginForm
                form={form}
                pending={login.isPending}
                error={loginError}
                success={notice.success}
                remember={remember}
                onRememberChange={setRemember}
                onForgotPassword={() => {
                  login.reset();
                  setNotice({});
                  setResetting(true);
                }}
                onSubmit={submit}
              />
            )}
          </div>
        </main>

        <footer className="flex items-center justify-between gap-3 text-[13px] text-muted-foreground">
          <span>{t('common.brand.copyright')}</span>
          <a
            href={`https://cleanet.uz${SITE_PATH[locale] ?? ''}`}
            target="_blank"
            rel="noreferrer"
            className="rounded-sm py-1 underline-offset-4 hover:text-foreground hover:underline"
          >
            {t('login.about')}
          </a>
        </footer>
      </div>

      <LoginShowcase />
    </div>
  );
}
