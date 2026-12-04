import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import {
  ArrowLeft,
  Building2,
  CalendarDays,
  CreditCard,
  Headset,
  LayoutDashboard,
  MapPin,
  Pencil,
  Phone,
  Settings,
  Sparkles,
  Star,
} from 'lucide-react';
import {
  CompanyLogo,
  ConfirmDialog,
  DetailFact,
  DetailHeader,
  DetailStatus,
  EmptyState,
  LoadingState,
  segmentTabsList,
  segmentTabsShell,
  segmentTabsTrigger,
} from '@/components/common';
import { FormDialog, FormInput } from '@/components/forms';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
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
import { useCompanySubscription } from '@/modules/subscription';
import { useCompanyEntitlements, usePlans } from '@/modules/entitlements';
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
import { CompanyOverviewTab } from './company-detail/CompanyOverviewTab';
import { CompanySubscriptionTab } from './company-detail/CompanySubscriptionTab';
import { CompanyEntitlementsTab } from './company-detail/CompanyEntitlementsTab';
import { PhoneLink } from './company-detail/shared';
import { CompanySummaryTab } from './company-detail/CompanySummaryTab';
import { CompanyActionsMenu } from './company-detail/CompanyActionsMenu';
import { CompanyAttention, type AttentionItem } from './company-detail/CompanyAttention';
import { ATTENTION_ICONS, alertIcon } from './company-detail/attention-icons';
import { subscriptionSummary } from './company-detail/subscription-summary';

