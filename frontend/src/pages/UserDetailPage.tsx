import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import {
  ArrowLeft,
  Ban,
  Briefcase,
  Calendar,
  CircleCheck,
  Hash,
  IdCard,
  MoreHorizontal,
  Pencil,
  Phone,
  PhoneCall,
  Send,
  Shield,
  Trash2,
  User,
  UserCog,
  Wallet,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import {
  updateUserSchema,
  useUser,
  useUpdateUser,
  useDeleteUser,
  useToggleUserActive,
  formatPresenceLabel,
  type UpdateUserFormData,
  type UserItem,
} from "@/modules/users";
import { useTelephonyEnabled } from "@/modules/companies";
import { FormDialog, FormInput, FormSelect } from "@/components/forms";
import {
  PageHeader,
  LoadingState,
  ErrorAlert,
  ConfirmDialog,
  UserAvatar,
  PresenceDot,
  TelegramLinkCell,
  ListLoadingState,
  segmentTabsShell,
  segmentTabsList,
  segmentTabsTrigger,
} from "@/components/common";
import { CompensationPlanDialog } from "@/components/payroll/CompensationPlanDialog";
import { CompensationPlanCard } from "@/pages/me/CompensationPlanCard";
import { useCompensationPlan } from "@/modules/payroll";
import { MetricCard } from "@/pages/dashboard/_components";
import { useUrlTabs } from "@/hooks/useUrlTabs";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useAuthStore } from "@/stores/auth-store";
import { getErrorMessage } from "@/lib/app-toast";
import { formatPhoneOrDash } from "@/lib/phone";
import { roleToneClass } from "@/lib/role-tone";
import { cn, formatMoney } from "@/lib/utils";
import { useTranslation, useFormatDate } from "@/i18n";
import { useLabels } from "@/i18n/useLabels";

const BASE_TABS = ["profile", "pay"] as const;
const ALL_TABS = ["profile", "pay", "telephony"] as const;
type UserTab = (typeof ALL_TABS)[number];
/** Ish haqi alohida forma emas — faqat kompensatsiya rejasi. */
type EditScope = "profile" | "telephony";

function userToFormValues(user: UserItem): UpdateUserFormData {
  return {
    fullName: user.fullName,
    phone: user.phone,
    password: "",
    role: user.role as UpdateUserFormData["role"],
    isActive: user.isActive ? "true" : "false",
    monthlySalary:
      user.monthlySalary && Number(user.monthlySalary) > 0
        ? String(Number(user.monthlySalary))
        : "",
    telephonyExtension: user.telephonyExtension ?? "",
  };
}

function SectionIcon({
  icon: Icon,
  tone = "primary",
}: {
  icon: LucideIcon;
  tone?: "primary" | "emerald" | "sky" | "amber" | "violet";
}) {
  const toneClass = {
    primary: "bg-primary/10 text-primary ring-primary/10",
    emerald:
      "bg-emerald-100 text-emerald-700 ring-emerald-200/60 dark:bg-emerald-950/40 dark:text-emerald-400 dark:ring-emerald-900/40",
    sky: "bg-sky-100 text-sky-700 ring-sky-200/60 dark:bg-sky-950/40 dark:text-sky-400 dark:ring-sky-900/40",
    amber:
      "bg-amber-100 text-amber-700 ring-amber-200/60 dark:bg-amber-950/40 dark:text-amber-400 dark:ring-amber-900/40",
    violet:
      "bg-violet-100 text-violet-700 ring-violet-200/60 dark:bg-violet-950/40 dark:text-violet-400 dark:ring-violet-900/40",
  }[tone];

  return (
    <div
      className={cn(
        "flex size-8 shrink-0 items-center justify-center rounded-lg ring-1",
        toneClass,
      )}
    >
      <Icon className="size-4" />
    </div>
  );
}

function InfoRow({
  icon: Icon,
  label,
  value,
}: {
  icon: LucideIcon;
  label: string;
  value: ReactNode;
}) {
  return (
    <div className="flex items-start gap-3 px-1 py-3 sm:px-2">
      <div className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg bg-muted/60 text-muted-foreground">
        <Icon className="size-3.5" />
      </div>
      <div className="min-w-0 flex-1 space-y-0.5">
        <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
          {label}
        </p>
        <div className="text-sm font-medium leading-snug text-foreground">
          {value}
        </div>
      </div>
    </div>
  );
}

