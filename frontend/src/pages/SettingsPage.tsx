import { useEffect, useRef } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { Controller, useForm } from 'react-hook-form';
import {
  Bell,
  Building2,
  CalendarDays,
  Coins,
  CreditCard,
  ImagePlus,
  KeyRound,
  Palette,
  Settings,
  ShieldCheck,
  Trash2,
  User,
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
  type ProfileFormData,
  type PasswordChangeFormData,
  type CompanySettingsFormData,
} from '@/modules/auth';
import { useUploadCompanyLogo, useRemoveCompanyLogo } from '@/modules/companies';
import { FormInput } from '@/components/forms';
import { PageHeader, CompanyLogo, UserAvatar } from '@/components/common';
import { Form } from '@/components/ui/form';
import { Button } from '@/components/ui/button';
import { StatusBadge } from '@/components/ui/badge';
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
  const settingsTabs = isCompanyAdmin
    ? ([
        'profile',
        'password',
        'appearance',
        'company',
        'payroll',
        'notifications',
      ] as const)
    : (['profile', 'password', 'appearance'] as const);
  const [tab, setTab] = useUrlTabs('tab', settingsTabs, 'profile');

  const updateProfile = useUpdateProfile();
  const changePassword = useChangePassword();
  const { data: companyInfo } = useMyCompany(isCompanyAdmin);
  const updateCompany = useUpdateMyCompany();
  const uploadLogo = useUploadCompanyLogo();
  const removeLogo = useRemoveCompanyLogo();
  const uploadAvatar = useUploadUserAvatar();
  const removeAvatar = useRemoveUserAvatar();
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
      waiverMaxAmount: '',
      waiverCommentThreshold: '',
      qualityCallEnabled: true,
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
        waiverMaxAmount: companyInfo.waiverMaxAmount ?? '',
        waiverCommentThreshold: companyInfo.waiverCommentThreshold ?? '',
        qualityCallEnabled: companyInfo.qualityCallEnabled ?? true,
      });
    }
  }, [companyInfo, companyForm]);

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
    (tab === 'company' && updateCompany.isPending);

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

        {isCompanyAdmin && (
          <TabsContent value="company" className="mt-0">
            <Card>
              <SectionHeader
                icon={Building2}
                title={t('settings.company.title')}
                description={t('settings.company.description')}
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

                <Form {...companyForm}>
                  <form
                    onSubmit={companyForm.handleSubmit(handleCompanySave)}
                    className="space-y-4"
                  >
                    <FormInput<CompanySettingsFormData>
                      name="name"
                      label={t('common.fields.companyName')}
                    />
                    <FormInput<CompanySettingsFormData>
                      name="phone"
                      label={t('settings.company.phone')}
                      phone
                    />

                    <Separator className="bg-border" />

                    <div className="space-y-1">
                      <p className="text-sm font-medium">
                        {t('settings.company.waiver.title')}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {t('settings.company.waiver.description')}
                      </p>
                    </div>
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

                    <Separator className="bg-border" />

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

                    <Button type="submit" disabled={isLoading}>
                      {isLoading
                        ? t('common.actions.saving')
                        : t('settings.company.submit')}
                    </Button>
                  </form>
                </Form>
              </CardContent>
            </Card>
          </TabsContent>
        )}

        {isCompanyAdmin && (
          <TabsContent value="payroll" className="mt-0">
            <Card>
              <SectionHeader
                icon={Coins}
                title={t('payrollSettings.title')}
                description={t('payrollSettings.description')}
              />
              <CardContent>
                <PayrollRatesTab />
              </CardContent>
            </Card>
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