const COMPANY_DETAIL_TABS = ['overview', 'subscription', 'entitlements', 'settings'] as const;
type CompanyDetailTab = (typeof COMPANY_DETAIL_TABS)[number];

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
  const { data: entitlements } = useCompanyEntitlements(id);
  const { data: plans } = usePlans();
  const updateCompany = useUpdateCompany(id);
  const createAdmin = useCreateCompanyAdmin(id);
  const resetAdmin = useResetCompanyAdminPassword(id);
  const disableFace = useDisableCompanyFaceLogin(id);
  const [faceOffOpen, setFaceOffOpen] = useState(false);
  const [timeOpen, setTimeOpen] = useState(false);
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

  const stateLabel = (state: string) => subscriptionState[state] ?? state;
  const summary = subscriptionSummary(
    data,
    overview?.usage,
    t,
    formatDate,
    stateLabel,
  );
  const planName = entitlements
    ? (plans?.find((p) => p.code === entitlements.plan)?.name ?? entitlements.plan)
    : null;
  const hasAdmin = Boolean(data.primaryAdmin?.fullName?.trim());
  const openSubscription = () => setTab('subscription');

  // «Diqqat»: server hisoblagan ogohlantirishlar + rahbarga oid ikkita
  // qutqarish holati. Har qatorda tuzatish yo'li bor.
  const attention: AttentionItem[] = [
    ...(!hasAdmin
      ? [
          {
            key: 'no-admin',
            severity: 'critical' as const,
            icon: ATTENTION_ICONS.noAdmin,
            title: t('companies.admin.missing'),
            description: t('companies.detail.attention.noAdminHint'),
            action: {
              label: t('companies.admin.createAction'),
              onClick: () => setAdminOpen(true),
            },
          },
        ]
      : []),
    ...(overview?.profile.faceLoginRequired
      ? [
          {
            // Yuzi kiritilmagan rahbar ichkaridan hech narsa qila olmaydi —
            // qutqarish faqat shu yerdan.
            key: 'face-login',
            severity: 'warning' as const,
            icon: ATTENTION_ICONS.faceLogin,
            title: t('companies.faceLogin.title'),
            description: t('companies.faceLogin.hint'),
            action: {
              label: t('companies.faceLogin.action'),
              onClick: () => setFaceOffOpen(true),
            },
          },
        ]
      : []),
    ...(overview?.alerts ?? []).map((alert) => ({
      key: alert.code,
      severity: alert.severity,
      icon: alertIcon(alert.code),
      title: t(`companies.overview.alerts.${alert.code}.title`),
      description: t(`companies.overview.alerts.${alert.code}.description`),
      // Obuna va arxiv amallari «Obuna va to'lovlar»da; bot va telefoniyani
      // rahbar o'zi tuzatadi — tugma yo'q.
      action:
        alert.code.startsWith('subscription_') || alert.code.startsWith('archive_')
          ? tab === 'subscription'
            ? undefined
            : { label: t('companies.detail.attention.openSubscription'), onClick: openSubscription }
          : undefined,
    })),
  ];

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
      {/* Sarlavha — kim va qanday holatda. Boshqa tafsilot sahifalari bilan
          bir andoza (`DetailHeader`). Ilgari nom sarlavhada, keyin yana katta
          kartada logo va telefonlar bilan takrorlanardi. */}
      <DetailHeader
        back={{ to: '/companies', label: t('nav.companies') }}
        title={data.companyName}
        media={
          overview?.profile.logoUrl ? (
            <CompanyLogo
              logoUrl={overview.profile.logoUrl}
              name={data.companyName}
              alt={data.companyName}
              className="size-full rounded-none"
              fallbackClassName="text-2xl"
            />
          ) : undefined
        }
        icon={Building2}
        badges={
          <>
            <DetailStatus tone={summary.tone === 'info' ? 'success' : summary.tone}>
              {stateLabel(data.snapshot.state)}
            </DetailStatus>
            {overview?.usage.isDemo && <Badge variant="muted">{t('companies.demo.badge')}</Badge>}
          </>
        }
        facts={
          <>
            {planName && (
              <DetailFact icon={Star}>
                {t('companies.detail.summary.planFact', { name: planName })}
              </DetailFact>
            )}
            {data.phone?.trim() && (
              <DetailFact icon={Phone}>
                <PhoneLink value={data.phone} />
              </DetailFact>
            )}
            {data.customerPhone?.trim() && (
              <DetailFact icon={Headset}>
                <PhoneLink value={data.customerPhone} />
              </DetailFact>
            )}
            {data.address?.trim() && <DetailFact icon={MapPin}>{data.address.trim()}</DetailFact>}
            <DetailFact icon={CalendarDays}>
              {t('settings.company.registeredAt')}: {formatDate(data.createdAt)}
            </DetailFact>
          </>
        }
        actions={
          <>
            <Button variant="outline" onClick={openCompanyEdit}>
              <Pencil size={16} />
              {t('common.actions.edit')}
            </Button>
            <CompanyActionsMenu
              id={id}
              data={data}
              usage={overview?.usage}
              onNeedDate={() => {
                setTimeOpen(true);
                setTab('subscription');
              }}
            />
          </>
        }
      />

      <CompanyAttention items={attention} />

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

        <TabsContent value="overview" className="mt-6">
          {overviewLoading || !overview ? (
            <LoadingState kind="data" />
          ) : (
            <CompanySummaryTab
              data={data}
              overview={overview}
              planName={planName}
              summary={summary}
              onOpenSubscription={openSubscription}
              onResetAdmin={() => setResetOpen(true)}
              onCreateAdmin={() => setAdminOpen(true)}
            />
          )}
        </TabsContent>

        <TabsContent value="settings" className="mt-6">
          {overviewLoading || !overview ? (
            <LoadingState kind="data" />
          ) : (
            <CompanyOverviewTab overview={overview} />
          )}
        </TabsContent>

        <TabsContent value="subscription" className="mt-6">
          <CompanySubscriptionTab
            id={id}
            data={data}
            platformGraceDays={overview?.platformDefaults.graceDays}
            planCode={entitlements?.plan ?? null}
            plans={plans}
            timeOpen={timeOpen}
            onTimeOpenChange={setTimeOpen}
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