function MetricValue({
  children,
  muted,
}: {
  children: ReactNode;
  muted?: boolean;
}) {
  return (
    <span
      className={cn(
        "text-[15px] font-semibold leading-snug tracking-tight",
        muted ? "text-muted-foreground" : "text-foreground",
      )}
    >
      {children}
    </span>
  );
}

export function UserDetailPage() {
  const { t } = useTranslation();
  const { formatDateTime } = useFormatDate();
  const { roles, creatableRoleOptions } = useLabels();
  const navigate = useNavigate();
  const { id } = useParams<{ id: string }>();
  const currentUser = useAuthStore((s) => s.user);
  const telephonyEnabled = useTelephonyEnabled();
  const { data: user, isLoading, error } = useUser(id);
  const { data: plan, isLoading: planLoading } = useCompensationPlan(id);
  const updateUser = useUpdateUser(id ?? "");
  const deleteUser = useDeleteUser();
  const toggleActive = useToggleUserActive();

  const allowedTabs = useMemo(
    () => (telephonyEnabled ? ALL_TABS : BASE_TABS),
    [telephonyEnabled],
  );
  const [tab, setTab] = useUrlTabs("tab", allowedTabs, "profile");

  const [editScope, setEditScope] = useState<EditScope | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [blockOpen, setBlockOpen] = useState(false);
  const [planOpen, setPlanOpen] = useState(false);

  const form = useForm<UpdateUserFormData>({
    resolver: zodResolver(updateUserSchema),
    defaultValues: {
      fullName: "",
      phone: "",
      password: "",
      role: "operator",
      isActive: "true",
      monthlySalary: "",
      telephonyExtension: "",
    },
  });

  useEffect(() => {
    if (user && !editScope) form.reset(userToFormValues(user));
  }, [user, form, editScope]);

  const openEdit = (scope: EditScope) => {
    if (!user) return;
    form.reset(userToFormValues(user));
    setEditScope(scope);
  };

  const handleSave = async (data: UpdateUserFormData) => {
    await updateUser.mutateAsync({
      ...data,
      includeTelephonyExtension: telephonyEnabled,
    });
    setEditScope(null);
  };

  const handleDelete = async () => {
    if (!id) return;
    await deleteUser.mutateAsync(id);
    navigate("/users");
  };

  const handleToggleActive = async () => {
    if (!user) return;
    await toggleActive.mutateAsync({
      id: user.id,
      isActive: !user.isActive,
    });
    setBlockOpen(false);
  };

  const editTitle =
    editScope === "telephony"
      ? t("users.tabs.telephony")
      : t("users.edit.title");
  const editDescription =
    editScope === "telephony"
      ? t("users.tabs.telephonyHint")
      : t("users.edit.description");

  if (isLoading) return <LoadingState />;

  if (error || !user) {
    return (
      <div className="space-y-4">
        <ErrorAlert
          message={getErrorMessage(error) ?? t("users.empty.title")}
        />
        <Button variant="outline" asChild>
          <Link to="/users">
            <ArrowLeft size={16} />
            {t("common.actions.back")}
          </Link>
        </Button>
      </div>
    );
  }

  const isSelf = user.id === currentUser?.id;
  const resolved = plan?.resolved;
  const workOnly = resolved?.wageType === "none";
  const roleLabel = roles[user.role] ?? user.role;

  let payValue: ReactNode;
  let paySub: string;
  let payTone: "teal" | "default" | "violet" = "default";
  if (!plan) {
    payValue = <MetricValue muted>—</MetricValue>;
    paySub = t("users.detail.payUnsetSub");
  } else if (workOnly) {
    payValue = (
      <MetricValue muted>{t("myPay.planBaseNoneValue")}</MetricValue>
    );
    paySub = t("users.detail.payWorkOnlySub");
    payTone = "violet";
  } else if (resolved?.wageType === "daily") {
    if (resolved.dailyRate > 0) {
      payValue = (
        <MetricValue>
          <span className="tabular-nums">{formatMoney(resolved.dailyRate)}</span>
        </MetricValue>
      );
      paySub = t("users.detail.payDailySub");
      payTone = "teal";
    } else {
      payValue = <MetricValue muted>—</MetricValue>;
      paySub = t("users.detail.payUnsetSub");
    }
  } else if (resolved && resolved.baseMonthly > 0) {
    payValue = (
      <MetricValue>
        <span className="tabular-nums">{formatMoney(resolved.baseMonthly)}</span>
      </MetricValue>
    );
    paySub = t("users.detail.payMonthlySub");
    payTone = "teal";
  } else {
    payValue = <MetricValue muted>—</MetricValue>;
    paySub = t("users.detail.payUnsetSub");
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title={user.fullName}
        description={t("users.detail.description")}
        icon={UserCog}
        action={
          <div className="flex flex-wrap items-center gap-2">
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" className="gap-2">
                  <MoreHorizontal className="size-4" />
                  {t("common.fields.actions")}
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                <DropdownMenuItem
                  onClick={() => {
                    setTab("profile");
                    openEdit("profile");
                  }}
                >
                  <Pencil className="size-4" />
                  {t("common.actions.edit")}
                </DropdownMenuItem>
                <DropdownMenuItem
                  onClick={() => {
                    setTab("pay");
                    setPlanOpen(true);
                  }}
                >
                  <Wallet className="size-4" />
                  {t("compensationPlan.open")}
                </DropdownMenuItem>
                {!isSelf ? (
                  <DropdownMenuItem onClick={() => setBlockOpen(true)}>
                    {user.isActive ? (
                      <Ban className="size-4" />
                    ) : (
                      <CircleCheck className="size-4" />
                    )}
                    {user.isActive
                      ? t("users.block.block")
                      : t("users.block.activate")}
                  </DropdownMenuItem>
                ) : null}
                {!isSelf ? (
                  <>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem
                      className="text-destructive focus:text-destructive"
                      onClick={() => setDeleteOpen(true)}
                    >
                      <Trash2 className="size-4" />
                      {t("common.actions.delete")}
                    </DropdownMenuItem>
                  </>
                ) : null}
              </DropdownMenuContent>
            </DropdownMenu>
            <Button variant="outline" asChild>
              <Link to="/users">
                <ArrowLeft size={16} />
                {t("common.actions.back")}
              </Link>
            </Button>
          </div>
        }
      />

      {/* Shaxs — faqat kimligi va aloqa; rol/hisob/maosh metrikalarda */}
      <Card className="shadow-(--shadow-card)">
        <CardContent className="flex flex-wrap items-center gap-3.5 p-3.5 sm:gap-4 sm:p-4">
          <div className="relative shrink-0">
            <UserAvatar
              avatarUrl={user.avatarUrl}
              fullName={user.fullName}
              className="size-11"
              fallbackClassName="bg-primary/10 text-sm font-semibold text-primary"
              previewable
              previewLabel={t("common.actions.viewImage")}
            />
            <PresenceDot online={user.isOnline} />
          </div>

          <div className="min-w-0 flex-1 space-y-1.5">
            <h2 className="truncate text-base font-semibold tracking-tight text-foreground">
              {user.fullName}
            </h2>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
              <a
                href={`tel:${user.phone}`}
                className="inline-flex items-center gap-1.5 transition-colors hover:text-foreground"
              >
                <Phone className="size-3.5 text-primary" />
                <span className="font-medium text-foreground/90">
                  {formatPhoneOrDash(user.phone)}
                </span>
              </a>
              <span className="hidden h-3 w-px bg-border sm:block" aria-hidden />
              <span className="inline-flex items-center gap-1.5">
                <Send className="size-3.5 text-sky-600" />
                <TelegramLinkCell
                  linked={Boolean(user.telegramChatId)}
                  username={user.telegramUsername}
                />
              </span>
              {telephonyEnabled && user.telephonyExtension ? (
                <>
                  <span
                    className="hidden h-3 w-px bg-border sm:block"
                    aria-hidden
                  />
                  <span className="inline-flex items-center gap-1.5 tabular-nums">
                    <Hash className="size-3.5 text-sky-600" />
                    {t("telephonyCalls.table.extension", {
                      n: user.telephonyExtension,
                    })}
                  </span>
                </>
              ) : null}
            </div>
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard
          icon={Briefcase}
          label={t("common.fields.role")}
          value={<MetricValue>{roleLabel}</MetricValue>}
          sub={t("users.detail.roleSub")}
          tone="violet"
          className="shadow-(--shadow-card)"
        />
        <MetricCard
          icon={Shield}
          label={t("users.accountStatus.column")}
          value={
            <MetricValue muted={!user.isActive}>
              {user.isActive
                ? t("users.accountStatus.open")
                : t("users.accountStatus.blocked")}
            </MetricValue>
          }
          sub={
            user.isActive
              ? t("users.detail.accountOpenSub")
              : t("users.detail.accountBlockedSub")
          }
          tone={user.isActive ? "green" : "red"}
          className="shadow-(--shadow-card)"
        />
        <MetricCard
          icon={Wallet}
          label={t("users.fields.basePay")}
          value={payValue}
          sub={paySub}
          tone={payTone}
          onClick={() => setTab("pay")}
          className="shadow-(--shadow-card)"
        />
        <MetricCard
          icon={CircleCheck}
          label={t("users.presence.column")}
          value={
            <MetricValue muted={!user.isOnline}>
              {user.isOnline
                ? t("users.presence.online")
                : t("users.presence.offline")}
            </MetricValue>
          }
          sub={
            user.isOnline
              ? t("users.detail.onlineSub")
              : formatPresenceLabel(user, t, formatDateTime)
          }
          tone={user.isOnline ? "green" : "default"}
          className="shadow-(--shadow-card)"
        />
      </div>

      {!user.isActive ? (
        <Alert variant="destructive">
          <Ban className="size-4" />
          <AlertDescription>{t("users.detail.blockedBanner")}</AlertDescription>
        </Alert>
      ) : null}

      <Tabs value={tab} onValueChange={(v) => setTab(v as UserTab)}>
        <div className={segmentTabsShell}>
          <TabsList className={segmentTabsList}>
            <TabsTrigger value="profile" className={segmentTabsTrigger}>
              <IdCard className="size-4" />
              {t("users.tabs.profile")}
            </TabsTrigger>
            <TabsTrigger value="pay" className={segmentTabsTrigger}>
              <Wallet className="size-4" />
              {t("users.tabs.pay")}
            </TabsTrigger>
            {telephonyEnabled ? (
              <TabsTrigger value="telephony" className={segmentTabsTrigger}>
                <PhoneCall className="size-4" />
                {t("users.tabs.telephony")}
              </TabsTrigger>
            ) : null}
          </TabsList>
        </div>

        <TabsContent value="profile" className="mt-4">
          <Card className="shadow-(--shadow-card)">
            <CardHeader className="flex flex-row items-start justify-between gap-3 space-y-0 pb-2">
              <div className="flex items-start gap-3">
                <SectionIcon icon={IdCard} tone="primary" />
                <div>
                  <CardTitle>{t("users.detail.profileCardTitle")}</CardTitle>
                  <CardDescription>
                    {t("users.tabs.profileHint")}
                  </CardDescription>
                </div>
              </div>
              <Button
                variant="outline"
                size="sm"
                onClick={() => openEdit("profile")}
              >
                <Pencil className="size-4" />
                {t("common.actions.edit")}
              </Button>
            </CardHeader>
            <CardContent className="grid divide-y divide-border/50 sm:grid-cols-2 sm:divide-y-0 sm:gap-x-6">
              <InfoRow
                icon={User}
                label={t("common.fields.fullName")}
                value={user.fullName}
              />
              <InfoRow
                icon={Phone}
                label={t("common.fields.phone")}
                value={
                  <a
                    href={`tel:${user.phone}`}
                    className="hover:text-primary hover:underline"
                  >
                    {formatPhoneOrDash(user.phone)}
                  </a>
                }
              />
              <InfoRow
                icon={Briefcase}
                label={t("common.fields.role")}
                value={
                  <span
                    className={cn(
                      "inline-flex rounded-full px-2 py-0.5 text-xs font-medium",
                      roleToneClass(user.role),
                    )}
                  >
                    {roleLabel}
                  </span>
                }
              />
              <InfoRow
                icon={Shield}
                label={t("users.accountStatus.column")}
                value={
                  <Badge variant={user.isActive ? "success" : "danger"}>
                    {user.isActive
                      ? t("users.accountStatus.open")
                      : t("users.accountStatus.blocked")}
                  </Badge>
                }
              />
              <InfoRow
                icon={Calendar}
                label={t("common.fields.createdAt")}
                value={formatDateTime(user.createdAt)}
              />
              <InfoRow
                icon={Send}
                label={t("common.fields.telegram")}
                value={
                  <TelegramLinkCell
                    linked={Boolean(user.telegramChatId)}
                    username={user.telegramUsername}
                  />
                }
              />
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="pay" className="mt-4 space-y-4">
          {planLoading ? (
            <ListLoadingState rows={1} variant="cards" />
          ) : (
            <CompensationPlanCard
              plan={plan}
              roleLabel={roleLabel}
              title={t("users.tabs.pay")}
              hint={t("users.tabs.payHint")}
              className="shadow-(--shadow-card)"
              actions={
                <div className="flex flex-wrap gap-2">
                  <Button variant="outline" size="sm" asChild>
                    <Link to={`/payroll/accounts/${user.id}`}>
                      <IdCard className="size-4" />
                      {t("users.tabs.openAccount")}
                    </Link>
                  </Button>
                  <Button size="sm" onClick={() => setPlanOpen(true)}>
                    <Briefcase className="size-4" />
                    {t("compensationPlan.edit")}
                  </Button>
                </div>
              }
            />
          )}
        </TabsContent>

        {telephonyEnabled ? (
          <TabsContent value="telephony" className="mt-4">
            <Card className="shadow-(--shadow-card)">
              <CardHeader className="flex flex-row items-start justify-between gap-3 space-y-0">
                <div className="flex items-start gap-3">
                  <SectionIcon icon={PhoneCall} tone="sky" />
                  <div>
                    <CardTitle>{t("users.tabs.telephony")}</CardTitle>
                    <CardDescription>
                      {t("users.tabs.telephonyHint")}
                    </CardDescription>
                  </div>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => openEdit("telephony")}
                >
                  <Pencil className="size-4" />
                  {t("common.actions.edit")}
                </Button>
              </CardHeader>
              <CardContent>
                <InfoRow
                  icon={Hash}
                  label={t("users.fields.telephonyExtension")}
                  value={
                    user.telephonyExtension || t("common.empty.notProvided")
                  }
                />
              </CardContent>
            </Card>
          </TabsContent>
        ) : null}
      </Tabs>

      <FormDialog
        open={editScope !== null}
        onOpenChange={(open) => {
          if (!open) setEditScope(null);
        }}
        title={editTitle}
        description={editDescription}
        form={form}
        onSubmit={handleSave}
        isSubmitting={updateUser.isPending}
        submitLabel={t("common.actions.save")}
        loadingLabel={t("common.actions.saving")}
      >
        {editScope === "profile" ? (
          <>
            <FormInput<UpdateUserFormData>
              name="fullName"
              label={t("common.fields.fullNameLong")}
            />
            <FormInput<UpdateUserFormData>
              name="phone"
              label={t("common.fields.phone")}
              phone
            />
            <FormInput<UpdateUserFormData>
              name="password"
              label={t("common.fields.password")}
              type="password"
              hint={t("users.edit.passwordHint")}
            />
            <FormSelect<UpdateUserFormData>
              name="role"
              label={t("common.fields.role")}
              options={creatableRoleOptions}
            />
          </>
        ) : null}
        {editScope === "telephony" ? (
          <FormInput<UpdateUserFormData>
            name="telephonyExtension"
            label={t("users.fields.telephonyExtension")}
            placeholder="101"
            hint={t("users.fields.telephonyExtensionHint")}
          />
        ) : null}
      </FormDialog>

      <ConfirmDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        title={t("users.delete.title")}
        description={t("users.delete.description", { name: user.fullName })}
        onConfirm={handleDelete}
        isLoading={deleteUser.isPending}
      />

      <ConfirmDialog
        open={blockOpen}
        onOpenChange={setBlockOpen}
        title={
          user.isActive
            ? t("users.block.blockTitle")
            : t("users.block.activateTitle")
        }
        description={
          user.isActive
            ? t("users.block.blockDescription", { name: user.fullName })
            : t("users.block.activateDescription", { name: user.fullName })
        }
        confirmLabel={
          user.isActive ? t("users.block.block") : t("users.block.activate")
        }
        confirmVariant={user.isActive ? "destructive" : "default"}
        onConfirm={handleToggleActive}
        isLoading={toggleActive.isPending}
      />

      <CompensationPlanDialog
        workerId={planOpen ? user.id : null}
        workerName={user.fullName}
        open={planOpen}
        onOpenChange={setPlanOpen}
      />
    </div>
  );
}
