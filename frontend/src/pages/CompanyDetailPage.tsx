import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import {
  ArrowLeft,
  Building2,
  CalendarDays,
  ClipboardList,
  Headset,
  LogIn,
  Receipt,
  Users,
  CreditCard,
  KeyRound,
  LayoutDashboard,
  MapPin,
  Pencil,
  Phone,
  User,
  UserPlus,
  ScanFace,
  Settings,
  Sparkles,
} from 'lucide-react';
import {
  ConfirmDialog,
  InfoCallout,
  EmptyState,
  LoadingState,
  DetailHeader,
  CompanyLogo,
} from '@/components/common';
import {
  segmentTabsList,
  segmentTabsShell,
  segmentTabsTrigger,
} from '@/components/common';
import { FormDialog, FormInput } from '@/components/forms';
import { Button } from '@/components/ui/button';
import { Badge, StatusBadge } from '@/components/ui/badge';
import { formatNumber } from '@/lib/number-format';
import type { SummaryTone } from '@/pages/finance/FinanceSummaryCard';
import { Card, CardContent } from '@/components/ui/card';
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { formatPhoneOrDash } from '@/lib/phone';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  useCompanySubscription,
  type CompanySubscription,
} from '@/modules/subscription';
import {
  companyAdminSchema,
  editCompanySchema,
  useCompanyOverview,
  useCreateCompanyAdmin,
  useResetCompanyAdminPassword,
  useDisableCompanyFaceLogin,
  useUpdateCompany,
  type CompanyAdminCredentials,
  type CompanyAdminFormData,
  type EditCompanyFormData,
} from '@/modules/companies';
import { useUrlTabs } from '@/hooks/useUrlTabs';
import { useFormatDate, useTranslation } from '@/i18n';
import { useLabels } from '@/i18n/useLabels';
import { cn } from '@/lib/utils';
import { CompanyOverviewTab } from './company-detail/CompanyOverviewTab';
import { CompanySubscriptionTab } from './company-detail/CompanySubscriptionTab';
import { CompanyEntitlementsTab } from './company-detail/CompanyEntitlementsTab';
import { PhoneLink } from './company-detail/shared';

const COMPANY_DETAIL_TABS = ['overview', 'subscription', 'entitlements', 'settings'] as const;
type CompanyDetailTab = (typeof COMPANY_DETAIL_TABS)[number];

function subscriptionRemainingTone(
  snapshot: CompanySubscription['snapshot'],
): SummaryTone {
  if (snapshot.daysLeft !== null && snapshot.daysLeft < 0) return 'red';
  if (snapshot.severity === 'critical') return 'red';
  if (snapshot.severity === 'warning') return 'amber';
  if (snapshot.isUnlimited) return 'teal';
  return 'green';
}

