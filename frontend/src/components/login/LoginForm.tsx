import { useId } from 'react';
import type { UseFormReturn } from 'react-hook-form';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form';
import { Label } from '@/components/ui/label';
import { PasswordInput } from '@/components/ui/password-input';
import { PhoneInput } from '@/components/ui/phone-input';
import { useTranslation } from '@/i18n';
import type { LoginFormData } from '@/modules/auth';
import { LOGIN_INPUT, LoginHeading, LoginSubmit } from './parts';

/** Kursor o'zi maydonda tursin — faqat kompyuterda: telefonda klaviatura ekranni yopardi. */
const canAutoFocus = () => window.matchMedia('(hover: hover) and (pointer: fine)').matches;

export function LoginForm({
  form,
  pending,
  error,
  success,
  remember,
  onRememberChange,
  onForgotPassword,
  onSubmit,
}: {
  form: UseFormReturn<LoginFormData>;
  pending: boolean;
  error?: string;
  success?: string;
  remember: boolean;
  onRememberChange: (value: boolean) => void;
  onForgotPassword: () => void;
  onSubmit: (data: LoginFormData) => void;
}) {
  const { t } = useTranslation();
  const rememberId = useId();
  const focusPassword = Boolean(form.formState.defaultValues?.phone);

  return (
    <>
      <LoginHeading title={t('login.form.title')} />

      {(error || success) && (
        <Alert variant={error ? 'destructive' : 'success'} className="mb-5">
          <AlertDescription>{error ?? success}</AlertDescription>
        </Alert>
      )}

      <Form {...form}>
        <form onSubmit={form.handleSubmit(onSubmit)} noValidate className="space-y-5">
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
                    // `tel` emas: parol saqlagich raqamni login deb tanisin.
                    autoComplete="username"
                    inputMode="tel"
                    placeholder={t('common.fields.phonePlaceholder')}
                    autoFocus={!focusPassword && canAutoFocus()}
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="password"
            render={({ field }) => (
              <FormItem className="relative">
                <FormLabel className="block">{t('login.form.passwordLabel')}</FormLabel>
                <FormControl>
                  <PasswordInput
                    {...field}
                    className={LOGIN_INPUT}
                    autoComplete="current-password"
                    showPasswordLabel={t('common.actions.showPassword')}
                    hidePasswordLabel={t('common.actions.hidePassword')}
                    autoFocus={focusPassword && canAutoFocus()}
                  />
                </FormControl>
                <FormMessage />
                {/* Ko'rinishda yorliq yonida, tartibda maydondan KEYIN: raqamdan
                    Tab bosgan odam to'g'ri parolga tushsin. */}
                <Button
                  type="button"
                  variant="link"
                  onClick={onForgotPassword}
                  className="absolute -top-2.5 right-0 mt-0! h-10 px-0"
                >
                  {t('login.form.forgotPassword')}
                </Button>
              </FormItem>
            )}
          />

          <div className="flex items-center gap-2.5">
            <Checkbox id={rememberId} checked={remember} onCheckedChange={onRememberChange} />
            <Label htmlFor={rememberId} className="cursor-pointer py-1 font-normal">
              {t('login.form.remember')}
            </Label>
          </div>

          <LoginSubmit
            pending={pending}
            label={t('login.form.submit')}
            pendingLabel={t('login.form.submitting')}
          />
        </form>
      </Form>

      <p className="mt-5 text-sm text-muted-foreground">{t('login.form.accountHint')}</p>
    </>
  );
}
