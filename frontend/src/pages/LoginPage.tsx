import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import {
  ArrowRight,
  Building2,
  Loader2,
  Lock,
  LogIn,
  Phone,
  ShieldCheck,
  Sparkles,
  Truck,
  UserCog,
  Users,
  Wallet,
  Zap,
  type LucideIcon,
} from 'lucide-react';
import { loginSchema, useLogin, type LoginFormData } from '@/modules/auth';
import { Form } from '@/components/ui/form';
import {
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form';
import { Button } from '@/components/ui/button';
import { PasswordInput } from '@/components/ui/password-input';
import { PhoneInput } from '@/components/ui/phone-input';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { HeaderPreferences } from '@/components/preferences';
import { PlatformBrand } from '@/components/common/PlatformBrand';
import { getErrorMessage } from '@/lib/app-toast';
import { useTranslation } from '@/i18n';

const LOGIN_FIELD_CLASS =
  'h-12 rounded-xl border border-border/70 bg-background/90 pl-11 shadow-sm transition-all placeholder:text-muted-foreground/70 focus-visible:border-primary/40 focus-visible:bg-card focus-visible:ring-2 focus-visible:ring-primary/20';

const HERO_FEATURES: { icon: LucideIcon; labelKey: string }[] = [
  { icon: Truck, labelKey: 'login.features.orders' },
  { icon: Wallet, labelKey: 'login.features.finance' },
  { icon: UserCog, labelKey: 'login.features.staff' },
  { icon: Users, labelKey: 'login.features.customers' },
];

const TRUST_ITEMS: { icon: LucideIcon; labelKey: string }[] = [
  { icon: Building2, labelKey: 'login.trust.multiTenant' },
  { icon: Zap, labelKey: 'login.trust.realtime' },
  { icon: ShieldCheck, labelKey: 'login.trust.rbac' },
];

function HeroFeaturesList() {
  const { t } = useTranslation();

  return (
    <ul className="grid max-w-md gap-3 sm:grid-cols-2">
      {HERO_FEATURES.map(({ icon: Icon, labelKey }) => (
        <li
          key={labelKey}
          className="flex items-center gap-3 rounded-md border border-white/8 bg-sidebar-accent/80 px-4 py-3 backdrop-blur-sm"
        >
          <span className="flex size-9 shrink-0 items-center justify-center rounded-md bg-teal-400/15 text-sidebar-muted">
            <Icon className="size-4" />
          </span>
          <span className="text-sm font-medium text-sidebar-foreground/85">{t(labelKey)}</span>
        </li>
      ))}
    </ul>
  );
}

function HeroBackground() {
  return (
    <>
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_20%_0%,rgba(45,212,191,0.22),transparent_50%)]" />
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_80%_100%,rgba(16,185,129,0.14),transparent_45%)]" />
      <div
        className="pointer-events-none absolute inset-0 opacity-[0.35]"
        style={{
          backgroundImage:
            'radial-gradient(circle at 1px 1px, rgb(255 255 255 / 0.12) 1px, transparent 0)',
          backgroundSize: '28px 28px',
        }}
      />
      <div className="pointer-events-none absolute -right-24 top-1/3 size-72 rounded-full bg-teal-400/10 blur-3xl" />
      <div className="pointer-events-none absolute -left-16 bottom-1/4 size-56 rounded-full bg-emerald-500/10 blur-3xl" />
    </>
  );
}

export function LoginPage() {
  const { t } = useTranslation();
  const login = useLogin();
  const form = useForm<LoginFormData>({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      phone: '+998901234567',
      password: 'admin123',
    },
  });

  const onSubmit = (data: LoginFormData) => {
    login.mutate(data);
  };

  return (
    <div className="relative min-h-dvh lg:grid lg:grid-cols-2">
      {/* Hero panel — faqat desktop */}
      <div className="login-hero relative hidden overflow-hidden bg-sidebar lg:flex lg:flex-col lg:justify-between lg:p-12 xl:p-16">
        <HeroBackground />

        <div className="relative">
          <PlatformBrand large />
        </div>

        <div className="relative space-y-8">
          <div className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-sidebar-accent px-4 py-2 text-sm font-medium text-sidebar-foreground/90 backdrop-blur-sm">
            <Sparkles className="size-4 text-sidebar-muted" />
            {t('login.hero.badge')}
          </div>

          <div className="space-y-4">
            <h2 className="max-w-lg text-4xl font-bold leading-[1.12] tracking-tight text-sidebar-foreground xl:text-[2.75rem]">
              {t('login.hero.titlePart1')}{' '}
              <span className="bg-gradient-to-r from-teal-300 to-emerald-300 bg-clip-text text-transparent">
                {t('login.hero.titleHighlight')}
              </span>
            </h2>
            <p className="max-w-md text-base leading-relaxed text-sidebar-foreground/60">
              {t('login.hero.subtitle')}
            </p>
          </div>

          <HeroFeaturesList />

          <div className="flex flex-wrap gap-2 pt-1">
            {TRUST_ITEMS.map(({ icon: Icon, labelKey }) => (
              <span
                key={labelKey}
                className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-3 py-1.5 text-xs text-sidebar-foreground/70"
              >
                <Icon className="size-3.5 text-sidebar-muted" />
                {t(labelKey)}
              </span>
            ))}
          </div>
        </div>

        <p className="relative text-xs text-sidebar-foreground/30">
          {t('common.brand.copyright')}
        </p>
      </div>

      {/* Form panel */}
      <div className="relative flex min-h-dvh flex-col bg-background safe-top safe-bottom lg:justify-center">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top,rgba(20,184,166,0.08),transparent_55%)]" />
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_bottom_right,rgba(16,185,129,0.06),transparent_40%)]" />

        <div className="relative flex items-center justify-end px-4 pt-4 sm:px-6 lg:absolute lg:right-6 lg:top-6 lg:px-0 lg:pt-0">
          <div className="flex items-center gap-1 rounded-md border border-border/60 bg-card/90 p-1 shadow-sm backdrop-blur-md">
            <HeaderPreferences />
          </div>
        </div>

        <div className="relative flex flex-1 flex-col justify-center px-4 pb-6 pt-2 sm:px-6 lg:items-center lg:px-8 lg:py-10">
          <div className="mx-auto mb-6 flex w-full max-w-[400px] justify-center lg:hidden">
            <PlatformBrand
              compact
              className="text-foreground [&_p]:text-foreground [&_p:last-child]:text-muted-foreground"
            />
          </div>

          <LoginFormCard
            form={form}
            isPending={login.isPending}
            error={login.error}
            onSubmit={onSubmit}
          />

          <p className="mx-auto mt-6 text-center text-xs text-muted-foreground lg:hidden">
            {t('common.brand.copyright')}
          </p>
        </div>
      </div>
    </div>
  );
}