export function CompanyDetailPage() {
  const { id = '' } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { t } = useTranslation();
  const { formatDate, formatDateTime } = useFormatDate();
  const { subscriptionState } = useLabels();
  const [tab, setTab] = useUrlTabs<CompanyDetailTab>(
    'tab',
    COMPANY_DETAIL_TABS,
    'overview',
  );

  const { data, isLoading, isError } = useCompanySubscription(id);
  const { data: overview, isLoading: overviewLoading } = useCompanyOverview(id);
  const updateCompany = useUpdateCompany(id);
  const createAdmin = useCreateCompanyAdmin(id);
  const resetAdmin = useResetCompanyAdminPassword(id);
  const disableFace = useDisableCompanyFaceLogin(id);
  const [faceOffOpen, setFaceOffOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [adminOpen, setAdminOpen] = useState(false);
  const [resetOpen, setResetOpen] = useState(false);
  // Vaqtinchalik parol serverda saqlanmaydi — bir marta ko'rsatiladi.
  const [credentials, setCredentials] = useState<CompanyAdminCredentials | null>(
    null,
  );

  const adminForm = useForm<CompanyAdminFormData>({
    resolver: zodResolver(companyAdminSchema),
    defaultValues: { phone: '', fullName: '', password: '' },
  });

  const companyForm = useForm<EditCompanyFormData>({
    resolver: zodResolver(editCompanySchema),
    defaultValues: { name: '', phone: '' },
  });

  if (isLoading) {
    return <LoadingState />;
  }

  // O'chirilgan yoki noto'g'ri korxonaga o'tilsa (masalan «orqaga» tugmasi
  // bilan) — kutish aylanasi abadiy aylanib turmasin.
  if (isError || !data) {
    return (
      <EmptyState
        icon={Building2}
        scene="notFound"
        title={t('companies.detail.notFound')}
        description={t('companies.detail.notFoundHint')}
        action={
          <Button variant="outline" onClick={() => navigate('/companies')}>
            <ArrowLeft size={16} />
            {t('common.actions.back')}
          </Button>
        }
      />
    );
  }

  const { snapshot } = data;
  const isUnlimited = snapshot.isUnlimited;
  const paidThroughAt = data.expiresAt ?? data.paidThroughAt;
  const isArchived = !data.isActive;

  const buildDateLine = (): string => {
    if (isUnlimited) {
      return paidThroughAt
        ? t('subscription.detail.unlimitedWithSaved', {
            date: formatDate(paidThroughAt),
          })
        : t('subscription.detail.noExpiry');
    }

    if (data.status === 'suspended') {
      return snapshot.frozenDaysLeft !== null && snapshot.frozenDaysLeft >= 0
        ? t('subscription.detail.frozenLine', {
            days: snapshot.frozenDaysLeft,
          })
        : t('subscription.detail.frozenNoDays');
    }

    if (!data.expiresAt || snapshot.daysLeft === null) return '';

    return snapshot.daysLeft < 0
      ? t('subscription.detail.expiredLine', {
          date: formatDate(data.expiresAt),
          days: Math.abs(snapshot.daysLeft),
        })
      : t('subscription.detail.activeLine', {
          date: formatDate(data.expiresAt),
          days: snapshot.daysLeft,
        });
  };

  const dateLine = buildDateLine();

  // Arxivlangan korxonada tozalash muddati, aks holda muddat holati.
  // `dateLine` tarjima qilingan — server matni (`snapshot.message`) faqat
  // sana bo'lmagan holatlar uchun zaxira, u har doim o'zbekcha keladi.
  const subscriptionNote = isArchived
    ? `${t('companies.archivedNotice')}${
        overview?.usage.daysArchived != null
          ? ` ${
              overview.usage.canPurge
                ? t('companies.purge.ready', { days: overview.usage.daysArchived })
                : t('companies.purge.countdown', {
                    days: overview.usage.daysArchived,
                    left:
                      overview.usage.purgeAfterDays -
                      (overview.usage.daysArchived ?? 0),
                  })
            }`
          : ''
      }`
    : dateLine || snapshot.message;

  // Katta harf bilan — eng qisqa javob: necha kun qoldi yoki holat nomi.
  // Qolgani (sana, izoh) ostida. Matnlar «A · B» shaklida keladi.
  const noteParts = (subscriptionNote ?? '').split(/ · | — /);
  const daysHeadline =
    isArchived || isUnlimited || data.status === 'suspended'
      ? null
      : snapshot.daysLeft === null
        ? null
        : snapshot.daysLeft < 0
          ? t('subscription.expiredAgo', { days: Math.abs(snapshot.daysLeft) })
          : t('subscription.daysLeft', { days: snapshot.daysLeft });
  const heroHeadline = isArchived
    ? (subscriptionState[snapshot.state] ?? snapshot.state)
    : (daysHeadline ?? (noteParts[0] || subscriptionState[snapshot.state]));
  const heroSub = isArchived
    ? subscriptionNote
    : daysHeadline
      ? noteParts[0]
      : noteParts.slice(1).join(' · ');

  const adminInitials = (data.primaryAdmin?.fullName ?? '')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');

  const statusTone = isArchived ? 'default' : subscriptionRemainingTone(snapshot);

  const hasAdmin = Boolean(data.primaryAdmin?.fullName?.trim());

  const handleAdminCreate = async (values: CompanyAdminFormData) => {
    const result = await createAdmin.mutateAsync(values);
    setAdminOpen(false);
    adminForm.reset({ phone: '', fullName: '', password: '' });
    setCredentials(result);
  };

  const handleAdminReset = async () => {
    const result = await resetAdmin.mutateAsync(undefined);
    setResetOpen(false);
    setCredentials(result);
  };

  const openCompanyEdit = () => {
    companyForm.reset({
      name: data.companyName,
      phone: data.phone ?? '',
    });
    setEditOpen(true);
  };

  const handleCompanySave = async (values: EditCompanyFormData) => {
    await updateCompany.mutateAsync(values);
    setEditOpen(false);
  };

  return (
    <div className="space-y-6">
      <DetailHeader
        back={{ to: '/companies', label: t('nav.companies') }}
        title={data.companyName}
        description={t('companies.detail.pageDescription')}
        icon={Building2}
        actions={
          <Button variant="outline" onClick={openCompanyEdit}>
            <Pencil size={16} />
            {t('common.actions.edit')}
          </Button>
        }
      />

      {overview?.profile.faceLoginRequired && (
        // Yuzi kiritilmagan rahbar ichkaridan hech narsa qila olmaydi —
        // qutqarish faqat shu yerdan.
        <InfoCallout tone="warning" icon={ScanFace} title={t('companies.faceLogin.title')}>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <span>{t('companies.faceLogin.hint')}</span>
            <Button
              size="sm"
              variant="outline"
              className="shrink-0"
              onClick={() => setFaceOffOpen(true)}
            >
              {t('companies.faceLogin.action')}
            </Button>
          </div>
        </InfoCallout>
      )}

      {/* Tepada XULOSA: korxona hozir qanday holatda. Eng muhim narsa —
          obuna — katta harf bilan, isboti (sana) ostida; rahbar bilan
          bog'lanish o'ngda alohida. Ilgari to'rtta teng ustun turar edi:
          bo'sh «Manzil —» ham rahbar bilan bir xil joy olardi. */}
      <Card className="overflow-hidden shadow-(--shadow-card)">
        <CardContent className="p-0">
          <div className="grid gap-6 p-6 lg:grid-cols-[minmax(0,1fr)_300px]">
            <div className="flex min-w-0 gap-4">
              {overview?.profile.logoUrl && (
                <CompanyLogo
                  logoUrl={overview.profile.logoUrl}
                  name={data.companyName}
                  alt={data.companyName}
                  className="size-14 shrink-0 rounded-xl border border-border/40"
                />
              )}
              <div className="min-w-0 space-y-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                      {t('subscription.tab')}
                    </span>
                    <StatusBadge
                      status={snapshot.state}
                      labels={subscriptionState}
                    />
                    {overview?.usage.isDemo && (
                      <Badge variant="muted">{t('companies.demo.badge')}</Badge>
                    )}
                  </div>
                  <p
                    className={cn(
                      'mt-1.5 text-3xl font-semibold tracking-tight tabular-nums',
                      statusTone === 'red' && 'text-red-600 dark:text-red-400',
                      statusTone === 'amber' &&
                        'text-amber-700 dark:text-amber-400',
                    )}
                  >
                    {heroHeadline}
                  </p>
                  {heroSub && (
                    <p className="mt-1 text-sm text-muted-foreground first-letter:uppercase">
                      {heroSub}
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-sm text-muted-foreground">
                  {data.phone?.trim() && (
                    <span className="inline-flex items-center gap-1.5">
                      <Phone className="size-3.5" />
                      <PhoneLink value={data.phone} />
                    </span>
                  )}
                  {data.customerPhone?.trim() && (
                    <span className="inline-flex items-center gap-1.5">
                      <Headset className="size-3.5" />
                      <PhoneLink value={data.customerPhone} />
                    </span>
                  )}
                  {data.address?.trim() && (
                    <span className="inline-flex items-center gap-1.5">
                      <MapPin className="size-3.5" />
                      {data.address.trim()}
                    </span>
                  )}
                  <span className="inline-flex items-center gap-1.5">
                    <CalendarDays className="size-3.5" />
                    {t('settings.company.registeredAt')}:{' '}
                    {formatDate(data.createdAt)}
                  </span>
                </div>

                {!isArchived && tab !== 'subscription' && (
                  <Button size="sm" onClick={() => setTab('subscription')}>
                    <CreditCard size={15} />
                    {t('companies.actions.manage')}
                  </Button>
                )}
              </div>
            </div>

            {/* Rahbar — platformaning korxona bilan yagona aloqa nuqtasi. */}
            <div className="self-start rounded-xl bg-muted/40 p-4">
              <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                {t('companies.createDialog.adminSection')}
              </p>
              {hasAdmin ? (
                <>
                  <div className="mt-3 flex items-center gap-3">
                    <div className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary/10 text-sm font-semibold text-primary">
                      {adminInitials}
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold">
                        {data.primaryAdmin?.fullName?.trim()}
                      </p>
                      <p className="text-sm tabular-nums">
                        <PhoneLink value={data.primaryAdmin?.phone} />
                      </p>
                    </div>
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    className="mt-3 w-full"
                    onClick={() => setResetOpen(true)}
                  >
                    <KeyRound className="size-3.5" />
                    {t('companies.admin.resetAction')}
                  </Button>
                </>
              ) : (
                // Rahbarsiz korxonaga hech kim kira olmaydi — buni
                // yashirmasdan, darhol tuzatish tugmasi bilan ko'rsatamiz.
                <>
                  <p className="mt-3 text-sm font-medium text-red-600 dark:text-red-400">
                    {t('companies.admin.missing')}
                  </p>
                  <Button
                    size="sm"
                    className="mt-3 w-full"
                    onClick={() => setAdminOpen(true)}
                  >
                    <UserPlus className="size-3.5" />
                    {t('companies.admin.createAction')}
                  </Button>
                </>
              )}
            </div>
          </div>

          {/* Korxona TIRIKMI: oxirgi kirish va buyurtma, hajmi. Ilgari bular
              sahifaning eng pastida, sozlamalar ostida turardi. */}
          {overview && (
            <div className="grid grid-cols-2 gap-px border-t border-border/60 bg-border/60 sm:grid-cols-5">
              {[
                {
                  icon: LogIn,
                  label: t('companies.overview.lastLogin'),
                  value: overview.activity.lastLoginAt
                    ? formatDateTime(overview.activity.lastLoginAt)
                    : null,
                },
                {
                  icon: Receipt,
                  label: t('companies.overview.lastOrder'),
                  value: overview.activity.lastOrderAt
                    ? formatDateTime(overview.activity.lastOrderAt)
                    : null,
                },
                {
                  icon: ClipboardList,
                  label: t('nav.orders'),
                  value: formatNumber(overview.usage.orders),
                },
                {
                  icon: Users,
                  label: t('nav.customers'),
                  value: formatNumber(overview.usage.customers),
                },
                {
                  icon: User,
                  label: t('nav.users'),
                  value: formatNumber(overview.usage.users),
                  sub: t('companies.overview.activeUsers', {
                    count: overview.users.active,
                  }),
                },
              ].map((fact) => (
                <div key={fact.label} className="bg-card px-6 py-4">
                  <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                    <fact.icon className="size-3.5" />
                    {fact.label}
                  </p>
                  <p
                    className={cn(
                      'mt-1 text-lg font-semibold tabular-nums',
                      fact.value === null &&
                        'text-base font-normal text-muted-foreground',
                    )}
                  >
                    {fact.value ?? t('companies.overview.noActivity')}
                    {fact.sub && (
                      <span className="ml-2 text-xs font-normal text-muted-foreground">
                        {fact.sub}
                      </span>
                    )}
                  </p>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <Tabs value={tab} onValueChange={(value) => setTab(value as CompanyDetailTab)}>
        <div className={segmentTabsShell}>
          <TabsList className={segmentTabsList}>
            <TabsTrigger value="overview" className={segmentTabsTrigger}>
              <LayoutDashboard className="size-3.5 shrink-0 opacity-70" />
              {t('companies.detail.tabs.overview')}
            </TabsTrigger>
            <TabsTrigger value="subscription" className={segmentTabsTrigger}>
              <CreditCard className="size-3.5 shrink-0 opacity-70" />
              {t('companies.detail.tabs.subscription')}
            </TabsTrigger>
            <TabsTrigger value="entitlements" className={segmentTabsTrigger}>
              <Sparkles className="size-3.5 shrink-0 opacity-70" />
              {t('companies.detail.tabs.entitlements')}
            </TabsTrigger>
            <TabsTrigger value="settings" className={segmentTabsTrigger}>
              <Settings className="size-3.5 shrink-0 opacity-70" />
              {t('companies.detail.tabs.settings')}
            </TabsTrigger>
          </TabsList>
        </div>

        {(['overview', 'settings'] as const).map((key) => (
          <TabsContent key={key} value={key} className="mt-6">
            {overviewLoading || !overview ? (
              <LoadingState kind="data" />
            ) : (
              <CompanyOverviewTab
                overview={overview}
                view={key === 'overview' ? 'status' : 'settings'}
              />
            )}
          </TabsContent>
        ))}

        <TabsContent value="subscription" className="mt-6">
          <CompanySubscriptionTab
            id={id}
            data={data}
            usage={overview?.usage}
            platformGraceDays={overview?.platformDefaults.graceDays}
          />
        </TabsContent>

        <TabsContent value="entitlements" className="mt-6">
          <CompanyEntitlementsTab
            id={id}
            ai={
              overview
                ? {
                    enabled: overview.profile.aiEnabled !== false,
                    monthlyUsd: overview.profile.aiMonthlyUsd ?? null,
                    planMonthlyUsd: overview.profile.aiPlanMonthlyUsd ?? null,
                    dailyUser: overview.profile.aiDailyUserLimit ?? null,
                    planDailyUser: overview.profile.aiPlanDailyUserLimit ?? null,
                    ownKey: overview.profile.aiOwnKey === true,
                  }
                : undefined
            }
          />
        </TabsContent>
      </Tabs>

      <FormDialog
        open={adminOpen}
        onOpenChange={setAdminOpen}
        title={t('companies.admin.createTitle')}
        description={t('companies.admin.createHint')}
        form={adminForm}
        onSubmit={handleAdminCreate}
        isSubmitting={createAdmin.isPending}
        submitLabel={t('common.actions.create')}
      >
        <FormInput<CompanyAdminFormData>
          name="phone"
          label={t('companies.fields.adminPhone')}
          phone
        />
        <FormInput<CompanyAdminFormData>
          name="fullName"
          label={t('companies.fields.adminName')}
        />
        <FormInput<CompanyAdminFormData>
          name="password"
          label={t('companies.fields.adminPasswordHint')}
          type="password"
        />
      </FormDialog>

      <ConfirmDialog
        open={faceOffOpen}
        onOpenChange={setFaceOffOpen}
        title={t('companies.faceLogin.confirmTitle')}
        description={t('companies.faceLogin.confirmHint')}
        confirmLabel={t('companies.faceLogin.action')}
        isLoading={disableFace.isPending}
        onConfirm={async () => {
          await disableFace.mutateAsync(undefined);
          setFaceOffOpen(false);
        }}
      />

      <ConfirmDialog
        open={resetOpen}
        onOpenChange={setResetOpen}
        title={t('companies.admin.resetTitle')}
        description={t('companies.admin.resetHint', {
          name: data.primaryAdmin?.fullName ?? '',
        })}
        confirmLabel={t('companies.admin.resetAction')}
        isLoading={resetAdmin.isPending}
        onConfirm={handleAdminReset}
      />

      <Dialog
        open={credentials !== null}
        onOpenChange={(open) => !open && setCredentials(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t('companies.admin.credentialsTitle')}</DialogTitle>
            <DialogDescription>
              {t('companies.credentialsDialog.description')}
            </DialogDescription>
          </DialogHeader>
          {credentials && (
            <DialogBody className="space-y-2 text-sm">
              {[
                [t('common.fields.company'), data.companyName],
                [
                  t('companies.credentialsDialog.adminLabel'),
                  credentials.fullName,
                ],
                [t('common.fields.phone'), formatPhoneOrDash(credentials.phone)],
                [t('common.fields.password'), credentials.temporaryPassword],
              ].map(([label, value]) => (
                <div
                  key={label}
                  className="flex justify-between gap-3 rounded-md bg-emerald-500/10 px-4 py-3"
                >
                  <span className="text-muted-foreground">{label}</span>
                  <strong className="text-primary">{value}</strong>
                </div>
              ))}
            </DialogBody>
          )}
          <DialogFooter>
            <Button onClick={() => setCredentials(null)}>
              {t('common.actions.understood')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <FormDialog
        open={editOpen}
        onOpenChange={setEditOpen}
        title={t('companies.editTitle')}
        description={data.companyName}
        form={companyForm}
        onSubmit={handleCompanySave}
        isSubmitting={updateCompany.isPending}
        submitLabel={t('common.actions.save')}
      >
        <FormInput<EditCompanyFormData>
          name="name"
          label={t('common.fields.companyName')}
        />
        <FormInput<EditCompanyFormData>
          name="phone"
          label={t('common.fields.phone')}
          phone
        />
      </FormDialog>
    </div>
  );
}
