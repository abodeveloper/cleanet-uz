import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import {
  ArrowLeft,
  Building2,
  Calendar,
  CalendarDays,
  Clock,
  CreditCard,
  Headset,
  History,
  KeyRound,
  LayoutDashboard,
  MapPin,
  Pencil,
  Phone,
  Smartphone,
  User,
  UserPlus,
  ScanFace,
} from 'lucide-react';
import {
  ConfirmDialog,
  InfoCallout,
  EmptyState,
  LoadingState,
  PageHeader,
  CompanyLogo,
} from '@/components/common';
import {
  segmentTabsList,
  segmentTabsShell,
  segmentTabsTrigger,
} from '@/components/common';
import { FormDialog, FormInput } from '@/components/forms';
import { Button } from '@/components/ui/button';
import { StatusBadge } from '@/components/ui/badge';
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
import { PhoneLink, ProfileField } from './company-detail/shared';

const COMPANY_DETAIL_TABS = ['overview', 'subscription'] as const;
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
  const { formatDate } = useFormatDate();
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

  const remainingLabel =
    snapshot.daysLeft === null
      ? null
      : snapshot.daysLeft < 0
        ? t('subscription.expiredAgo', { days: Math.abs(snapshot.daysLeft) })
        : t('subscription.daysLeft', { days: snapshot.daysLeft });

  const expiresValue =
    isUnlimited && !data.expiresAt
      ? t('subscription.unlimited')
      : data.expiresAt
        ? formatDate(data.expiresAt)
        : '—';

  const remainingValue = isUnlimited
    ? t('subscription.unlimited')
    : remainingLabel ?? '—';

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
      <PageHeader
        title={data.companyName}
        description={t('companies.detail.pageDescription')}
        icon={Building2}
        action={
          <>
            <Button variant="outline" onClick={openCompanyEdit}>
              <Pencil size={16} />
              {t('common.actions.edit')}
            </Button>
            <Button variant="outline" onClick={() => navigate('/companies')}>
              <ArrowLeft size={16} />
              {t('common.actions.back')}
            </Button>
          </>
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

      <Card className="overflow-hidden shadow-(--shadow-card)">
        <div className="h-px bg-border/80" />
        <CardContent className="p-0">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/60 px-5 py-4">
            <div className="flex min-w-0 items-center gap-2.5">
              {overview?.profile.logoUrl ? (
                <CompanyLogo
                  logoUrl={overview.profile.logoUrl}
                  name={data.companyName}
                  alt={data.companyName}
                  className="size-10 rounded-lg border border-border/40"
                />
              ) : (
                <div className="flex size-10 items-center justify-center rounded-lg bg-muted/60 text-muted-foreground">
                  <Building2 className="size-4" />
                </div>
              )}
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  {t('companies.detail.profileTitle')}
                </p>
                <p className="truncate text-sm font-semibold">{data.companyName}</p>
              </div>
            </div>
            <StatusBadge status={snapshot.state} labels={subscriptionState} />
          </div>

          <div className="grid lg:grid-cols-[minmax(0,1fr)_240px] lg:divide-x lg:divide-border/60">
            <div className="p-5">
              <div className="grid gap-4 sm:grid-cols-2">
                <ProfileField
                  icon={User}
                  label={t('companies.createDialog.adminSection')}
                  tone={hasAdmin ? 'violet' : 'red'}
                >
                  {hasAdmin ? (
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold">
                        {data.primaryAdmin?.fullName?.trim()}
                      </span>
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-6 gap-1 px-1.5 text-[11px] text-muted-foreground"
                        onClick={() => setResetOpen(true)}
                      >
                        <KeyRound className="size-3" />
                        {t('companies.admin.resetAction')}
                      </Button>
                    </div>
                  ) : (
                    // Rahbarsiz korxonaga hech kim kira olmaydi — buni
                    // yashirmasdan, darhol tuzatish tugmasi bilan ko'rsatamiz.
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-medium text-red-600 dark:text-red-400">
                        {t('companies.admin.missing')}
                      </span>
                      <Button
                        size="sm"
                        className="h-6 gap-1 px-2 text-[11px]"
                        onClick={() => setAdminOpen(true)}
                      >
                        <UserPlus className="size-3" />
                        {t('companies.admin.createAction')}
                      </Button>
                    </div>
                  )}
                </ProfileField>
                <ProfileField
                  icon={Smartphone}
                  label={t('companies.fields.adminPhone')}
                  tone="violet"
                >
                  <PhoneLink value={data.primaryAdmin?.phone} />
                </ProfileField>
                <ProfileField
                  icon={Phone}
                  label={t('common.fields.phone')}
                  tone="blue"
                >
                  <PhoneLink value={data.phone} />
                </ProfileField>
                <ProfileField
                  icon={Headset}
                  label={t('companies.fields.customerPhone')}
                  tone="teal"
                >
                  <PhoneLink value={data.customerPhone} />
                </ProfileField>
                <ProfileField
                  icon={MapPin}
                  label={t('common.fields.address')}
                  tone="amber"
                >
                  {data.address?.trim() ? (
                    <span className="font-medium">{data.address.trim()}</span>
                  ) : (
                    <span className="text-muted-foreground">—</span>
                  )}
                </ProfileField>
                <ProfileField
                  icon={CalendarDays}
                  label={t('settings.company.registeredAt')}
                  tone="default"
                >
                  <span className="font-medium tabular-nums">
                    {formatDate(data.createdAt)}
                  </span>
                </ProfileField>
                <ProfileField
                  icon={History}
                  label={t('companies.overview.lastUpdated')}
                  tone="default"
                >
                  <span className="font-medium tabular-nums">
                    {overview?.profile.updatedAt
                      ? formatDate(overview.profile.updatedAt)
                      : '—'}
                  </span>
                </ProfileField>
              </div>
            </div>

            <div className="space-y-4 border-t border-border/60 bg-muted/15 p-5 lg:border-t-0">
              <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                {t('subscription.tab')}
              </p>

              <div className="space-y-3">
                <ProfileField
                  icon={Calendar}
                  label={t('subscription.fields.expiresAt')}
                  tone={isUnlimited ? 'teal' : 'blue'}
                >
                  <span className="font-medium tabular-nums">{expiresValue}</span>
                </ProfileField>

                {!isArchived && (
                  <ProfileField
                    icon={Clock}
                    label={t('companies.detail.remaining')}
                    tone={subscriptionRemainingTone(snapshot)}
                  >
                    <span
                      className={cn(
                        'font-medium tabular-nums',
                        snapshot.daysLeft !== null && snapshot.daysLeft < 0
                          ? 'text-red-600 dark:text-red-400'
                          : snapshot.severity === 'warning'
                            ? 'text-amber-700 dark:text-amber-400'
                            : undefined,
                      )}
                    >
                      {remainingValue}
                    </span>
                  </ProfileField>
                )}
              </div>

              {subscriptionNote && (
                <p className="rounded-lg border border-border/60 bg-background/80 px-3 py-2.5 text-xs leading-relaxed text-muted-foreground">
                  {subscriptionNote}
                </p>
              )}
            </div>
          </div>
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
          </TabsList>
        </div>

        <TabsContent value="overview" className="mt-6">
          {overviewLoading || !overview ? (
            <LoadingState />
          ) : (
            <CompanyOverviewTab overview={overview} />
          )}
        </TabsContent>

        <TabsContent value="subscription" className="mt-6">
          <CompanySubscriptionTab
            id={id}
            data={data}
            usage={overview?.usage}
            platformGraceDays={overview?.platformDefaults.graceDays}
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