function LoginFormCard({
  form,
  isPending,
  error,
  onSubmit,
}: {
  form: ReturnType<typeof useForm<LoginFormData>>;
  isPending: boolean;
  error: unknown;
  onSubmit: (data: LoginFormData) => void;
}) {
  const { t } = useTranslation();
  const errorMessage = error ? getErrorMessage(error) : undefined;

  return (
    <div className="relative mx-auto w-full max-w-[400px]">
      <div className="pointer-events-none absolute -inset-3 rounded-3xl bg-primary/5 blur-2xl sm:-inset-4 sm:rounded-[2rem]" />

      <div className="relative overflow-hidden rounded-2xl border border-border/60 bg-card shadow-[var(--shadow-float)] ring-1 ring-black/5 dark:ring-white/8">
        <div className="h-1 bg-gradient-to-r from-teal-400 via-primary to-emerald-400" />

        <div className="p-6 sm:p-8 lg:p-10">
          <div className="mb-6 space-y-2 text-center lg:mb-8 lg:space-y-4 lg:text-left">
            <div className="mx-auto hidden size-14 items-center justify-center rounded-2xl bg-primary/10 text-primary ring-1 ring-primary/15 lg:mx-0 lg:flex">
              <LogIn className="size-7" />
            </div>
            <div className="space-y-1 lg:space-y-2">
              <p className="hidden text-xs font-semibold uppercase tracking-[0.2em] text-primary lg:block">
                {t('common.brand.shortName')}
              </p>
              <h1 className="text-2xl font-bold tracking-tight">{t('login.form.title')}</h1>
              <p className="text-sm leading-relaxed text-muted-foreground">
                {t('login.form.description')}
              </p>
            </div>
          </div>

          {errorMessage && (
            <Alert variant="destructive" className="mb-5">
              <AlertDescription>{errorMessage}</AlertDescription>
            </Alert>
          )}

          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4 sm:space-y-5">
              <FormField
                control={form.control}
                name="phone"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel className="text-sm font-medium">{t('login.form.phoneLabel')}</FormLabel>
                    <div className="relative">
                      <Phone className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                      <FormControl>
                        <PhoneInput
                          className={LOGIN_FIELD_CLASS}
                          autoComplete="tel"
                          inputMode="tel"
                          placeholder={t('common.fields.phonePlaceholder')}
                          value={field.value ?? ''}
                          onChange={field.onChange}
                          onBlur={field.onBlur}
                          name={field.name}
                          ref={field.ref}
                        />
                      </FormControl>
                    </div>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="password"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel className="text-sm font-medium">
                      {t('login.form.passwordLabel')}
                    </FormLabel>
                    <div className="relative">
                      <Lock className="pointer-events-none absolute left-3.5 top-1/2 z-10 size-4 -translate-y-1/2 text-muted-foreground" />
                      <FormControl>
                        <PasswordInput
                          className={LOGIN_FIELD_CLASS}
                          autoComplete="current-password"
                          showPasswordLabel={t('common.actions.showPassword')}
                          hidePasswordLabel={t('common.actions.hidePassword')}
                          {...field}
                          value={field.value ?? ''}
                        />
                      </FormControl>
                    </div>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <div className="pt-1">
                <Button
                  type="submit"
                  className="h-12 w-full rounded-xl text-base font-semibold shadow-md shadow-primary/20"
                  size="lg"
                  disabled={isPending}
                >
                  {isPending ? (
                    <>
                      <Loader2 className="size-4 animate-spin" />
                      {t('login.form.submitting')}
                    </>
                  ) : (
                    <>
                      {t('login.form.submit')}
                      <ArrowRight className="size-4" />
                    </>
                  )}
                </Button>
              </div>
            </form>
          </Form>
        </div>
      </div>
    </div>
  );
}
