import { useEffect, useRef, useState, type FormEvent } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import {
  ArrowRight,
  Building2,
  Calculator,
  Clock3,
  Loader2,
  Lock,
  Phone,
  Truck,
  UserCog,
  Users,
  Wallet,
  Zap,
  type LucideIcon,
} from "lucide-react";
import { useOnValueChange } from "@/hooks/useOnValueChange";
import {
  loginSchema,
  useLogin,
  type LoginFormData,
  authApi,
} from "@/modules/auth";
import { Form } from "@/components/ui/form";
import {
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { PasswordInput } from "@/components/ui/password-input";
import { PhoneInput } from "@/components/ui/phone-input";
import { OtpInput } from "@/components/ui/otp-input";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { HeaderPreferences } from "@/components/preferences";
import { PlatformLogo } from "@/components/common/PlatformLogo";
import { appToast, getErrorMessage } from "@/lib/app-toast";
import { normalizePhone } from "@/lib/phone";
import { getRememberedLogin, saveRememberedLogin } from "@/lib/login-remember";
import { useTranslation } from "@/i18n";
import { cn } from "@/lib/utils";
import { FaceChallengePanel } from "@/components/face-auth/FaceChallengePanel";
import { isFaceRequired, type FaceChallenge } from "@/modules/face-auth";

/** Asosiy Input uslubiga mos — tizim radius/tokenlari */
const FIELD =
  "h-11 rounded-md border-0 bg-muted/80 pl-11 text-card-foreground shadow-none placeholder:text-muted-foreground focus-visible:bg-background focus-visible:ring-2 focus-visible:ring-ring/40 dark:bg-muted dark:focus-visible:bg-card";

const OTP_LENGTH = 4;

const FEATURES: { icon: LucideIcon; labelKey: string }[] = [
  { icon: Truck, labelKey: "login.features.orders" },
  { icon: Wallet, labelKey: "login.features.finance" },
  { icon: UserCog, labelKey: "login.features.staff" },
  { icon: Users, labelKey: "login.features.customers" },
];

const TRUST: { icon: LucideIcon; labelKey: string }[] = [
  { icon: Building2, labelKey: "login.trust.multiTenant" },
  { icon: Zap, labelKey: "login.trust.realtime" },
  { icon: Calculator, labelKey: "login.trust.rbac" },
];

type PanelMode = "login" | "forgot-request" | "forgot-otp" | "forgot-password";

function formatMmSs(totalSeconds: number): string {
  const s = Math.max(0, totalSeconds);
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${r.toString().padStart(2, "0")}`;
}

function forgotStepIndex(mode: PanelMode): number {
  if (mode === "forgot-request") return 0;
  if (mode === "forgot-otp") return 1;
  if (mode === "forgot-password") return 2;
  return -1;
}

export function LoginPage() {
  const { t } = useTranslation();
  const login = useLogin();
  const remembered = getRememberedLogin();
  const [remember, setRemember] = useState(remembered.remember);
  const [mode, setMode] = useState<PanelMode>("login");
  // Yuz majburiy korxonada parol to'g'ri bo'lsa token emas, sinov keladi.
  const [challenge, setChallenge] = useState<FaceChallenge | null>(null);
  const [faceNotice, setFaceNotice] = useState<string | null>(null);

  const form = useForm<LoginFormData>({
    resolver: zodResolver(loginSchema),
    // Namuna hisob faqat lokal ishlab chiqishda to'ldiriladi: build'da
    // `import.meta.env.DEV` false bo'ladi va bu satrlar bundle'ga tushmaydi.
    defaultValues: {
      phone: remembered.phone || (import.meta.env.DEV ? "+998901234567" : ""),
      password: import.meta.env.DEV ? "admin123" : "",
    },
  });

  useEffect(() => {
    if (remembered.phone) {
      form.setValue("phone", remembered.phone);
    }
  }, [remembered.phone, form]);

  const onSubmit = (data: LoginFormData) => {
    saveRememberedLogin(remember, data.phone);
    setFaceNotice(null);
    login.mutate(data, {
      onSuccess: (res) => {
        if (isFaceRequired(res)) setChallenge(res.challenge);
      },
    });
  };

  const title =
    mode === "login"
      ? t("login.form.title")
      : mode === "forgot-otp"
        ? t("login.form.forgotCode")
        : mode === "forgot-password"
          ? t("login.form.forgotNewPassword")
          : t("login.form.forgotTitle");
  const description =
    mode === "login"
      ? t("login.form.description")
      : mode === "forgot-request"
        ? t("login.form.forgotDescription")
        : mode === "forgot-otp"
          ? t("login.form.forgotConfirmDescription")
          : t("login.form.forgotPasswordDescription");
  const forgotStep = forgotStepIndex(mode);

  return (
    <div className="login-stage relative flex min-h-dvh flex-col overflow-x-hidden safe-top safe-bottom">
      <div
        className="pointer-events-none absolute inset-0 overflow-hidden"
        aria-hidden
      >
        <div className="absolute inset-0 login-stage-glow" />
        <div className="login-stage-wave absolute inset-x-0 bottom-0 h-[36%]" />
        <div className="absolute -left-4 top-[16%] select-none font-bold leading-[0.85] tracking-tighter text-white/4 sm:left-6 lg:left-10 xl:left-16">
          <span className="block text-[clamp(3.5rem,11vw,9rem)]">Cleanet</span>
        </div>
      </div>

      <header className="relative z-20 flex shrink-0 flex-col gap-7 px-5 pt-4 sm:px-8 lg:flex-row lg:items-center lg:justify-between lg:gap-4 lg:px-12 lg:pt-5">
        <div className="login-prefs order-1 self-end rounded-md border border-white/15 bg-white/10 p-1 backdrop-blur-md lg:order-2 lg:self-auto">
          <HeaderPreferences className="[&_button]:text-white/80 [&_button:hover]:bg-white/10 [&_button:hover]:text-white" />
        </div>
        <div className="order-2 flex flex-col items-center gap-2 text-center lg:order-1 lg:flex-row lg:gap-3 lg:text-left">
          <PlatformLogo
            className="size-11 lg:size-10"
            iconClassName="text-white"
            variant="bare"
          />
          <div className="min-w-0">
            <p className="text-lg font-brand font-extrabold tracking-tighter text-white lg:truncate lg:text-base">
              {t("common.brand.name")}
            </p>
            <p className="text-xs text-white/50 lg:truncate">
              {t("common.brand.tagline")}
            </p>
          </div>
        </div>
      </header>

      <main className="relative z-10 mx-auto flex w-full max-w-6xl flex-1 flex-col justify-start gap-5 px-5 pb-6 pt-3 sm:justify-center sm:gap-8 sm:px-8 sm:py-10 lg:grid lg:grid-cols-[1.15fr_0.85fr] lg:items-center lg:gap-12 lg:px-12 lg:py-8">
        <section className="login-rise hidden max-w-xl lg:block">
          <div className="mb-6 flex items-center gap-3">
            <span className="h-px w-8 bg-primary" />
            <p className="text-[11px] font-medium uppercase tracking-[0.2em] text-primary/90">
              {t("login.hero.badge")}
            </p>
          </div>
          <h1 className="text-4xl font-semibold leading-[1.12] tracking-tight text-white xl:text-5xl">
            {t("login.hero.titlePart1")}{" "}
            <span className="text-[var(--color-primary)]">
              {t("login.hero.titleHighlight")}
            </span>
          </h1>
          <p className="mt-5 max-w-md text-base leading-relaxed text-white/60">
            {t("login.hero.subtitle")}
          </p>

          <ul className="mt-10 grid max-w-lg gap-x-8 gap-y-5 sm:grid-cols-2">
            {FEATURES.map(({ icon: Icon, labelKey }) => (
              <li key={labelKey} className="flex items-start gap-3">
                <span className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-md bg-primary text-primary-foreground">
                  <Icon className="size-4" strokeWidth={2} />
                </span>
                <span className="text-sm font-medium leading-snug text-white/90">
                  {t(labelKey)}
                </span>
              </li>
            ))}
          </ul>

          <div className="mt-8 flex flex-wrap gap-x-5 gap-y-2 border-t border-white/15 pt-6">
            {TRUST.map(({ icon: Icon, labelKey }) => (
              <span
                key={labelKey}
                className="inline-flex items-center gap-1.5 text-xs text-white/55"
              >
                <Icon className="size-3.5 text-[var(--color-primary)]" strokeWidth={1.75} />
                {t(labelKey)}
              </span>
            ))}
          </div>

          <p className="mt-10 text-xs text-white/35">
            {t("common.brand.copyright")}
          </p>
        </section>

        <section className="login-rise login-rise-delay-1 mx-auto w-full max-w-md lg:mx-0 lg:justify-self-end">
          <div className="login-dock rounded-xl border border-white/15 bg-card p-6 shadow-[var(--shadow-float)] sm:p-8 dark:border-white/10">
            <div className="mb-6 sm:mb-7">
              {forgotStep >= 0 && (
                <div className="mb-4 flex items-center gap-1.5">
                  {[0, 1, 2].map((step) => (
                    <span
                      key={step}
                      className={cn(
                        "h-1 w-8 rounded-full transition-colors",
                        step < forgotStep
                          ? "bg-primary/35"
                          : step === forgotStep
                            ? "bg-primary"
                            : "bg-muted",
                      )}
                    />
                  ))}
                </div>
              )}
              <h2 className="text-2xl font-semibold tracking-tight text-card-foreground">
                {title}
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                {description}
              </p>
            </div>

            {challenge && (
              <FaceChallengePanel
                key={challenge.id}
                challenge={challenge}
                onBack={(message) => {
                  setChallenge(null);
                  setFaceNotice(message ?? null);
                  // Sinov bir martalik — parol qaytadan kiritiladi.
                  form.setValue("password", "");
                  login.reset();
                }}
              />
            )}
            {mode === "login" ? (
              <LoginFields
                form={form}
                isPending={login.isPending}
                error={login.error}
                notice={faceNotice}
                remember={remember}
                onRememberChange={setRemember}
                onForgotPassword={() => setMode("forgot-request")}
                onSubmit={onSubmit}
              />
            ) : (
              <ForgotPasswordPanel
                mode={mode}
                initialPhone={form.getValues("phone")}
                onModeChange={setMode}
                onBackToLogin={() => setMode("login")}
                onSuccess={(phone) => {
                  form.setValue("phone", phone);
                  form.setValue("password", "");
                  setMode("login");
                }}
              />
            )}
          </div>

          <p className="mt-5 pb-2 text-center text-xs text-white/45 sm:mt-6 lg:hidden">
            {t("common.brand.copyright")}
          </p>
        </section>
      </main>
    </div>
  );
}

function LoginFields({
  form,
  isPending,
  error,
  notice,
  remember,
  onRememberChange,
  onForgotPassword,
  onSubmit,
}: {
  form: ReturnType<typeof useForm<LoginFormData>>;
  isPending: boolean;
  error: unknown;
  /** Yuz sinovidan qaytgandagi sabab (muddat yoki urinishlar tugadi). */
  notice?: string | null;
  remember: boolean;
  onRememberChange: (value: boolean) => void;
  onForgotPassword: () => void;
  onSubmit: (data: LoginFormData) => void;
}) {
  const { t } = useTranslation();
  const errorMessage = error ? getErrorMessage(error) : (notice ?? undefined);

  return (
    <>
      {errorMessage && (
        <Alert variant="destructive" className="mb-5">
          <AlertDescription>{errorMessage}</AlertDescription>
        </Alert>
      )}

      <Form {...form}>
        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-5">
          <FormField
            control={form.control}
            name="phone"
            render={({ field }) => (
              <FormItem>
                <FormLabel className="text-sm font-medium">
                  {t("login.form.phoneLabel")}
                </FormLabel>
                <div className="relative">
                  <Phone className="pointer-events-none absolute left-3.5 top-1/2 z-10 size-4 -translate-y-1/2 text-muted-foreground" />
                  <FormControl>
                    <PhoneInput
                      className={FIELD}
                      autoComplete="tel"
                      inputMode="tel"
                      placeholder={t("common.fields.phonePlaceholder")}
                      value={field.value ?? ""}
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
                  {t("login.form.passwordLabel")}
                </FormLabel>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3.5 top-1/2 z-10 size-4 -translate-y-1/2 text-muted-foreground" />
                  <FormControl>
                    <PasswordInput
                      className={FIELD}
                      autoComplete="current-password"
                      showPasswordLabel={t("common.actions.showPassword")}
                      hidePasswordLabel={t("common.actions.hidePassword")}
                      {...field}
                      value={field.value ?? ""}
                    />
                  </FormControl>
                </div>
                <FormMessage />
              </FormItem>
            )}
          />

          <div className="flex items-center justify-between gap-3">
            <label className="flex cursor-pointer items-center gap-2.5 text-sm text-muted-foreground select-none">
              <Checkbox
                checked={remember}
                onChange={(e) => onRememberChange(e.target.checked)}
              />
              {t("login.form.remember")}
            </label>
            <button
              type="button"
              onClick={onForgotPassword}
              className="text-sm font-medium text-primary transition-colors hover:text-primary/80"
            >
              {t("login.form.forgotPassword")}
            </button>
          </div>

          <div className="login-rise login-rise-delay-2 pt-1">
            <Button
              type="submit"
              className="h-11 w-full text-[15px] font-semibold"
              size="lg"
              disabled={isPending}
            >
              {isPending ? (
                <>
                  <Loader2 className="size-4 animate-spin" />
                  {t("login.form.submitting")}
                </>
              ) : (
                <>
                  {t("login.form.submit")}
                  <ArrowRight className="size-4" />
                </>
              )}
            </Button>
          </div>
        </form>
      </Form>
    </>
  );
}

function ForgotPasswordPanel({
  mode,
  initialPhone,
  onModeChange,
  onBackToLogin,
  onSuccess,
}: {
  mode: Exclude<PanelMode, "login">;
  initialPhone: string;
  onModeChange: (mode: PanelMode) => void;
  onBackToLogin: () => void;
  onSuccess: (phone: string) => void;
}) {
  const { t } = useTranslation();
  const [phone, setPhone] = useState(initialPhone);
  const [code, setCode] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [channelHint, setChannelHint] = useState<string | null>(null);
  const [expiresIn, setExpiresIn] = useState(300);
  const [resendIn, setResendIn] = useState(60);
  const [timerKey, setTimerKey] = useState(0);

  // Kirish shaklida kiritilgan raqam bu yerga ko'chadi.
  useOnValueChange(initialPhone, setPhone);

  const requestCode = async () => {
    setSubmitting(true);
    try {
      const normalized = normalizePhone(phone);
      const res = await authApi.requestPasswordReset(normalized || phone);
      setChannelHint(res.message);
      setExpiresIn(res.expiresInSeconds ?? 300);
      setResendIn(res.resendInSeconds ?? 60);
      setTimerKey((k) => k + 1);
      onModeChange("forgot-otp");
      setCode("");
      appToast.success("login.form.forgotCodeSent");
    } catch (err) {
      appToast.error(getErrorMessage(err) ?? t("toast.error.generic"));
    } finally {
      setSubmitting(false);
    }
  };

  const handleRequest = async (e: FormEvent) => {
    e.preventDefault();
    await requestCode();
  };

  const handleVerify = async (e: FormEvent) => {
    e.preventDefault();
    if (code.length !== OTP_LENGTH) return;
    setSubmitting(true);
    try {
      const normalized = normalizePhone(phone);
      const res = await authApi.verifyPasswordReset({
        phone: normalized || phone,
        code: code.trim(),
      });
      if (typeof res.expiresInSeconds === "number") {
        setExpiresIn(res.expiresInSeconds);
        setTimerKey((k) => k + 1);
      }
      setNewPassword("");
      setConfirmPassword("");
      onModeChange("forgot-password");
      appToast.success("login.form.forgotCodeVerified");
    } catch (err) {
      appToast.error(getErrorMessage(err) ?? t("toast.error.generic"));
    } finally {
      setSubmitting(false);
    }
  };

  const handleResetPassword = async (e: FormEvent) => {
    e.preventDefault();
    if (newPassword !== confirmPassword) {
      appToast.error(t("login.form.forgotPasswordMismatch"));
      return;
    }
    setSubmitting(true);
    try {
      const normalized = normalizePhone(phone);
      await authApi.confirmPasswordReset({
        phone: normalized || phone,
        code: code.trim(),
        newPassword,
      });
      appToast.success("login.form.forgotResetSuccess");
      onSuccess(normalized || phone);
    } catch (err) {
      appToast.error(getErrorMessage(err) ?? t("toast.error.generic"));
    } finally {
      setSubmitting(false);
    }
  };

  if (mode === "forgot-request") {
    return (
      <form onSubmit={handleRequest} className="space-y-6">
        <div className="space-y-2">
          <label className="text-sm font-medium" htmlFor="forgot-phone">
            {t("login.form.phoneLabel")}
          </label>
          <div className="relative">
            <Phone className="pointer-events-none absolute left-3.5 top-1/2 z-10 size-4 -translate-y-1/2 text-muted-foreground" />
            <PhoneInput
              id="forgot-phone"
              className={FIELD}
              autoComplete="tel"
              inputMode="tel"
              placeholder={t("common.fields.phonePlaceholder")}
              value={phone}
              onChange={setPhone}
              required
            />
          </div>
          <p className="text-xs leading-relaxed text-muted-foreground">
            {t("login.form.forgotHint")}
          </p>
        </div>

        <div className="space-y-4">
          <Button
            type="submit"
            className="h-11 w-full text-[15px] font-semibold"
            size="lg"
            disabled={submitting || !phone.trim()}
          >
            {submitting ? (
              <>
                <Loader2 className="size-4 animate-spin" />
                {t("login.form.forgotSubmitting")}
              </>
            ) : (
              <>
                {t("login.form.forgotSubmit")}
                <ArrowRight className="size-4" />
              </>
            )}
          </Button>
          <ForgotFooter onBack={onBackToLogin} />
        </div>
      </form>
    );
  }

  if (mode === "forgot-otp") {
    return (
      <ForgotOtpForm
        phone={phone}
        code={code}
        onCodeChange={setCode}
        channelHint={channelHint}
        submitting={submitting}
        expiresInSeconds={expiresIn}
        resendInSeconds={resendIn}
        timerKey={timerKey}
        onResend={requestCode}
        onSubmit={handleVerify}
        onChangePhone={() => onModeChange("forgot-request")}
        onBack={onBackToLogin}
      />
    );
  }

  return (
    <ForgotNewPasswordForm
      newPassword={newPassword}
      confirmPassword={confirmPassword}
      onNewPasswordChange={setNewPassword}
      onConfirmPasswordChange={setConfirmPassword}
      submitting={submitting}
      onSubmit={handleResetPassword}
      onBackToCode={() => onModeChange("forgot-otp")}
      onBack={onBackToLogin}
    />
  );
}

function ForgotFooter({ onBack }: { onBack: () => void }) {
  const { t } = useTranslation();
  return (
    <p className="text-center text-sm text-muted-foreground">
      {t("login.form.forgotOrLogin")}{" "}
      <button
        type="button"
        onClick={onBack}
        className="font-medium text-primary transition-colors hover:text-primary/80"
      >
        {t("login.form.forgotBack")}
      </button>
    </p>
  );
}

function ForgotOtpForm({
  phone,
  code,
  onCodeChange,
  channelHint,
  submitting,
  expiresInSeconds,
  resendInSeconds,
  timerKey,
  onResend,
  onSubmit,
  onChangePhone,
  onBack,
}: {
  phone: string;
  code: string;
  onCodeChange: (v: string) => void;
  channelHint: string | null;
  submitting: boolean;
  expiresInSeconds: number;
  resendInSeconds: number;
  timerKey: number;
  onResend: () => Promise<void>;
  onSubmit: (e: FormEvent) => void;
  onChangePhone: () => void;
  onBack: () => void;
}) {
  const { t } = useTranslation();
  const [expireLeft, setExpireLeft] = useState(expiresInSeconds);
  const [resendLeft, setResendLeft] = useState(resendInSeconds);
  const [resending, setResending] = useState(false);
  const autoVerifyKey = useRef<string | null>(null);

  // Yangi kod so'ralganda taymerlar qaytadan boshlanadi.
  useOnValueChange(
    [timerKey, expiresInSeconds, resendInSeconds].join("|"),
    () => {
      setExpireLeft(expiresInSeconds);
      setResendLeft(resendInSeconds);
      autoVerifyKey.current = null;
    },
  );

  useEffect(() => {
    if (expireLeft <= 0) return;
    const id = window.setTimeout(() => setExpireLeft((v) => v - 1), 1000);
    return () => window.clearTimeout(id);
  }, [expireLeft]);

  useEffect(() => {
    if (resendLeft <= 0) return;
    const id = window.setTimeout(() => setResendLeft((v) => v - 1), 1000);
    return () => window.clearTimeout(id);
  }, [resendLeft]);

  const expired = expireLeft <= 0;
  const canResend = resendLeft <= 0 && !submitting && !resending;

  useEffect(() => {
    if (code.length < OTP_LENGTH) {
      autoVerifyKey.current = null;
      return;
    }
    if (expired || submitting) return;
    const key = `${phone}:${code}`;
    if (autoVerifyKey.current === key) return;
    autoVerifyKey.current = key;
    const form = document.getElementById(
      "forgot-otp-form",
    ) as HTMLFormElement | null;
    form?.requestSubmit();
  }, [code, expired, submitting, phone]);

  const handleResend = async () => {
    if (!canResend) return;
    setResending(true);
    try {
      await onResend();
    } finally {
      setResending(false);
    }
  };

  return (
    <form id="forgot-otp-form" onSubmit={onSubmit} className="space-y-6">
      <div className="flex items-center justify-between gap-3 rounded-lg bg-muted/50 px-3.5 py-3">
        <div className="min-w-0">
          <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
            {t("login.form.forgotSentTo")}
          </p>
          <p className="mt-0.5 truncate text-sm font-semibold tabular-nums text-card-foreground">
            {phone}
          </p>
          <button
            type="button"
            onClick={onChangePhone}
            className="mt-1 text-xs font-medium text-primary transition-colors hover:text-primary/80"
          >
            {t("login.form.forgotChangePhone")}
          </button>
        </div>
        <span
          className={cn(
            "inline-flex shrink-0 items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-semibold tabular-nums",
            expired
              ? "bg-destructive/10 text-destructive"
              : "bg-primary/10 text-primary",
          )}
          title={t("login.form.forgotExpiresHint")}
        >
          <Clock3 className="size-3.5 opacity-80" aria-hidden />
          {expired
            ? t("login.form.forgotExpired")
            : t("login.form.forgotExpiresIn", {
                time: formatMmSs(expireLeft),
              })}
        </span>
      </div>

      <div className="space-y-3">
        <label className="block text-center text-sm font-medium">
          {t("login.form.forgotCode")}
        </label>
        <OtpInput
          length={OTP_LENGTH}
          value={code}
          onChange={(next) => {
            if (next !== code) autoVerifyKey.current = null;
            onCodeChange(next);
          }}
          disabled={submitting || expired}
          autoFocus
          aria-label={t("login.form.forgotCode")}
        />
        <div className="space-y-1 text-center">
          {canResend ? (
            <button
              type="button"
              onClick={handleResend}
              disabled={resending}
              className="text-sm font-medium text-primary transition-colors hover:text-primary/80 disabled:opacity-50"
            >
              {resending ? (
                <span className="inline-flex items-center gap-1.5">
                  <Loader2 className="size-3.5 animate-spin" />
                  {t("login.form.forgotSubmitting")}
                </span>
              ) : (
                t("login.form.forgotResend")
              )}
            </button>
          ) : (
            <p className="text-xs text-muted-foreground">
              {t("login.form.forgotResendIn", {
                time: formatMmSs(resendLeft),
              })}
            </p>
          )}
          {channelHint && (
            <p className="text-xs leading-relaxed text-muted-foreground">
              {channelHint}
            </p>
          )}
        </div>
      </div>

      <div className="space-y-4">
        <Button
          type="submit"
          className="h-11 w-full text-[15px] font-semibold"
          size="lg"
          disabled={submitting || expired || code.length !== OTP_LENGTH}
        >
          {submitting ? (
            <>
              <Loader2 className="size-4 animate-spin" />
              {t("login.form.forgotSubmitting")}
            </>
          ) : (
            <>
              {t("login.form.forgotVerify")}
              <ArrowRight className="size-4" />
            </>
          )}
        </Button>
        <ForgotFooter onBack={onBack} />
      </div>
    </form>
  );
}

function ForgotNewPasswordForm({
  newPassword,
  confirmPassword,
  onNewPasswordChange,
  onConfirmPasswordChange,
  submitting,
  onSubmit,
  onBackToCode,
  onBack,
}: {
  newPassword: string;
  confirmPassword: string;
  onNewPasswordChange: (v: string) => void;
  onConfirmPasswordChange: (v: string) => void;
  submitting: boolean;
  onSubmit: (e: FormEvent) => void;
  onBackToCode: () => void;
  onBack: () => void;
}) {
  const { t } = useTranslation();
  const mismatch =
    confirmPassword.length > 0 && newPassword !== confirmPassword;

  return (
    <form onSubmit={onSubmit} className="space-y-6">
      <div className="space-y-4">
        <div className="space-y-2">
          <label className="text-sm font-medium" htmlFor="forgot-new-password">
            {t("login.form.forgotNewPassword")}
          </label>
          <div className="relative">
            <Lock className="pointer-events-none absolute left-3.5 top-1/2 z-10 size-4 -translate-y-1/2 text-muted-foreground" />
            <PasswordInput
              id="forgot-new-password"
              className={FIELD}
              autoComplete="new-password"
              value={newPassword}
              onChange={(e) => onNewPasswordChange(e.target.value)}
              required
              minLength={6}
              disabled={submitting}
              autoFocus
            />
          </div>
        </div>

        <div className="space-y-2">
          <label
            className="text-sm font-medium"
            htmlFor="forgot-confirm-password"
          >
            {t("login.form.forgotConfirmPassword")}
          </label>
          <div className="relative">
            <Lock className="pointer-events-none absolute left-3.5 top-1/2 z-10 size-4 -translate-y-1/2 text-muted-foreground" />
            <PasswordInput
              id="forgot-confirm-password"
              className={FIELD}
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(e) => onConfirmPasswordChange(e.target.value)}
              required
              minLength={6}
              disabled={submitting}
            />
          </div>
          {mismatch && (
            <p className="text-xs text-destructive">
              {t("login.form.forgotPasswordMismatch")}
            </p>
          )}
        </div>
      </div>

      <div className="space-y-4">
        <Button
          type="submit"
          className="h-11 w-full text-[15px] font-semibold"
          size="lg"
          disabled={
            submitting ||
            newPassword.length < 6 ||
            confirmPassword.length < 6 ||
            mismatch
          }
        >
          {submitting ? (
            <>
              <Loader2 className="size-4 animate-spin" />
              {t("login.form.forgotSubmitting")}
            </>
          ) : (
            t("login.form.forgotConfirm")
          )}
        </Button>
        <div className="space-y-2">
          <p className="text-center text-sm text-muted-foreground">
            <button
              type="button"
              onClick={onBackToCode}
              className="font-medium text-primary transition-colors hover:text-primary/80"
            >
              {t("common.actions.back")}
            </button>
          </p>
          <ForgotFooter onBack={onBack} />
        </div>
      </div>
    </form>
  );
}
