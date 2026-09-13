import { useMutation } from '@tanstack/react-query';
import { ArrowRight } from 'lucide-react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Pressable, View } from 'react-native';
import { authApi } from '@/modules/auth/api/auth.api';
import { AuthScreen } from '~/components/app/AuthScreen';
import {
  Button,
  OtpInput,
  PasswordField,
  PhoneField,
  Text,
  appToast,
} from '~/components/ui';
import { useTranslation } from '~/i18n';
import { useThemeColors } from '~/theme/ThemeProvider';

type Step = 'phone' | 'code' | 'password';

const OTP_LENGTH = 4;
const STEPS: Step[] = ['phone', 'code', 'password'];

function formatMmSs(totalSeconds: number): string {
  const m = Math.floor(Math.max(0, totalSeconds) / 60);
  const s = Math.max(0, totalSeconds) % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

function StepIndicator({ step }: { step: Step }) {
  const index = STEPS.indexOf(step);
  const colors = useThemeColors();

  return (
    <View className="flex-row gap-1.5">
      {STEPS.map((id, i) => {
        const done = i < index;
        const active = i === index;
        return (
          <View
            key={id}
            className="h-1 rounded-full"
            style={{
              flex: 1,
              maxWidth: 40,
              backgroundColor: done || active ? colors.primary : colors.muted,
              opacity: done ? 0.4 : 1,
            }}
          />
        );
      })}
    </View>
  );
}

export default function PasswordResetScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const params = useLocalSearchParams<{ phone?: string }>();
  const autoVerifyKey = useRef<string | null>(null);

  const initialPhone =
    typeof params.phone === 'string' && params.phone.startsWith('+998')
      ? params.phone
      : '';

  const [step, setStep] = useState<Step>('phone');
  const [phone, setPhone] = useState(initialPhone);
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [channelHint, setChannelHint] = useState<string | null>(null);
  const [expiresIn, setExpiresIn] = useState(300);
  const [resendIn, setResendIn] = useState(60);
  const [expireLeft, setExpireLeft] = useState(300);
  const [resendLeft, setResendLeft] = useState(60);

  useEffect(() => {
    if (step !== 'code' || expireLeft <= 0) return;
    const id = setTimeout(() => setExpireLeft((v) => v - 1), 1000);
    return () => clearTimeout(id);
  }, [step, expireLeft]);

  useEffect(() => {
    if (step !== 'code' || resendLeft <= 0) return;
    const id = setTimeout(() => setResendLeft((v) => v - 1), 1000);
    return () => clearTimeout(id);
  }, [step, resendLeft]);

  const startTimers = (expireSec: number, resendSec: number) => {
    setExpiresIn(expireSec);
    setResendIn(resendSec);
    setExpireLeft(expireSec);
    setResendLeft(resendSec);
  };

  const request = useMutation({
    mutationFn: () => authApi.requestPasswordReset(phone),
    onSuccess: (data) => {
      setChannelHint(data.message?.trim() || null);
      startTimers(data.expiresInSeconds ?? 300, data.resendInSeconds ?? 60);
      autoVerifyKey.current = null;
      setCode('');
      setStep('code');
      appToast.success('login.form.forgotCodeSent');
    },
    onError: appToast.fromError,
  });

  const verify = useMutation({
    mutationFn: () => authApi.verifyPasswordReset({ phone, code }),
    onSuccess: (data) => {
      if (typeof data.expiresInSeconds === 'number') {
        setExpiresIn(data.expiresInSeconds);
      }
      setPassword('');
      setConfirmPassword('');
      setStep('password');
      appToast.success('login.form.forgotCodeVerified');
    },
    onError: (error) => {
      autoVerifyKey.current = `${phone}:${code}`;
      appToast.fromError(error);
    },
  });

  const confirm = useMutation({
    mutationFn: () =>
      authApi.confirmPasswordReset({ phone, code, newPassword: password }),
    onSuccess: () => {
      appToast.success('login.form.forgotResetSuccess');
      router.replace({
        pathname: '/login',
        params: phone.length === 13 ? { phone } : undefined,
      });
    },
    onError: appToast.fromError,
  });

  const expired = step === 'code' && expireLeft <= 0;
  const canResend = resendLeft <= 0 && !request.isPending && !verify.isPending;
  const passwordMismatch =
    Boolean(confirmPassword) && confirmPassword !== password;

  const title =
    step === 'phone'
      ? t('login.form.forgotTitle')
      : step === 'code'
        ? t('login.form.forgotCode')
        : t('login.form.forgotNewPassword');

  const description =
    step === 'phone'
      ? t('login.form.forgotDescription')
      : step === 'code'
        ? t('login.form.forgotConfirmDescription')
        : t('login.form.forgotPasswordDescription');

  const goBack = () => {
    if (step === 'code') {
      setStep('phone');
      setCode('');
      autoVerifyKey.current = null;
      return;
    }
    if (step === 'password') {
      setStep('code');
      setPassword('');
      setConfirmPassword('');
      startTimers(expiresIn, resendIn);
      return;
    }
    router.replace('/login');
  };

  useEffect(() => {
    if (code.length < OTP_LENGTH) {
      autoVerifyKey.current = null;
      return;
    }
    if (step !== 'code' || expired || verify.isPending) return;
    const key = `${phone}:${code}`;
    if (autoVerifyKey.current === key) return;
    autoVerifyKey.current = key;
    verify.mutate();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [code, step, expired, phone]);

  return (
    <AuthScreen
      title={title}
      description={description}
      onBack={goBack}
      showBrand={false}
      leading={<StepIndicator step={step} />}
      footer={
        <View className="flex-row flex-wrap items-center justify-center gap-x-1">
          <Text variant="body" tone="muted">
            {t('login.form.forgotOrLogin')}
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('login.form.forgotBack')}
            hitSlop={8}
            onPress={() => router.replace('/login')}
            className="py-1"
          >
            <Text variant="bodyStrong" tone="primary">
              {t('login.form.forgotBack')}
            </Text>
          </Pressable>
        </View>
      }
    >
      {step === 'phone' ? (
        <View className="gap-4">
          <PhoneField
            label={t('login.form.phoneLabel')}
            value={phone}
            onChangeValue={setPhone}
            hint={t('login.form.forgotHint')}
            autoFocus={!initialPhone}
            required
          />
          <Button
            label={t('login.form.forgotSubmit')}
            iconRight={ArrowRight}
            size="lg"
            fullWidth
            haptic="medium"
            loading={request.isPending}
            disabled={phone.length !== 13}
            onPress={() => request.mutate()}
          />
        </View>
      ) : null}

      {step === 'code' ? (
        <View className="gap-4">
          <View className="rounded-xl border border-border bg-card px-3.5 py-3">
            <View className="flex-row items-center justify-between gap-3">
              <View className="min-w-0 flex-1 gap-0.5">
                <Text variant="caption" tone="muted">
                  {t('login.form.forgotSentTo')}
                </Text>
                <Text
                  variant="bodyStrong"
                  className="tabular-nums"
                  numberOfLines={1}
                >
                  {phone}
                </Text>
              </View>
              <View
                className={
                  expired
                    ? 'shrink-0 rounded-full bg-destructive/10 px-2.5 py-1'
                    : 'shrink-0 rounded-full bg-primary/10 px-2.5 py-1'
                }
              >
                <Text
                  variant="caption"
                  className="font-semibold tabular-nums"
                  tone={expired ? 'destructive' : 'primary'}
                >
                  {expired
                    ? t('login.form.forgotExpired')
                    : formatMmSs(expireLeft)}
                </Text>
              </View>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('login.form.forgotChangePhone')}
              hitSlop={6}
              onPress={() => {
                setStep('phone');
                setCode('');
                autoVerifyKey.current = null;
              }}
              className="mt-2 self-start py-0.5"
            >
              <Text variant="caption" tone="primary" className="font-semibold">
                {t('login.form.forgotChangePhone')}
              </Text>
            </Pressable>
          </View>

          <OtpInput
            length={OTP_LENGTH}
            value={code}
            onChange={(next) => {
              if (next !== code) autoVerifyKey.current = null;
              setCode(next);
            }}
            disabled={verify.isPending || expired}
            autoFocus
            error={expired}
          />

          <View className="items-center gap-1.5">
            {canResend ? (
              <Button
                label={t('login.form.forgotResend')}
                variant="ghost"
                size="sm"
                loading={request.isPending}
                onPress={() => request.mutate()}
              />
            ) : (
              <Text variant="caption" tone="muted" className="text-center">
                {t('login.form.forgotResendIn', {
                  time: formatMmSs(resendLeft),
                })}
              </Text>
            )}
            {channelHint ? (
              <Text variant="caption" tone="muted" className="px-2 text-center">
                {channelHint}
              </Text>
            ) : null}
          </View>

          <Button
            label={t('login.form.forgotVerify')}
            iconRight={ArrowRight}
            size="lg"
            fullWidth
            haptic="medium"
            loading={verify.isPending}
            disabled={expired || code.length !== OTP_LENGTH}
            onPress={() => verify.mutate()}
          />
        </View>
      ) : null}

      {step === 'password' ? (
        <View className="gap-4">
          <PasswordField
            label={t('login.form.forgotNewPassword')}
            value={password}
            onChangeText={setPassword}
            hint={t('common.validation.passwordMinLength')}
            autoFocus
            required
          />
          <PasswordField
            label={t('login.form.forgotConfirmPassword')}
            value={confirmPassword}
            onChangeText={setConfirmPassword}
            error={
              passwordMismatch
                ? t('login.form.forgotPasswordMismatch')
                : undefined
            }
            required
          />
          <Button
            label={t('login.form.forgotConfirm')}
            size="lg"
            fullWidth
            haptic="success"
            loading={confirm.isPending}
            disabled={
              password.length < 6 ||
              password !== confirmPassword ||
              confirm.isPending
            }
            onPress={() => confirm.mutate()}
          />
        </View>
      ) : null}
    </AuthScreen>
  );
}
