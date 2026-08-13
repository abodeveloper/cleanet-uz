import { useEffect, useRef, useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { Controller, useForm } from 'react-hook-form';
import {
  Bell,
  Building2,
  CalendarDays,
  Check,
  Coins,
  CreditCard,
  ImagePlus,
  KeyRound,
  Link2,
  Palette,
  Settings,
  ShieldCheck,
  Trash2,
  Unlink,
  User,
  Bot,
  Loader2,
  Sparkles,
  type LucideIcon,
} from 'lucide-react';
import { useAuthStore } from '@/stores/auth-store';
import {
  profileSchema,
  passwordChangeSchema,
  companySettingsSchema,
  useUpdateProfile,
  useChangePassword,
  useMyCompany,
  useUpdateMyCompany,
  useUploadUserAvatar,
  useRemoveUserAvatar,
  useTelegramLinkStatus,
  useCreateTelegramLink,
  useUnlinkTelegram,
  type ProfileFormData,
  type PasswordChangeFormData,
  type CompanySettingsFormData,
} from '@/modules/auth';
import {
  usePlatformSettings,
  usePlatformTelegramStatus,
  useUpdatePlatformSettings,
  useSyncTelegramCommands,
  useSendTelegramTest,
} from '@/modules/platform-settings';
import { useTestAssistant, useAiAssistantLogs, useAiAssistantLogStats } from '@/modules/ai-assistant';
import { useUploadCompanyLogo, useRemoveCompanyLogo } from '@/modules/companies';
import { FormInput, FormTextarea } from '@/components/forms';
import { PageHeader, CompanyLogo, UserAvatar } from '@/components/common';
import { Form } from '@/components/ui/form';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { StatusBadge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { PasswordInput } from '@/components/ui/password-input';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { NotificationSettingsTab } from '@/components/notifications/NotificationSettingsTab';
import { PayrollRatesTab } from '@/components/payroll/PayrollRatesTab';
import { Separator } from '@/components/ui/separator';
import { Switch } from '@/components/ui/switch';
import { PreferencesPanel } from '@/components/preferences';
import { useTranslation, useFormatDate } from '@/i18n';
import { useLabels } from '@/i18n/useLabels';
import { useUrlTabs } from '@/hooks/useUrlTabs';
import { telegramBenefitKeys } from '@/lib/telegram-bot-caps';

// Chap tomonda vertikal navigatsiya (desktop), mobil'da tepada gorizontal scroll.
const settingsNavList =
  'flex w-full gap-1 overflow-x-auto rounded-xl bg-card p-1.5 shadow-[var(--shadow-card)] lg:w-52 lg:shrink-0 lg:flex-col lg:overflow-visible lg:p-2';

const settingsNavItem =
  'group flex min-h-9 shrink-0 items-center gap-2.5 whitespace-nowrap rounded-lg px-3 py-2 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted/60 hover:text-foreground dark:text-foreground/60 dark:hover:bg-white/5 dark:hover:text-foreground data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-sm lg:w-full lg:justify-start';

// Ikonka chipli bo'lim sarlavhasi (barcha tablar bir xil ko'rinishda).
function SectionHeader({
  icon: Icon,
  title,
  description,
}: {
  icon: LucideIcon;
  title: string;
  description?: string;
}) {
  return (
    <CardHeader>
      <div className="flex items-start gap-3">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
          <Icon className="size-[18px]" />
        </span>
        <div className="min-w-0">
          <CardTitle>{title}</CardTitle>
          {description && <CardDescription className="mt-1">{description}</CardDescription>}
        </div>
      </div>
    </CardHeader>
  );
}

// Label/qiymat qatori (rol, korxona, obuna va h.k.).
function InfoLine({
  icon: Icon,
  label,
  value,
}: {
  icon: LucideIcon;
  label: string;
  value: React.ReactNode;
}) {
  return (
    <div className="flex items-center justify-between gap-4 px-4 py-3">
      <span className="flex items-center gap-2.5 text-sm text-muted-foreground">
        <Icon className="size-4 shrink-0" />
        {label}
      </span>
      <span className="text-right text-sm font-medium">{value}</span>
    </div>
  );
}

// Avatar/logo yuklash maydoni — bir xil chiroyli ko'rinish.
function UploadField({
  preview,
  title,
  hint,
  children,
}: {
  preview: React.ReactNode;
  title: string;
  hint: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-4 rounded-xl bg-muted/40 p-4 sm:flex-row sm:items-center">
      <div className="shrink-0">{preview}</div>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold">{title}</p>
        <p className="mt-0.5 text-xs text-muted-foreground">{hint}</p>
        <div className="mt-3 flex flex-wrap gap-2">{children}</div>
      </div>
    </div>
  );
}

export function SettingsPage() {
  const { t } = useTranslation();
  const { formatDate } = useFormatDate();
  const { roles, subscriptionStatus } = useLabels();
  const user = useAuthStore((s) => s.user);
  const isCompanyAdmin = user?.role === 'company_admin';
  const isSuperAdmin = user?.role === 'super_admin';
  const settingsTabs = isCompanyAdmin
    ? ([
        'profile',
        'password',
        'telegram',
        'appearance',
        'company',
        'payroll',
        'notifications',
      ] as const)
    : isSuperAdmin
      ? (['profile', 'password', 'telegram', 'appearance', 'platform'] as const)
      : (['profile', 'password', 'telegram', 'appearance'] as const);
  const [tab, setTab] = useUrlTabs('tab', settingsTabs, 'profile');

  const updateProfile = useUpdateProfile();
  const changePassword = useChangePassword();
  const { data: companyInfo } = useMyCompany(isCompanyAdmin);
  const updateCompany = useUpdateMyCompany();
  const uploadLogo = useUploadCompanyLogo();
  const removeLogo = useRemoveCompanyLogo();
  const uploadAvatar = useUploadUserAvatar();
  const removeAvatar = useRemoveUserAvatar();
  const { data: telegramStatus, isLoading: telegramLoading } =
    useTelegramLinkStatus();
  const createTelegramLink = useCreateTelegramLink();
  const unlinkTelegram = useUnlinkTelegram();
  const isTelegramLinked = Boolean(
    telegramStatus?.telegramLinked || user?.telegramLinked,
  );
  const linkedTelegramHandle = (
    telegramStatus?.telegramUsername ||
    user?.telegramUsername ||
    ''
  )
    .replace(/^@/, '')
    .trim();
  const { data: platformSettings } = usePlatformSettings(isSuperAdmin);
  const { data: telegramHealth } = usePlatformTelegramStatus(
    isSuperAdmin && tab === 'platform',
  );
  const updatePlatform = useUpdatePlatformSettings();
  const syncCommands = useSyncTelegramCommands();
  const sendTelegramTest = useSendTelegramTest();
  const testAssistant = useTestAssistant();
  const { data: aiLogs } = useAiAssistantLogs(
    isSuperAdmin && tab === 'platform',
  );
  const { data: aiStats } = useAiAssistantLogStats(
    isSuperAdmin && tab === 'platform',
  );
  const [platformToken, setPlatformToken] = useState('');
  const [platformUsername, setPlatformUsername] = useState('');
  const [platformSecret, setPlatformSecret] = useState('');
  const [geminiKey, setGeminiKey] = useState('');
  const [geminiModel, setGeminiModel] = useState('gemini-1.5-flash');
  const logoInputRef = useRef<HTMLInputElement>(null);
  const avatarInputRef = useRef<HTMLInputElement>(null);

  const profileForm = useForm<ProfileFormData>({
    resolver: zodResolver(profileSchema),
    defaultValues: {
      fullName: user?.fullName ?? '',
      phone: user?.phone ?? '',
    },
  });

  const passwordForm = useForm<PasswordChangeFormData>({
    resolver: zodResolver(passwordChangeSchema),
    defaultValues: {
      currentPassword: '',
      newPassword: '',
      confirmPassword: '',
    },
  });

  const companyForm = useForm<CompanySettingsFormData>({
    resolver: zodResolver(companySettingsSchema),
    defaultValues: {
      name: '',
      phone: '',
      customerPhone: '',
      address: '',
      waiverMaxAmount: '',
      waiverCommentThreshold: '',
      qualityCallEnabled: true,
      auditRetentionDays: '365',
      telegramBotUsername: '',
      telegramBotDescription: '',
      telegramBotToken: '',
      telegramWebhookSecret: '',
    },
  });

  useEffect(() => {
    if (user) {
      profileForm.reset({ fullName: user.fullName, phone: user.phone });
    }
  }, [user, profileForm]);

  useEffect(() => {
    if (companyInfo) {
      companyForm.reset({
        name: companyInfo.name,
        phone: companyInfo.phone ?? '',
        customerPhone: companyInfo.customerPhone ?? '',
        address: companyInfo.address ?? '',
        waiverMaxAmount: companyInfo.waiverMaxAmount ?? '',
        waiverCommentThreshold: companyInfo.waiverCommentThreshold ?? '',
        qualityCallEnabled: companyInfo.qualityCallEnabled ?? true,
        auditRetentionDays: String(companyInfo.auditRetentionDays ?? 365),
        telegramBotUsername: companyInfo.telegramBotUsername ?? '',
        telegramBotDescription: companyInfo.telegramBotDescription ?? '',
        telegramBotToken: '',
        telegramWebhookSecret: '',
      });
    }
  }, [companyInfo, companyForm]);

  useEffect(() => {
    if (platformSettings) {
      setPlatformUsername(platformSettings.telegramBotUsername ?? '');
      setPlatformToken('');
      setPlatformSecret('');
      setGeminiKey('');
      setGeminiModel(platformSettings.geminiModel || 'gemini-1.5-flash');
    }
  }, [platformSettings]);

  const handleProfileSave = async (data: ProfileFormData) => {
    await updateProfile.mutateAsync(data);
  };

  const handlePasswordSave = async (data: PasswordChangeFormData) => {
    await changePassword.mutateAsync(data);
    passwordForm.reset();
  };

  const handleCompanySave = async (data: CompanySettingsFormData) => {
    await updateCompany.mutateAsync(data);
  };

  const handleLogoSelect = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    await uploadLogo.mutateAsync(file);
  };

  const handleLogoRemove = async () => {
    await removeLogo.mutateAsync();
  };

  const handleAvatarSelect = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    await uploadAvatar.mutateAsync(file);
  };

  const handleAvatarRemove = async () => {
    await removeAvatar.mutateAsync();
  };

  const isLoading =
    (tab === 'profile' && (updateProfile.isPending || uploadAvatar.isPending || removeAvatar.isPending)) ||
    (tab === 'password' && changePassword.isPending) ||
    ((tab === 'company' || tab === 'telegram') && updateCompany.isPending) ||
    (tab === 'platform' && updatePlatform.isPending);

  const isTelegramLinkBusy =
    createTelegramLink.isPending || unlinkTelegram.isPending;
  const isCustomerBotSaving = updateCompany.isPending && tab === 'telegram';

  const handlePlatformSave = async (e: React.FormEvent) => {
    e.preventDefault();
    await updatePlatform.mutateAsync({
      telegramBotUsername: platformUsername,
      ...(platformToken.trim()
        ? { telegramBotToken: platformToken.trim() }
        : {}),
      ...(platformSecret.trim()
        ? { telegramWebhookSecret: platformSecret.trim() }
        : {}),
    });
    setPlatformToken('');
    setPlatformSecret('');
  };

  const handleAiSave = async () => {
    await updatePlatform.mutateAsync({
      geminiModel: geminiModel.trim() || 'gemini-1.5-flash',
      ...(geminiKey.trim() ? { geminiApiKey: geminiKey.trim() } : {}),
    });
    setGeminiKey('');
  };

  const handleClearGeminiKey = async () => {
    await updatePlatform.mutateAsync({ geminiApiKey: '' });
    setGeminiKey('');
  };

  return (
    <div className="mx-auto max-w-full space-y-6">
      <PageHeader
        title={t('settings.title')}
        description={t('settings.description')}
        icon={Settings}
      />

      <Tabs
        value={tab}
        onValueChange={(v) => setTab(v as typeof tab)}
        className="flex flex-col gap-5 lg:flex-row lg:items-start lg:gap-5"
      >
        <TabsList className={settingsNavList}>
          <TabsTrigger value="profile" className={settingsNavItem}>
            <User className="size-4 shrink-0" />
            {t('settings.tabs.profile')}
          </TabsTrigger>
          <TabsTrigger value="password" className={settingsNavItem}>
            <KeyRound className="size-4 shrink-0" />
            {t('settings.tabs.password')}
          </TabsTrigger>
          <TabsTrigger value="telegram" className={settingsNavItem}>
            <Link2 className="size-4 shrink-0" />
            {t('settings.tabs.telegram')}
          </TabsTrigger>
          <TabsTrigger value="appearance" className={settingsNavItem}>
            <Palette className="size-4 shrink-0" />
            {t('settings.tabs.appearance')}
          </TabsTrigger>
          {isCompanyAdmin && (
            <TabsTrigger value="company" className={settingsNavItem}>
              <Building2 className="size-4 shrink-0" />
              {t('settings.tabs.company')}
            </TabsTrigger>
          )}
          {isCompanyAdmin && (
            <TabsTrigger value="payroll" className={settingsNavItem}>
              <Coins className="size-4 shrink-0" />
              {t('payrollSettings.tab')}
            </TabsTrigger>
          )}
          {isCompanyAdmin && (
            <TabsTrigger value="notifications" className={settingsNavItem}>
              <Bell className="size-4 shrink-0" />
              {t('notificationSettings.tab')}
            </TabsTrigger>
          )}
          {isSuperAdmin && (
            <TabsTrigger value="platform" className={settingsNavItem}>
              <Bot className="size-4 shrink-0" />
              {t('settings.tabs.platform')}
            </TabsTrigger>
          )}
        </TabsList>

        <div className="min-w-0 flex-1">
        <TabsContent value="profile" className="mt-0">
          <Card>
            <SectionHeader
              icon={User}
              title={t('settings.profile.title')}
              description={t('settings.profile.description')}
            />
            <CardContent className="space-y-6">
              <UploadField
                title={t('settings.profile.avatar')}
                hint={t('settings.profile.avatarHint')}
                preview={
                  <UserAvatar
                    avatarUrl={user?.avatarUrl}
                    fullName={user?.fullName ?? ''}
                    className="size-16 text-lg"
                    fallbackClassName="bg-primary/15 text-primary"
                    previewable
                    previewLabel={t('common.actions.viewImage')}
                  />
                }
              >
                <input
                  ref={avatarInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="hidden"
                  onChange={handleAvatarSelect}
                />
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={uploadAvatar.isPending || removeAvatar.isPending}
                  onClick={() => avatarInputRef.current?.click()}
                >
                  <ImagePlus className="size-4" />
                  {uploadAvatar.isPending
                    ? t('settings.profile.avatarUploading')
                    : t('settings.profile.avatarUpload')}
                </Button>
                {user?.avatarUrl && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="text-destructive hover:text-destructive"
                    disabled={uploadAvatar.isPending || removeAvatar.isPending}
                    onClick={handleAvatarRemove}
                  >
                    <Trash2 className="size-4" />
                    {removeAvatar.isPending
                      ? t('settings.profile.avatarRemoving')
                      : t('settings.profile.avatarRemove')}
                  </Button>
                )}
              </UploadField>

              <div className="divide-y divide-border/50 overflow-hidden rounded-xl bg-muted/40">
                <InfoLine
                  icon={ShieldCheck}
                  label={t('common.fields.role')}
                  value={
                    <span className="rounded-full bg-primary/10 px-2.5 py-0.5 text-xs font-semibold text-primary">
                      {user ? roles[user.role] ?? user.role : '—'}
                    </span>
                  }
                />
                {user?.companyName && (
                  <InfoLine
                    icon={Building2}
                    label={t('common.fields.company')}
                    value={user.companyName}
                  />
                )}
              </div>

              <Form {...profileForm}>
                <form
                  onSubmit={profileForm.handleSubmit(handleProfileSave)}
                  className="space-y-4"
                >
                  <FormInput<ProfileFormData>
                    name="fullName"
                    label={t('common.fields.fullNameLong')}
                  />
                  <FormInput<ProfileFormData>
                    name="phone"
                    label={t('settings.profile.phoneLogin')}
                    phone
                  />
                  <Button type="submit" disabled={isLoading}>
                    {isLoading ? t('common.actions.saving') : t('common.actions.save')}
                  </Button>
                </form>
              </Form>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="telegram" className="mt-0 space-y-5">
          <Card>
            <SectionHeader
              icon={Link2}
              title={t('settings.telegram.title')}
              description={t('settings.telegram.description')}
            />
            <CardContent className="space-y-5">
              <div className="space-y-2.5">
                <p className="text-sm font-medium text-foreground">
                  {t('settings.telegram.benefitsTitle')}
                </p>
                <ul className="space-y-2">
                  {telegramBenefitKeys(user?.role).map((key) => (
                    <li
                      key={key}
                      className="flex items-start gap-2.5 text-sm text-muted-foreground"
                    >
                      <span className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
                        <Check className="size-3" strokeWidth={2.5} />
                      </span>
                      <span>{t(key)}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-muted/40 px-4 py-3.5">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-foreground">
                    {t('settings.telegram.statusLabel')}
                  </p>
                  {isTelegramLinked ? (
                    linkedTelegramHandle ? (
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {t('settings.telegram.statusLinkedAs')}{' '}
                        <a
                          href={`https://t.me/${linkedTelegramHandle}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="font-medium text-foreground hover:underline"
                        >
                          @{linkedTelegramHandle}
                        </a>
                      </p>
                    ) : (
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {t('settings.telegram.statusLinkedHint')}
                      </p>
                    )
                  ) : (
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {t('settings.telegram.statusNotLinkedHint')}
                    </p>
                  )}
                </div>
                {telegramLoading ? (
                  <span className="text-xs text-muted-foreground">
                    {t('common.loading')}
                  </span>
                ) : isTelegramLinked ? (
                  <Badge variant="success">{t('settings.telegram.linked')}</Badge>
                ) : (
                  <Badge variant="muted">{t('settings.telegram.notLinked')}</Badge>
                )}
              </div>

              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  disabled={isTelegramLinkBusy}
                  onClick={async () => {
                    const data = await createTelegramLink.mutateAsync();
                    if (data.deepLink) {
                      window.open(data.deepLink, '_blank', 'noopener,noreferrer');
                    }
                  }}
                >
                  {createTelegramLink.isPending ? (
                    <Loader2 className="size-4 animate-spin" />
                  ) : (
                    <Link2 className="size-4" />
                  )}
                  {createTelegramLink.isPending
                    ? t('common.loading')
                    : isTelegramLinked
                      ? t('settings.telegram.relink')
                      : t('settings.telegram.link')}
                </Button>
                {isTelegramLinked && (
                  <Button
                    type="button"
                    variant="outline"
                    disabled={isTelegramLinkBusy}
                    onClick={() => unlinkTelegram.mutate()}
                  >
                    {unlinkTelegram.isPending ? (
                      <Loader2 className="size-4 animate-spin" />
                    ) : (
                      <Unlink className="size-4" />
                    )}
                    {unlinkTelegram.isPending
                      ? t('common.loading')
                      : t('settings.telegram.unlink')}
                  </Button>
                )}
              </div>

              <ol className="space-y-2 rounded-xl border border-border/60 bg-card px-4 py-3.5 text-sm text-muted-foreground">
                <li className="flex gap-2.5">
                  <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-primary/10 text-[11px] font-semibold text-primary">
                    1
                  </span>
                  <span>{t('settings.telegram.step1')}</span>
                </li>
                <li className="flex gap-2.5">
                  <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-primary/10 text-[11px] font-semibold text-primary">
                    2
                  </span>
                  <span>{t('settings.telegram.step2')}</span>
                </li>
                <li className="flex gap-2.5">
                  <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-primary/10 text-[11px] font-semibold text-primary">
                    3
                  </span>
                  <span>{t('settings.telegram.step3')}</span>
                </li>
              </ol>
            </CardContent>
          </Card>

          {isCompanyAdmin && (
            <Card>
              <SectionHeader
                icon={Bot}
                title={t('settings.company.customerBot.title')}
                description={t('settings.company.customerBot.description')}
              />
              <CardContent>
                <Form {...companyForm}>
                  <form
                    onSubmit={companyForm.handleSubmit(handleCompanySave)}
                    className="space-y-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-muted/40 px-4 py-3">
                      <p className="text-sm text-muted-foreground">
                        {companyInfo?.telegramCustomerBotEnabled
                          ? t('settings.company.customerBot.enabled')
                          : t('settings.company.customerBot.disabledHint')}
                      </p>
                      <div className="flex flex-wrap items-center gap-2">
                        {companyInfo?.telegramCustomerBotEnabled ? (
                          <Badge variant="success">
                            {t('settings.company.customerBot.statusOn')}
                          </Badge>
                        ) : (
                          <Badge variant="muted">
                            {t('settings.company.customerBot.statusOff')}
                          </Badge>
                        )}
                        {companyInfo?.telegramBotHealth &&
                          companyInfo.telegramBotHealth.status !==
                            'disabled' && (
                            <Badge
                              variant={
                                companyInfo.telegramBotHealth.status === 'ok'
                                  ? 'success'
                                  : 'muted'
                              }
                            >
                              {(() => {
                                const healthKey = {
                                  ok: 'healthOk',
                                  mismatch: 'healthMismatch',
                                  missing_url: 'healthMissing',
                                  no_public_url: 'healthNoPublic',
                                  error: 'healthError',
                                  disabled: 'healthDisabled',
                                }[companyInfo.telegramBotHealth.status];
                                return t(
                                  `settings.company.customerBot.${healthKey}`,
                                );
                              })()}
                            </Badge>
                          )}
                      </div>
                    </div>

                    {companyInfo?.telegramBotHealth?.detail && (
                      <p className="text-xs text-muted-foreground">
                        {companyInfo.telegramBotHealth.detail}
                      </p>
                    )}

                    {companyInfo?.telegramBotDeepLink && (
                      <p className="text-xs text-muted-foreground break-all">
                        {companyInfo.telegramBotDeepLink}
                      </p>
                    )}

                    <FormInput<CompanySettingsFormData>
                      name="telegramBotUsername"
                      label={t('settings.company.customerBot.username')}
                      hint={t('settings.company.customerBot.usernameHint')}
                    />
                    <FormTextarea<CompanySettingsFormData>
                      name="telegramBotDescription"
                      label={t('settings.company.customerBot.botDescription')}
                      hint={t(
                        'settings.company.customerBot.botDescriptionHint',
                      )}
                      placeholder={t(
                        'settings.company.customerBot.botDescriptionPlaceholder',
                      )}
                      rows={4}
                    />
                    <FormInput<CompanySettingsFormData>
                      name="telegramBotToken"
                      label={t('settings.company.customerBot.token')}
                      hint={
                        companyInfo?.telegramBotTokenHint
                          ? t(
                              'settings.company.customerBot.tokenHintConfigured',
                              { hint: companyInfo.telegramBotTokenHint },
                            )
                          : t('settings.company.customerBot.tokenHint')
                      }
                      type="password"
                      autoComplete="off"
                    />
                    <FormInput<CompanySettingsFormData>
                      name="telegramWebhookSecret"
                      label={t('settings.company.customerBot.webhookSecret')}
                      hint={
                        companyInfo?.telegramWebhookSecretHint
                          ? t(
                              'settings.company.customerBot.webhookSecretHintConfigured',
                              {
                                hint: companyInfo.telegramWebhookSecretHint,
                              },
                            )
                          : t('settings.company.customerBot.webhookSecretHint')
                      }
                      type="password"
                      autoComplete="off"
                    />
                    {(companyInfo?.telegramWebhookUrl ||
                      companyInfo?.telegramWebhookPath) && (
                      <div className="rounded-xl border border-border/60 bg-muted/30 px-4 py-3 text-xs break-all">
                        <p className="font-medium text-foreground">
                          {t('settings.company.customerBot.webhookUrl')}
                        </p>
                        <p className="mt-1 text-muted-foreground">
                          {companyInfo.telegramWebhookUrl ??
                            companyInfo.telegramWebhookPath}
                        </p>
                        <p className="mt-2 text-muted-foreground">
                          {t('settings.company.customerBot.webhookHelp')}
                        </p>
                      </div>
                    )}

                    <Button type="submit" disabled={isCustomerBotSaving}>
                      {isCustomerBotSaving ? (
                        <Loader2 className="size-4 animate-spin" />
                      ) : null}
                      {isCustomerBotSaving
                        ? t('common.actions.saving')
                        : t('settings.company.customerBot.submit')}
                    </Button>
                  </form>
                </Form>
              </CardContent>
            </Card>
          )}
        </TabsContent>

        <TabsContent value="password" className="mt-0">
          <Card>
            <SectionHeader
              icon={KeyRound}
              title={t('settings.password.title')}
              description={t('settings.password.description')}
            />
            <CardContent>
              <Form {...passwordForm}>
                <form
                  onSubmit={passwordForm.handleSubmit(handlePasswordSave)}
                  className="space-y-4"
                >
                  <FormInput<PasswordChangeFormData>
                    name="currentPassword"
                    label={t('settings.password.current')}
                    type="password"
                  />
                  <FormInput<PasswordChangeFormData>
                    name="newPassword"
                    label={t('settings.password.new')}
                    type="password"
                    hint={t('common.validation.passwordMinLength')}
                  />
                  <FormInput<PasswordChangeFormData>
                    name="confirmPassword"
                    label={t('settings.password.confirm')}
                    type="password"
                  />
                  <Button type="submit" disabled={isLoading}>
                    {isLoading
                      ? t('common.actions.updating')
                      : t('settings.password.submit')}
                  </Button>
                </form>
              </Form>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="appearance" className="mt-0">
          <Card>
            <SectionHeader
              icon={Palette}
              title={t('settings.preferences.title')}
              description={t('settings.preferences.description')}
            />
            <CardContent>
              <PreferencesPanel />
            </CardContent>
          </Card>
        </TabsContent>

        {isSuperAdmin && (
          <TabsContent value="platform" className="mt-0">
            <Card>
              <SectionHeader
                icon={Bot}
                title={t('settings.platform.title')}
                description={t('settings.platform.description')}
              />
              <CardContent>
                <form onSubmit={handlePlatformSave} className="space-y-4">
                  <div className="space-y-2">
                    <label className="text-sm font-medium" htmlFor="tg-username">
                      {t('settings.platform.botUsername')}
                    </label>
                    <Input
                      id="tg-username"
                      placeholder="SmartWashBot"
                      value={platformUsername}
                      onChange={(e) => setPlatformUsername(e.target.value)}
                    />
                    <p className="text-xs text-muted-foreground">
                      {t('settings.platform.botUsernameHint')}
                    </p>
                  </div>

                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <label className="text-sm font-medium" htmlFor="tg-token">
                        {t('settings.platform.botToken')}
                      </label>
                      {platformSettings?.telegramBotTokenConfigured ? (
                        <Badge variant="success">
                          {t('settings.platform.configured')}
                        </Badge>
                      ) : (
                        <Badge variant="muted">
                          {t('settings.platform.notConfigured')}
                        </Badge>
                      )}
                    </div>
                    <PasswordInput
                      id="tg-token"
                      autoComplete="off"
                      placeholder={
                        platformSettings?.telegramBotTokenHint ??
                        t('settings.platform.tokenPlaceholder')
                      }
                      value={platformToken}
                      onChange={(e) => setPlatformToken(e.target.value)}
                    />
                    <p className="text-xs text-muted-foreground">
                      {t('settings.platform.botTokenHint')}
                    </p>
                  </div>

                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <label className="text-sm font-medium" htmlFor="tg-secret">
                        {t('settings.platform.webhookSecret')}
                      </label>
                      {platformSettings?.telegramWebhookSecretConfigured ? (
                        <Badge variant="success">
                          {t('settings.platform.configured')}
                        </Badge>
                      ) : (
                        <Badge variant="muted">
                          {t('settings.platform.notConfigured')}
                        </Badge>
                      )}
                    </div>
                    <PasswordInput
                      id="tg-secret"
                      autoComplete="off"
                      placeholder={
                        platformSettings?.telegramWebhookSecretHint ??
                        t('settings.platform.secretPlaceholder')
                      }
                      value={platformSecret}
                      onChange={(e) => setPlatformSecret(e.target.value)}
                    />
                    <p className="text-xs text-muted-foreground">
                      {t('settings.platform.webhookSecretHint')}
                    </p>
                  </div>

                  {platformSettings?.usingEnvFallback && (
                    <p className="rounded-md bg-amber-500/10 px-3 py-2 text-xs text-amber-800 dark:text-amber-300">
                      {t('settings.platform.envFallback')}
                    </p>
                  )}

                  <Button type="submit" disabled={updatePlatform.isPending}>
                    {updatePlatform.isPending
                      ? t('common.actions.saving')
                      : t('common.actions.save')}
                  </Button>
                </form>

                <Separator className="my-6" />

                <div className="space-y-3">
                  <h3 className="text-sm font-semibold">
                    {t('settings.platform.healthTitle')}
                  </h3>
                  <div className="space-y-2 rounded-lg bg-muted/40 px-4 py-3 text-sm">
                    <div className="flex justify-between gap-3">
                      <span className="text-muted-foreground">
                        {t('settings.platform.webhookUrl')}
                      </span>
                      <span className="max-w-[60%] truncate text-right font-medium">
                        {telegramHealth?.webhook?.url || '—'}
                      </span>
                    </div>
                    <div className="flex justify-between gap-3">
                      <span className="text-muted-foreground">
                        {t('settings.platform.webhookErrors')}
                      </span>
                      <span className="text-right font-medium">
                        {telegramHealth?.webhook?.lastErrorMessage ||
                          t('settings.platform.noErrors')}
                      </span>
                    </div>
                    <div className="flex justify-between gap-3">
                      <span className="text-muted-foreground">
                        {t('settings.platform.botLive')}
                      </span>
                      <span className="font-medium">
                        {telegramHealth?.bot?.username
                          ? `@${telegramHealth.bot.username}`
                          : '—'}
                      </span>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={syncCommands.isPending}
                      onClick={() => syncCommands.mutate()}
                    >
                      {t('settings.platform.syncCommands')}
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={sendTelegramTest.isPending}
                      onClick={() => sendTelegramTest.mutate()}
                    >
                      {t('settings.platform.sendTest')}
                    </Button>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {t('settings.platform.healthHint')}
                  </p>
                </div>
              </CardContent>
            </Card>

            <Card className="mt-5">
              <SectionHeader
                icon={Sparkles}
                title={t('settings.platform.aiTitle')}
                description={t('settings.platform.aiDescription')}
              />
              <CardContent className="space-y-4">
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <label className="text-sm font-medium" htmlFor="gemini-key">
                      {t('settings.platform.geminiKey')}
                    </label>
                    {platformSettings?.geminiApiKeyConfigured ? (
                      <Badge variant="success">
                        {t('settings.platform.configured')}
                      </Badge>
                    ) : (
                      <Badge variant="muted">
                        {t('settings.platform.notConfigured')}
                      </Badge>
                    )}
                  </div>
                  <PasswordInput
                    id="gemini-key"
                    autoComplete="off"
                    placeholder={
                      platformSettings?.geminiApiKeyHint ??
                      t('settings.platform.geminiKeyPlaceholder')
                    }
                    value={geminiKey}
                    onChange={(e) => setGeminiKey(e.target.value)}
                  />
                  <p className="text-xs text-muted-foreground">
                    {t('settings.platform.geminiKeyHint')}
                  </p>
                </div>

                <div className="space-y-2">
                  <label className="text-sm font-medium" htmlFor="gemini-model">
                    {t('settings.platform.geminiModel')}
                  </label>
                  <Input
                    id="gemini-model"
                    placeholder="gemini-1.5-flash"
                    value={geminiModel}
                    onChange={(e) => setGeminiModel(e.target.value)}
                  />
                  <p className="text-xs text-muted-foreground">
                    {t('settings.platform.geminiModelHint')}
                  </p>
                </div>

                {platformSettings?.usingGeminiEnvFallback && (
                  <p className="rounded-md bg-amber-500/10 px-3 py-2 text-xs text-amber-800 dark:text-amber-300">
                    {t('settings.platform.geminiEnvFallback')}
                  </p>
                )}

                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    disabled={updatePlatform.isPending}
                    onClick={() => void handleAiSave()}
                  >
                    {updatePlatform.isPending
                      ? t('common.actions.saving')
                      : t('settings.platform.saveAi')}
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    disabled={
                      testAssistant.isPending ||
                      !platformSettings?.geminiApiKeyConfigured
                    }
                    onClick={() => testAssistant.mutate()}
                  >
                    {testAssistant.isPending
                      ? t('settings.platform.aiTesting')
                      : t('settings.platform.aiTest')}
                  </Button>
                  {platformSettings?.geminiApiKeyConfigured &&
                    !platformSettings.usingGeminiEnvFallback && (
                      <Button
                        type="button"
                        variant="ghost"
                        disabled={updatePlatform.isPending}
                        onClick={() => void handleClearGeminiKey()}
                      >
                        {t('settings.platform.clearGeminiKey')}
                      </Button>
                    )}
                </div>

                {testAssistant.isSuccess && testAssistant.data?.answer && (
                  <p className="rounded-md bg-muted/50 px-3 py-2 text-xs text-muted-foreground">
                    {testAssistant.data.answer}
                  </p>
                )}

                <Separator className="my-2" />

                <div className="space-y-3">
                  <h3 className="text-sm font-semibold">
                    {t('settings.platform.logsTitle')}
                  </h3>
                  <p className="text-xs text-muted-foreground">
                    {t('settings.platform.logsHint')}
                  </p>
                  {aiStats && (
                    <div className="flex flex-wrap gap-3 text-xs text-muted-foreground">
                      <span>
                        {t('settings.platform.logsTotal', {
                          count: aiStats.total,
                        })}
                      </span>
                      <span>
                        {t('settings.platform.logsFailed', {
                          count: aiStats.failed,
                        })}
                      </span>
                      <span>
                        {t('settings.platform.logsSuccessRate', {
                          rate: aiStats.successRate,
                        })}
                      </span>
                    </div>
                  )}
                  {aiStats && aiStats.topMessages.length > 0 && (
                    <div className="space-y-1">
                      <p className="text-xs font-medium">
                        {t('settings.platform.logsTop')}
                      </p>
                      <ul className="space-y-1 text-xs text-muted-foreground">
                        {aiStats.topMessages.slice(0, 5).map((row) => (
                          <li key={row.message} className="truncate">
                            ({row.count}) {row.message}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                  <div className="max-h-48 space-y-1.5 overflow-y-auto rounded-lg border border-border/60 p-2">
                    {!aiLogs?.length ? (
                      <p className="px-1 py-2 text-xs text-muted-foreground">
                        {t('settings.platform.logsEmpty')}
                      </p>
                    ) : (
                      aiLogs.map((log) => (
                        <div
                          key={log.id}
                          className="rounded-md bg-muted/40 px-2 py-1.5 text-xs"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-medium text-foreground">
                              {log.userRole || '—'} · {log.pagePath || '—'}
                            </span>
                            <span
                              className={
                                log.success
                                  ? 'text-emerald-600'
                                  : 'text-destructive'
                              }
                            >
                              {log.success ? 'OK' : 'ERR'}
                              {log.latencyMs != null
                                ? ` · ${log.latencyMs}ms`
                                : ''}
                            </span>
                          </div>
                          <p className="mt-0.5 line-clamp-2 text-muted-foreground">
                            {log.message}
                          </p>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </CardContent>
            </Card>
          </TabsContent>
        )}

        {isCompanyAdmin && (
          <TabsContent value="company" className="mt-0">
            <Form {...companyForm}>
              <form
                onSubmit={companyForm.handleSubmit(handleCompanySave)}
                className="space-y-5"
              >
                <Card>
                  <SectionHeader
                    icon={Building2}
                    title={t('settings.company.profileTitle')}
                    description={t('settings.company.profileDescription')}
                  />
                  <CardContent className="space-y-6">
                    {companyInfo && (
                      <div className="space-y-1.5">
                        <div className="divide-y divide-border/50 overflow-hidden rounded-xl bg-muted/40">
                          <InfoLine
                            icon={CreditCard}
                            label={t('common.fields.subscriptionStatus')}
                            value={
                              <StatusBadge
                                status={companyInfo.subscriptionStatus}
                                labels={subscriptionStatus}
                              />
                            }
                          />
                          <InfoLine
                            icon={CalendarDays}
                            label={t('settings.company.registeredAt')}
                            value={formatDate(companyInfo.createdAt)}
                          />
                        </div>
                        <p className="px-1 text-xs text-muted-foreground">
                          {t('settings.company.subscriptionReadOnly')}
                        </p>
                      </div>
                    )}

                    <UploadField
                      title={t('settings.company.logo')}
                      hint={t('settings.company.logoHint')}
                      preview={
                        <CompanyLogo
                          logoUrl={companyInfo?.logoUrl ?? user?.companyLogoUrl}
                          name={companyInfo?.name ?? user?.companyName ?? ''}
                          alt={companyInfo?.name ?? user?.companyName ?? ''}
                          className="size-16"
                          imageClassName="p-1.5"
                        />
                      }
                    >
                      <input
                        ref={logoInputRef}
                        type="file"
                        accept="image/png,image/jpeg,image/webp,image/svg+xml"
                        className="hidden"
                        onChange={handleLogoSelect}
                      />
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={uploadLogo.isPending || removeLogo.isPending}
                        onClick={() => logoInputRef.current?.click()}
                      >
                        <ImagePlus className="size-4" />
                        {uploadLogo.isPending
                          ? t('settings.company.logoUploading')
                          : t('settings.company.logoUpload')}
                      </Button>
                      {(companyInfo?.logoUrl ?? user?.companyLogoUrl) && (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="text-destructive hover:text-destructive"
                          disabled={uploadLogo.isPending || removeLogo.isPending}
                          onClick={handleLogoRemove}
                        >
                          <Trash2 className="size-4" />
                          {removeLogo.isPending
                            ? t('settings.company.logoRemoving')
                            : t('settings.company.logoRemove')}
                        </Button>
                      )}
                    </UploadField>

                    <div className="grid gap-4 sm:grid-cols-2">
                      <FormInput<CompanySettingsFormData>
                        name="name"
                        label={t('common.fields.companyName')}
                      />
                      <FormInput<CompanySettingsFormData>
                        name="phone"
                        label={t('settings.company.phone')}
                        phone
                      />
                    </div>
                    <div className="grid gap-4 sm:grid-cols-2">
                      <FormInput<CompanySettingsFormData>
                        name="customerPhone"
                        label={t('settings.company.customerPhone')}
                        hint={t('settings.company.customerPhoneHint')}
                        phone
                      />
                      <FormInput<CompanySettingsFormData>
                        name="address"
                        label={t('settings.company.address')}
                        hint={t('settings.company.addressHint')}
                      />
                    </div>
                  </CardContent>
                </Card>

                <Card>
                  <SectionHeader
                    icon={Coins}
                    title={t('settings.company.operationsTitle')}
                    description={t('settings.company.operationsDescription')}
                  />
                  <CardContent className="space-y-6">
                    <div className="space-y-4 rounded-xl border border-border/60 bg-muted/20 p-4">
                      <div className="space-y-1">
                        <p className="text-sm font-medium">
                          {t('settings.company.waiver.title')}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {t('settings.company.waiver.description')}
                        </p>
                      </div>
                      <div className="grid gap-4 sm:grid-cols-2">
                        <FormInput<CompanySettingsFormData>
                          name="waiverMaxAmount"
                          label={t('settings.company.waiver.maxLabel')}
                          hint={t('settings.company.waiver.maxHint')}
                          money
                        />
                        <FormInput<CompanySettingsFormData>
                          name="waiverCommentThreshold"
                          label={t('settings.company.waiver.thresholdLabel')}
                          hint={t('settings.company.waiver.thresholdHint')}
                          money
                        />
                      </div>
                    </div>

                    <div className="rounded-xl border border-border/60 bg-muted/20 p-4">
                      <Controller
                        control={companyForm.control}
                        name="qualityCallEnabled"
                        render={({ field }) => (
                          <div className="flex items-start justify-between gap-4">
                            <div className="space-y-1">
                              <p className="text-sm font-medium">
                                {t('settings.company.qualityCall.title')}
                              </p>
                              <p className="text-xs text-muted-foreground">
                                {t('settings.company.qualityCall.description')}
                              </p>
                            </div>
                            <Switch
                              checked={field.value}
                              onCheckedChange={field.onChange}
                            />
                          </div>
                        )}
                      />
                    </div>

                    <div className="space-y-4 rounded-xl border border-border/60 bg-muted/20 p-4">
                      <div className="space-y-1">
                        <p className="text-sm font-medium">
                          {t('settings.company.auditRetention.title')}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {t('settings.company.auditRetention.description')}
                        </p>
                      </div>
                      <FormInput<CompanySettingsFormData>
                        name="auditRetentionDays"
                        label={t('settings.company.auditRetention.label')}
                        hint={t('settings.company.auditRetention.hint')}
                        type="number"
                      />
                    </div>

                    <Button type="submit" disabled={isLoading}>
                      {isLoading
                        ? t('common.actions.saving')
                        : t('settings.company.submit')}
                    </Button>
                  </CardContent>
                </Card>

                <button
                  type="button"
                  onClick={() => setTab('telegram')}
                  className="flex w-full items-center justify-between gap-3 rounded-xl border border-dashed border-border/80 bg-muted/20 px-4 py-3.5 text-left transition-colors hover:border-primary/40 hover:bg-primary/5"
                >
                  <div className="flex items-start gap-3">
                    <Bot className="mt-0.5 size-4 shrink-0 text-primary" />
                    <div className="space-y-0.5">
                      <p className="text-sm font-medium text-foreground">
                        {t('settings.company.customerBot.title')}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {t('settings.company.customerBot.moveHint')}
                      </p>
                    </div>
                  </div>
                  <Badge
                    variant={
                      companyInfo?.telegramCustomerBotEnabled
                        ? 'success'
                        : 'muted'
                    }
                  >
                    {companyInfo?.telegramCustomerBotEnabled
                      ? t('settings.company.customerBot.statusOn')
                      : t('settings.company.customerBot.statusOff')}
                  </Badge>
                </button>
              </form>
            </Form>
          </TabsContent>
        )}

        {isCompanyAdmin && (
          <TabsContent value="payroll" className="mt-0">
            <PayrollRatesTab />
          </TabsContent>
        )}

        {isCompanyAdmin && (
          <TabsContent value="notifications" className="mt-0">
            <Card>
              <SectionHeader
                icon={Bell}
                title={t('notificationSettings.title')}
                description={t('notificationSettings.description')}
              />
              <CardContent>
                <NotificationSettingsTab active={tab === 'notifications'} />
              </CardContent>
            </Card>
          </TabsContent>
        )}
        </div>
      </Tabs>
    </div>
  );
}
