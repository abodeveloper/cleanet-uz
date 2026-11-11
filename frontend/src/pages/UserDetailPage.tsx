import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import {
  ArrowLeft,
  CalendarCheck2,
  Ban,
  Briefcase,
  Calendar,
  ChartColumn,
  CircleCheck,
  Hash,
  IdCard,
  LogOut,
  MoreHorizontal,
  Pencil,
  Phone,
  PhoneCall,
  Send,
  Shield,
  Trash2,
  User,
  UserCog,
  UserPlus,
  Wallet,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import {
  updateUserSchema,
  useUser,
  useUpdateUser,
  useDeleteUser,
  useToggleUserActive,
  useEmployment,
  currentPeriod,
  lastEndedPeriod,
  formatPresenceLabel,
  hasNeverSignedIn,
  type UpdateUserFormData,
  type UserItem,
} from "@/modules/users";
import { useAttendanceEnabled, useTelephonyEnabled } from "@/modules/companies";
import { FormDialog, FormInput, FormSelect } from "@/components/forms";
import {
  PageHeader,
  LoadingState,
  ErrorAlert,
  ConfirmDialog,
  UserAvatar,
  PresenceDot,
  TelegramLinkCell,
  segmentTabsShell,
  segmentTabsList,
  segmentTabsTrigger,
} from "@/components/common";
import { CompensationPlanDialog } from "@/components/payroll/CompensationPlanDialog";
import { PayStructureBadge } from "@/components/payroll/PayStructureBadge";
import {
  EmploymentCard,
  type EmploymentAction,
} from "@/components/users/EmploymentCard";
import {
  isPayrollStaff,
  resolvePayStructure,
  useCompensationPlan,
} from "@/modules/payroll";
import { MetricCard } from "@/pages/dashboard/_components";
import { useUrlTabs } from "@/hooks/useUrlTabs";
import { EmployeeAccountPanel } from "@/components/payroll/EmployeeAccountPanel";
import { UserAttendancePanel } from "@/components/attendance/UserAttendancePanel";
import { UserFaceCard } from "@/components/users/UserFaceCard";
import { ActiveSessionsCard } from "@/components/users/ActiveSessionsCard";
import { WorkerResultsPanel } from "@/components/reports/WorkerResultsPanel";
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

/**
 * Xodim kartasi — bitta xodim = bitta sahifa. Tablar xodimning O'Z menyusini
 * takrorlaydi: «Hisob» = uning «Hisobim» sahifasi, «Natijalar» =
 * «Natijalarim». Ilgari rahbar bitta xodim uchun uch sahifa orasida sakrardi
 * (bu yer, «Xodim hisoblari → xodim», «Hisobotlar → Xodimlar → xodim»),
 * tarif ikki joyda, pul ikki joyda turardi; eski manzillar shu tablarga
 * yo'naltiriladi. Tab ROLGA qarab: kassir hisob va natijani, menejer faqat
 * natijani ko'radi (`/users` ro'yxati esa faqat rahbarda).
 */
const ALL_TABS = ["profile", "account", "results", "attendance", "telephony"] as const;
type UserTab = (typeof ALL_TABS)[number];
/** Eski `?tab=` qiymatlari (xatcho'p, bildirishnoma). */
const TAB_ALIASES: Record<string, UserTab> = { pay: "account", activity: "results" };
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
        <div className="text-sm font-medium leading-snug wrap-break-word text-foreground">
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
  const { formatDateTime, formatDateAbsolute } = useFormatDate();
  const { roles, creatableRoleOptions } = useLabels();
  const navigate = useNavigate();
  const { id } = useParams<{ id: string }>();
  const currentUser = useAuthStore((s) => s.user);
  const telephonyEnabled = useTelephonyEnabled();
  const attendanceEnabled = useAttendanceEnabled();
  const { data: user, isLoading, error } = useUser(id);
  const role = currentUser?.role;
  const isAdmin = role === "company_admin";
  // Pulni rahbar va kassir ko'radi; menejer — faqat ish natijasini.
  const viewerSeesPay = isAdmin || role === "cashier";
  // Korxona rahbariga ish haqi hisoblanmaydi (`isPayrollStaff`) — uning
  // sahifasida maosh tabi, kartasi va reja oynasi yo'q.
  const subjectIsStaff = user ? isPayrollStaff(user.role) : true;
  const canSeePay = viewerSeesPay && subjectIsStaff;
  const { data: plan } = useCompensationPlan(canSeePay ? id : undefined);
  const updateUser = useUpdateUser(id ?? "");
  const deleteUser = useDeleteUser();
  const toggleActive = useToggleUserActive();

  const allowedTabs = useMemo(
    () =>
      ALL_TABS.filter((tb) =>
        tb === "profile"
          ? isAdmin
          : tb === "results"
            ? // Rahbar — egasi: ish natijasi va ish kunlari unga yuritilmaydi.
              // Boshqa rol uning sahifasiga kirsa bo'sh qolmasin.
              subjectIsStaff || !isAdmin
          : tb === "account"
            ? canSeePay
            : tb === "telephony"
              ? isAdmin && telephonyEnabled
              : tb === "attendance"
                ? // Davomatni rahbar va menejer boshqaradi (`canManageAttendance`);
                  // rahbardan davomat so'ralmaydi (`isAttendanceTracked`).
                  (isAdmin || role === "manager") &&
                  attendanceEnabled &&
                  subjectIsStaff
                : true,
      ),
    [isAdmin, canSeePay, telephonyEnabled, role, attendanceEnabled, subjectIsStaff],
  );
  const [tab, setTab] = useUrlTabs(
    "tab",
    allowedTabs,
    isAdmin ? "profile" : canSeePay ? "account" : "results",
    TAB_ALIASES,
  );
  // «Orqaga» — kim qayerdan kelgan bo'lsa o'sha ro'yxatga.
  const backTo = isAdmin ? "/users" : viewerSeesPay ? "/payroll/accounts" : "/reports/workforce";

  const [editScope, setEditScope] = useState<EditScope | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [blockOpen, setBlockOpen] = useState(false);
  const [planOpen, setPlanOpen] = useState(false);
  const [employmentAction, setEmploymentAction] =
    useState<EmploymentAction | null>(null);
  const employment = useEmployment(isAdmin ? id : undefined);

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
          <Link to={backTo}>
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
  const workRatesOn =
    (resolved?.workRatesEnabled ?? plan?.workRatesEnabled) !== false;
  const baseOnly = Boolean(plan) && !workOnly && !workRatesOn;
  const roleLabel = roles[user.role] ?? user.role;
  // Tizim yaratgan nol stavkali reja — rahbar hali saqlamagan, xodim
  // ishga qo'yilmaydi (backend `company-readiness.ts`; rahbardan talab yo'q).
  const planMissing =
    Boolean(plan) && !plan?.configuredAt && user.role !== "company_admin";
  const payStructure = resolvePayStructure(
    plan && !planMissing
      ? {
          wageType: resolved?.wageType ?? plan.wageType,
          workRatesEnabled: workRatesOn,
        }
      : null,
  );

  let payAmountSub: string;
  let payTone: "teal" | "default" | "violet" | "amber" | "blue" = "default";
  if (!plan) {
    payAmountSub = t("users.detail.payOpenToSet");
  } else if (planMissing) {
    payAmountSub = t("users.detail.payPlanMissingSub");
    payTone = "amber";
  } else if (workOnly) {
    payAmountSub = t("users.detail.payWorkOnlySub");
    payTone = "amber";
  } else if (resolved?.wageType === "daily" || resolved?.wageType === "daily_fixed") {
    if (resolved.dailyRate > 0) {
      payAmountSub = `${formatMoney(resolved.dailyRate)} · ${t(
        resolved.wageType === "daily_fixed"
          ? "users.detail.payDailyFixedSub"
          : "users.detail.payDailySub",
      )}`;
      payTone = baseOnly ? "blue" : "teal";
    } else {
      payAmountSub = t("users.detail.payAmountUnset");
      payTone = baseOnly ? "blue" : "teal";
    }
  } else if (resolved && resolved.baseMonthly > 0) {
    payAmountSub = `${formatMoney(resolved.baseMonthly)} · ${t("users.detail.payMonthlySub")}`;
    payTone = baseOnly ? "blue" : "teal";
  } else if (baseOnly) {
    payAmountSub = t("users.detail.payAmountUnset");
    payTone = "blue";
  } else {
    payAmountSub = t("users.detail.payAmountUnset");
    payTone = "teal";
  }

  return (
    <div className="min-w-0 space-y-4 sm:space-y-5">
      <PageHeader
        title={user.fullName}
        description={
          subjectIsStaff
            ? t("users.detail.description")
            : t("users.detail.ownerDescription")
        }
        icon={UserCog}
        action={
          <div className="contents sm:flex sm:flex-wrap sm:items-center sm:gap-2">
            {isAdmin ? (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" className="w-full gap-2 sm:w-auto">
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
                {canSeePay ? (
                  <DropdownMenuItem
                    onClick={() => {
                      setTab("account");
                      setPlanOpen(true);
                    }}
                  >
                    <Wallet className="size-4" />
                    {t("compensationPlan.open")}
                  </DropdownMenuItem>
                ) : null}
                {!isSelf && subjectIsStaff && employment.data ? (
                  // Ishdan bo'shatish — oylikni to'xtatadi va bloklaydi;
                  // bloklash esa faqat kirishni yopadi (quyida alohida).
                  <DropdownMenuItem
                    onClick={() => {
                      setTab("profile");
                      setEmploymentAction(
                        currentPeriod(employment.data) ? "terminate" : "rehire",
                      );
                    }}
                  >
                    {currentPeriod(employment.data) ? (
                      <LogOut className="size-4" />
                    ) : (
                      <UserPlus className="size-4" />
                    )}
                    {currentPeriod(employment.data)
                      ? t("users.employment.terminate")
                      : t("users.employment.rehire")}
                  </DropdownMenuItem>
                ) : null}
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
            ) : null}
            <Button variant="outline" className="w-full gap-2 sm:w-auto" asChild>
              <Link to={backTo}>
                <ArrowLeft size={16} />
                {t("common.actions.back")}
              </Link>
            </Button>
          </div>
        }
      />

      {/* Shaxs — faqat kimligi va aloqa; rol/hisob/maosh metrikalarda */}
      <Card className="overflow-hidden shadow-(--shadow-card)">
        <CardContent className="flex flex-col gap-3 p-3.5 sm:flex-row sm:items-center sm:gap-4 sm:p-4">
          <div className="flex min-w-0 items-center gap-3">
            <div className="relative shrink-0">
              <UserAvatar
                avatarUrl={user.avatarUrl}
                fullName={user.fullName}
                className="size-12 sm:size-11"
                fallbackClassName="bg-primary/10 text-sm font-semibold text-primary"
                previewable
                previewLabel={t("common.actions.viewImage")}
              />
              <PresenceDot online={user.isOnline} />
            </div>
            <div className="min-w-0 flex-1 sm:hidden">
              <h2 className="truncate text-base font-semibold tracking-tight text-foreground">
                {user.fullName}
              </h2>
            </div>
          </div>

          <div className="min-w-0 flex-1 space-y-1.5">
            <h2 className="hidden truncate text-base font-semibold tracking-tight text-foreground sm:block">
              {user.fullName}
            </h2>
            <div className="flex flex-col gap-1.5 text-sm text-muted-foreground sm:flex-row sm:flex-wrap sm:items-center sm:gap-x-3 sm:gap-y-1">
              <a
                href={`tel:${user.phone}`}
                className="inline-flex min-w-0 items-center gap-1.5 transition-colors hover:text-foreground"
              >
                <Phone className="size-3.5 shrink-0 text-primary" />
                <span className="truncate font-medium text-foreground/90">
                  {formatPhoneOrDash(user.phone)}
                </span>
              </a>
              <span className="hidden h-3 w-px bg-border sm:block" aria-hidden />
              <span className="inline-flex min-w-0 items-center gap-1.5">
                <Send className="size-3.5 shrink-0 text-sky-600" />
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
                    <Hash className="size-3.5 shrink-0 text-sky-600" />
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

      <div
        className={cn(
          "grid grid-cols-1 gap-3 min-[480px]:grid-cols-2",
          canSeePay ? "xl:grid-cols-4" : "xl:grid-cols-3",
        )}
      >
        <MetricCard
          icon={Briefcase}
          label={t("common.fields.role")}
          value={<MetricValue>{roleLabel}</MetricValue>}
          sub={t("users.detail.roleSub")}
          hint={t("users.detail.roleHint")}
          tone="violet"
          className="min-w-0 shadow-(--shadow-card)"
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
          hint={t("users.detail.accountHint")}
          tone={user.isActive ? "green" : "red"}
          className="min-w-0 shadow-(--shadow-card)"
        />
        {canSeePay ? (
        <MetricCard
          icon={Wallet}
          label={t("users.detail.payTypeLabel")}
          value={
            <PayStructureBadge
              structure={payStructure}
              missing={planMissing}
              size="sm"
              className="max-w-full"
            />
          }
          sub={payAmountSub}
          hint={t("users.detail.payTypeHint")}
          tone={payTone}
          onClick={() => setTab("account")}
          className="min-w-0 shadow-(--shadow-card)"
        />
        ) : null}
        <MetricCard
          icon={CircleCheck}
          label={t("users.presence.column")}
          value={
            <MetricValue muted={!user.isOnline}>
              {user.isOnline
                ? t("users.presence.online")
                : hasNeverSignedIn(user)
                  ? t("users.presence.never")
                  : t("users.presence.offline")}
            </MetricValue>
          }
          sub={
            user.isOnline
              ? t("users.detail.onlineSub")
              : hasNeverSignedIn(user)
                ? t("users.presence.accountOpened", {
                    date: formatDateTime(user.createdAt),
                  })
                : formatPresenceLabel(user, t, formatDateTime)
          }
          hint={t("users.detail.presenceHint")}
          tone={user.isOnline ? "green" : hasNeverSignedIn(user) ? "amber" : "default"}
          className="min-w-0 shadow-(--shadow-card)"
        />
      </div>

      {/* Ishdan ketgani — bloklanganidan ALOHIDA holat (oylik to'xtagan). */}
      {employment.data && !currentPeriod(employment.data) ? (
        <Alert>
          <LogOut className="size-4" />
          <AlertDescription>
            {t("users.employment.leftBanner", {
              date: formatDateAbsolute(
                lastEndedPeriod(employment.data)?.endedOn ?? "",
              ),
            })}
          </AlertDescription>
        </Alert>
      ) : !user.isActive ? (
        <Alert variant="destructive">
          <Ban className="size-4" />
          <AlertDescription>{t("users.detail.blockedBanner")}</AlertDescription>
        </Alert>
      ) : null}

      <Tabs
        value={tab}
        onValueChange={(v) => setTab(v as UserTab)}
        className="min-w-0"
      >
        {/* Bitta tab (menejer — faqat «Natijalar») — tab paneli ortiqcha. */}
        <div className={cn(segmentTabsShell, "overflow-hidden", allowedTabs.length < 2 && "hidden")}>
          <TabsList className={segmentTabsList}>
            {isAdmin ? (
              <TabsTrigger value="profile" className={segmentTabsTrigger}>
                <IdCard className="size-4 shrink-0" />
                <span className="truncate">{t("users.tabs.profile")}</span>
              </TabsTrigger>
            ) : null}
            {canSeePay ? (
              <TabsTrigger value="account" className={segmentTabsTrigger}>
                <Wallet className="size-4 shrink-0" />
                <span className="truncate">{t("users.tabs.account")}</span>
              </TabsTrigger>
            ) : null}
            {allowedTabs.includes("results") ? (
              <TabsTrigger value="results" className={segmentTabsTrigger}>
                <ChartColumn className="size-4 shrink-0" />
                <span className="truncate">{t("users.tabs.results")}</span>
              </TabsTrigger>
            ) : null}
            {allowedTabs.includes("attendance") ? (
              <TabsTrigger value="attendance" className={segmentTabsTrigger}>
                <CalendarCheck2 className="size-4 shrink-0" />
                <span className="truncate">{t("users.tabs.attendance")}</span>
              </TabsTrigger>
            ) : null}
            {isAdmin && telephonyEnabled ? (
              <TabsTrigger value="telephony" className={segmentTabsTrigger}>
                <PhoneCall className="size-4 shrink-0" />
                <span className="truncate">{t("users.tabs.telephony")}</span>
              </TabsTrigger>
            ) : null}
          </TabsList>
        </div>

        <TabsContent value="profile" className="mt-4 min-w-0">
          <Card className="overflow-hidden shadow-(--shadow-card)">
            <CardHeader className="flex flex-col gap-3 space-y-0 pb-2 sm:flex-row sm:items-start sm:justify-between">
              <div className="flex min-w-0 items-start gap-3">
                <SectionIcon icon={IdCard} tone="primary" />
                <div className="min-w-0">
                  <CardTitle className="text-base sm:text-lg">
                    {t("users.detail.profileCardTitle")}
                  </CardTitle>
                  <CardDescription className="mt-0.5">
                    {t("users.tabs.profileHint")}
                  </CardDescription>
                </div>
              </div>
              <Button
                variant="outline"
                size="sm"
                className="w-full shrink-0 sm:w-auto"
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
                value={
                  <span className="wrap-break-word">{user.fullName}</span>
                }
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
          {subjectIsStaff ? (
            <EmploymentCard
              workerId={user.id}
              canManage={!isSelf}
              action={employmentAction}
              onActionChange={setEmploymentAction}
              className="mt-4 shadow-(--shadow-card)"
            />
          ) : null}
          <UserFaceCard
            user={{ id: user.id, fullName: user.fullName }}
            className="mt-4 shadow-(--shadow-card)"
          />
          <ActiveSessionsCard
            owner={{ kind: "user", userId: user.id }}
            neverSignedIn={hasNeverSignedIn(user)}
            className="mt-4 shadow-(--shadow-card)"
          />
        </TabsContent>

        {canSeePay ? (
          <TabsContent value="account" className="mt-4 min-w-0">
            <EmployeeAccountPanel workerId={user.id} />
          </TabsContent>
        ) : null}

        {allowedTabs.includes("results") ? (
          <TabsContent value="results" className="mt-4 min-w-0">
            <WorkerResultsPanel workerId={user.id} withWorkDays={subjectIsStaff} />
          </TabsContent>
        ) : null}

        {allowedTabs.includes("attendance") ? (
          <TabsContent value="attendance" className="mt-4 min-w-0">
            <UserAttendancePanel
              userId={user.id}
              fullName={user.fullName}
              isAdmin={isAdmin}
            />
          </TabsContent>
        ) : null}

        {isAdmin && telephonyEnabled ? (
          <TabsContent value="telephony" className="mt-4 min-w-0">
            <Card className="overflow-hidden shadow-(--shadow-card)">
              <CardHeader className="flex flex-col gap-3 space-y-0 sm:flex-row sm:items-start sm:justify-between">
                <div className="flex min-w-0 items-start gap-3">
                  <SectionIcon icon={PhoneCall} tone="sky" />
                  <div className="min-w-0">
                    <CardTitle className="text-base sm:text-lg">
                      {t("users.tabs.telephony")}
                    </CardTitle>
                    <CardDescription className="mt-0.5">
                      {t("users.tabs.telephonyHint")}
                    </CardDescription>
                  </div>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  className="w-full shrink-0 sm:w-auto"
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

      {/* Tarifni faqat rahbar o'zgartiradi — oyna yopiq holda ham sozlamalarni
          so'raydi, kassir/menejerga chizilsa 403 berardi. */}
      {isAdmin ? (
        <CompensationPlanDialog
          workerId={planOpen ? user.id : null}
          workerName={user.fullName}
          open={planOpen}
          onOpenChange={setPlanOpen}
        />
      ) : null}
    </div>
  );
}
