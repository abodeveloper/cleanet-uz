import { useEffect, useRef } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useForm, type Control } from "react-hook-form";
import {
  Bell,
  Building2,
  CalendarDays,
  Check,
  ClipboardList,
  Coins,
  History,
  LayoutGrid,
  MapPin,
  Warehouse,
  Wind,
  Timer,
  ImagePlus,
  KeyRound,
  Link2,
  Palette,
  CalendarClock,
  TriangleAlert,
  ReceiptText,
  PackageX,
  PhoneCall,
  Settings,
  ShieldCheck,
  Archive,
  Trash2,
  Unlink,
  User,
  BookMarked,
  Pencil,
  Bot,
  Loader2,
  Sparkles,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useAuthStore } from "@/stores/auth-store";
import {
  slotCodes,
  type SlotLayoutMode,
} from "@/modules/orders/utils/slot-layouts";
import {
  useDryingLocations,
  useIntakeLocations,
  usePackagingRacks,
  useWarehouseLocations,
} from "@/modules/orders";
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
} from "@/modules/auth";
import {
  useUploadCompanyLogo,
  useRemoveCompanyLogo,
} from "@/modules/companies";
import { FormInput, FormTextarea } from "@/components/forms";
import {
  PageHeader,
  CompanyLogo,
  SectionHeader,
  UserAvatar,
} from "@/components/common";
import {
  PlatformAiTab,
  PlatformBotTab,
  PlatformContactsTab,
} from "@/components/platform";
import { Form } from "@/components/ui/form";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { SubscriptionSettingsPanel } from "@/components/subscription/SubscriptionSettingsPanel";
import { PlatformSubscriptionRulesTab } from "@/components/platform/PlatformSubscriptionRulesTab";
import { NotificationSettingsTab } from "@/components/notifications/NotificationSettingsTab";
import { TelephonySettingsTab } from "@/components/telephony/TelephonySettingsTab";
import { PayrollRatesTab } from "@/components/payroll/PayrollRatesTab";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { PreferencesPanel } from "@/components/preferences";
import { useTranslation, useFormatDate } from "@/i18n";
import { useLabels } from "@/i18n/useLabels";
import type { FieldMode } from "@/lib/field-rules";
import {
  emptyActionForm,
  type StoredActionPermissions,
} from "@/modules/companies/action-permissions";
import { ActionPermissionSettingsCard } from "@/components/settings/ActionPermissionSettingsCard";
import { useUrlTabs } from "@/hooks/useUrlTabs";
import { telegramBenefitKeys } from "@/lib/telegram-bot-caps";

// Chap tomonda vertikal navigatsiya (desktop), mobil'da tepada gorizontal scroll.
const settingsNavList =
  "flex w-full gap-1 overflow-x-auto rounded-xl bg-card p-1.5 shadow-[var(--shadow-card)] lg:w-52 lg:shrink-0 lg:flex-col lg:overflow-visible lg:p-2";

// «Platforma» bitta tab edi — endi uchta. Eski havola boshlang'ich tabga
// tashlab yubormasin.
const LEGACY_TAB_ALIASES = { platform: "platform-bot" } as const;

const settingsNavGroup =
  "hidden px-3 pb-1 pt-3 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground/70 first:pt-1 lg:block";

const settingsNavItem =
  "group flex min-h-9 shrink-0 items-center gap-2.5 whitespace-nowrap rounded-lg px-3 py-2 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted/60 hover:text-foreground dark:text-foreground/60 dark:hover:bg-white/5 dark:hover:text-foreground data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-sm lg:w-full lg:justify-start";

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

/** «Jismoniy joy» maydonlari — backend katalogining oynasi. */
const LOCATION_FIELDS = [
  "intake_location",
  "drying_location",
  "packaging_rack",
  "warehouse_location",
] as const;

/** Sozlanadigan muddatlar — backenddagi `COMPANY_TIMING_DEFAULTS` bilan bir xil. */
const TIMING_GROUPS = [
  {
    key: "promise",
    fields: ["standard_lead_days", "express_lead_days", "promise_hour"],
  },
  { key: "workshop", fields: ["drying_hours"] },
  {
    key: "reminders",
    fields: [
      "reminder_first_minutes",
      "reminder_last_minutes",
      "day_reminder_hour",
      "promise_notice_days",
      "storage_notice_days",
      "debt_notice_days",
      "quality_call_hour",
      // Yo'qotish tergovi muddati ham shu guruhda: qiymatning yagona
      // ta'siri — eslatma qachon ketishi.
      "loss_investigation_days",
    ],
  },
  {
    key: "priority",
    fields: [
      "express_wait_minutes",
      "express_stage_minutes",
      "urgent_wait_minutes",
      "urgent_stage_minutes",
    ],
  },
] as const;

/** Sutkadagi soat (0–23) — raqam emas, ro'yxatdan tanlanadi. */
const HOUR_FIELDS = new Set<string>([
  "day_reminder_hour",
  "quality_call_hour",
  "promise_hour",
]);

/** Ruxsat etilgan oraliq — backenddagi `COMPANY_TIMING_LIMITS` bilan bir xil. */
const TIMING_LIMITS: Record<string, { min: number; max: number }> = {
  drying_hours: { min: 0, max: 72 },
  reminder_first_minutes: { min: 0, max: 720 },
  reminder_last_minutes: { min: 0, max: 180 },
  day_reminder_hour: { min: 0, max: 23 },
  storage_notice_days: { min: 0, max: 14 },
  debt_notice_days: { min: 0, max: 30 },
  promise_notice_days: { min: 0, max: 14 },
  quality_call_hour: { min: 0, max: 23 },
  loss_investigation_days: { min: 0, max: 60 },
  express_wait_minutes: { min: 5, max: 480 },
  express_stage_minutes: { min: 5, max: 1440 },
  urgent_wait_minutes: { min: 5, max: 480 },
  urgent_stage_minutes: { min: 5, max: 1440 },
  standard_lead_days: { min: 0, max: 30 },
  express_lead_days: { min: 0, max: 30 },
  promise_hour: { min: 0, max: 23 },
};

const HOUR_OPTIONS = Array.from({ length: 24 }, (_, hour) => ({
  value: String(hour),
  label: `${String(hour).padStart(2, "0")}:00`,
}));

const TIMING_FIELDS = TIMING_GROUPS.flatMap(
  (group) => group.fields,
) as unknown as readonly (typeof TIMING_GROUPS)[number]["fields"][number][];

const TIMING_DEFAULTS: Record<(typeof TIMING_FIELDS)[number], number> = {
  drying_hours: 0,
  reminder_first_minutes: 60,
  reminder_last_minutes: 15,
  day_reminder_hour: 9,
  storage_notice_days: 1,
  debt_notice_days: 1,
  promise_notice_days: 1,
  quality_call_hour: 10,
  loss_investigation_days: 3,
  express_wait_minutes: 20,
  express_stage_minutes: 45,
  urgent_wait_minutes: 10,
  urgent_stage_minutes: 25,
  standard_lead_days: 3,
  express_lead_days: 1,
  promise_hour: 18,
};

function readTimingRules(
  stored?: Record<string, number>,
): Record<(typeof TIMING_FIELDS)[number], string> {
  return TIMING_FIELDS.reduce(
    (acc, code) => {
      // Sozlama yo'q, null yoki buzuq bo'lsa — katalogdagi default. Aks holda
      // maydon bo'sh qolib, saqlashda 0 bo'lib ketardi.
      const raw = Number(stored?.[code]);
      acc[code] = String(Number.isFinite(raw) ? raw : TIMING_DEFAULTS[code]);
      return acc;
    },
    {} as Record<(typeof TIMING_FIELDS)[number], string>,
  );
}

/** Saqlangan rejimlardan forma qiymatini oladi; yo'q bo'lsa — backend defaulti. */
function readFieldRules(
  stored?: Record<string, string>,
): Record<(typeof LOCATION_FIELDS)[number], FieldMode> {
  return {
    intake_location: (stored?.intake_location as FieldMode) ?? "off",
    drying_location: (stored?.drying_location as FieldMode) ?? "required",
    packaging_rack: (stored?.packaging_rack as FieldMode) ?? "required",
    warehouse_location: (stored?.warehouse_location as FieldMode) ?? "required",
  };
}

/**
 * Javon sxemasi formasi. Saqlangan `rows: 0` — sxema o'chirilgan; bunda
 * o'lchamlar 3×4 bo'lib turadi, ya'ni yoqqan zahoti kutilgan namuna
 * ko'rinadi (bo'sh maydon emas). Rejim yo'q bo'lsa — matritsa
 * (backenddagi default bilan bir xil).
 */
function readPackagingRacks(stored?: {
  mode?: string;
  rows: number;
  columns: number;
}): {
  enabled: boolean;
  mode: SlotLayoutMode;
  rows: string;
  columns: string;
} {
  const rows = Number(stored?.rows) || 0;
  const columns = Number(stored?.columns) || 0;
  const enabled = rows > 0 && columns > 0;
  return {
    enabled,
    mode: stored?.mode === "linear" ? "linear" : "grid",
    rows: String(enabled ? rows : 3),
    columns: String(enabled ? columns : 4),
  };
}

/**
 * Quritish joylari formasi. Ko'rinish tanlovi YO'Q — quritish javoni har
 * doim chiziqli, shuning uchun faqat joylar soni va «tezkor uchun»
 * belgilari so'raladi.
 */
function readDryingLocations(stored?: {
  rows: number;
  express?: string[];
}): { enabled: boolean; rows: string; express: string[] } {
  const rows = Number(stored?.rows) || 0;
  const enabled = rows > 0;
  return {
    enabled,
    rows: String(enabled ? rows : 5),
    express: enabled ? (stored?.express ?? []) : [],
  };
}


/**
 * Chiziqli joylar kartasi — sexdagi joy, quritish va ombor joylari
 * uchun BITTA komponent: ularning sozlamasi bir xil (joylar soni),
 * faqat matnlari boshqacha.
 *
 * Ko'rinish tanlovi ataylab yo'q: bu javonlar har doim bitta qatordan
 * iborat, bo'lmagan tanlovni ko'rsatish chalg'itardi.
 *
 * `withExpress` — «tezkor uchun» belgilari. Omborda u YO'Q: buyum u
 * yerda ish tugagach yotadi, tezlik tushunchasi qolmagan.
 */
function LinearSlotsCard({
  control,
  name,
  icon,
  group,
  outside,
  withExpress = true,
}: {
  control: Control<CompanySettingsFormData>;
  name: "intakeLocations" | "dryingLocations" | "warehouseLocations";
  icon: LucideIcon;
  group: string;
  outside?: Array<{ code: string; itemCount: number }>;
  withExpress?: boolean;
}) {
  const { t } = useTranslation();
  const key = (suffix: string) => `settings.company.${group}.${suffix}`;

  return (
    <Card>
      <SectionHeader
        icon={icon}
        title={t(key("title"))}
        description={t(key("description"))}
      />
      <CardContent>
        <Controller
          control={control}
          name={name}
          render={({ field }) => {
            const rows = Number(field.value.rows) || 0;
            const codes = field.value.enabled
              ? slotCodes({ mode: "linear", rows, columns: 1 })
              : [];
            const toggleExpress = (code: string) =>
              field.onChange({
                ...field.value,
                express: field.value.express.includes(code)
                  ? field.value.express.filter((c: string) => c !== code)
                  : [...field.value.express, code].sort(),
              });
            return (
              <div className="space-y-4">
                <div className="flex flex-col gap-3 rounded-xl border border-border/60 bg-muted/20 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0 space-y-1">
                    <p className="text-sm font-medium leading-snug">
                      {t(key("enabled"))}
                    </p>
                    <p className="text-xs leading-relaxed text-muted-foreground">
                      {t(key("enabledHint"))}
                    </p>
                  </div>
                  <Switch
                    checked={field.value.enabled}
                    onCheckedChange={(enabled) =>
                      field.onChange({ ...field.value, enabled })
                    }
                  />
                </div>

                {field.value.enabled ? (
                  <>
                    <div className="space-y-1.5 rounded-xl border border-border/60 bg-muted/20 px-4 py-3.5">
                      <p className="text-sm font-medium leading-snug">
                        {t(key("slots"))}
                      </p>
                      <p className="text-xs leading-relaxed text-muted-foreground">
                        {t(key("slotsHint"))}
                      </p>
                      <Input
                        type="number"
                        min={1}
                        max={26}
                        value={field.value.rows}
                        onChange={(e) =>
                          field.onChange({ ...field.value, rows: e.target.value })
                        }
                        className="h-9 w-24"
                      />
                    </div>

                    {withExpress && codes.length > 0 ? (
                      <div className="space-y-2 rounded-xl border border-border/60 bg-muted/20 px-4 py-3.5">
                        <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                          {t(key("expressTitle"))}
                        </p>
                        <p className="text-xs leading-relaxed text-muted-foreground">
                          {t(key("expressHint"))}
                        </p>
                        <div className="flex flex-wrap gap-1.5 pt-1">
                          {codes.map((code) => {
                            const on = field.value.express.includes(code);
                            return (
                              <button
                                key={code}
                                type="button"
                                onClick={() => toggleExpress(code)}
                                aria-pressed={on}
                                className={cn(
                                  "h-9 min-w-9 rounded-lg border px-2 text-xs font-semibold transition-colors",
                                  on
                                    ? "border-amber-500/60 bg-amber-500/20 text-amber-700 dark:text-amber-400"
                                    : "border-border/60 bg-background text-muted-foreground hover:bg-muted/50",
                                )}
                              >
                                {code}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    ) : null}

                    <p className="text-xs leading-relaxed text-muted-foreground">
                      {t(key("multiHint"))}
                    </p>
                    {outside?.length ? (
                      <p className="text-xs leading-relaxed text-amber-600 dark:text-amber-500">
                        {t("settings.company.packagingRacks.outsideWarning", {
                          slots: outside
                            .map((slot) => `${slot.code} (${slot.itemCount})`)
                            .join(", "),
                        })}
                      </p>
                    ) : null}
                  </>
                ) : null}
              </div>
            );
          }}
        />
      </CardContent>
    </Card>
  );
}

export function SettingsPage() {
  const { t } = useTranslation();
  const { formatDate } = useFormatDate();
  const { roles } = useLabels();
  const user = useAuthStore((s) => s.user);
  const isCompanyAdmin = user?.role === "company_admin";
  /*
    Javon bandligi — to'r kichraytirilganda qaysi eski joylarda buyum
    qolganini ko'rsatish uchun. Ular jismonan javonda turibdi va hech
    qayerda tozalanmaydi, shuning uchun rahbar ularni bilishi kerak.
  */
  const { data: rackMap } = usePackagingRacks(isCompanyAdmin);
  const { data: dryingMap } = useDryingLocations(isCompanyAdmin);
  const { data: intakeMap } = useIntakeLocations(isCompanyAdmin);
  const { data: warehouseMap } = useWarehouseLocations(isCompanyAdmin);
  const isSuperAdmin = user?.role === "super_admin";
  const settingsTabs = isCompanyAdmin
    ? ([
        "profile",
        "password",
        "telegram",
        "appearance",
        "company",
        "work-rules",
        "retention",
        "payroll",
        "notifications",
        "subscription",
        "customer-bot",
        "telephony",
      ] as const)
    : isSuperAdmin
      ? ([
          "profile",
          "password",
          "telegram",
          "appearance",
          "platform-bot",
          "platform-contacts",
          "platform-rules",
          "platform-ai",
        ] as const)
      : (["profile", "password", "telegram", "appearance"] as const);
  const [tab, setTab] = useUrlTabs(
    "tab",
    settingsTabs,
    "profile",
    LEGACY_TAB_ALIASES,
  );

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
    ""
  )
    .replace(/^@/, "")
    .trim();
  const logoInputRef = useRef<HTMLInputElement>(null);
  const avatarInputRef = useRef<HTMLInputElement>(null);

  const profileForm = useForm<ProfileFormData>({
    resolver: zodResolver(profileSchema),
    defaultValues: {
      fullName: user?.fullName ?? "",
      phone: user?.phone ?? "",
    },
  });

  const passwordForm = useForm<PasswordChangeFormData>({
    resolver: zodResolver(passwordChangeSchema),
    defaultValues: {
      currentPassword: "",
      newPassword: "",
      confirmPassword: "",
    },
  });

  const companyForm = useForm<CompanySettingsFormData>({
    resolver: zodResolver(companySettingsSchema),
    defaultValues: {
      name: "",
      phone: "",
      customerPhone: "",
      address: "",
      waiverMaxAmount: "",
      waiverCommentThreshold: "",
      qualityCallEnabled: true,
      autoPromiseEnabled: true,
      internalRulesEnabled: true,
      intakePermissions: emptyActionForm(),
      warehouseDispatchPermissions: emptyActionForm(
        undefined,
        "warehouse_dispatch",
      ),
      urgentPermissions: emptyActionForm(undefined, "order_mark_urgent"),
      expenseApprovePermissions: emptyActionForm(undefined, "expense_approve"),
      lossResolvePermissions: emptyActionForm(undefined, "loss_resolve"),
      itemRemovePermissions: emptyActionForm(undefined, "order_item_remove"),
      rulesEditPermissions: emptyActionForm(undefined, "rules_edit"),
      fieldRules: {
        intake_location: "off",
        drying_location: "required",
        packaging_rack: "required",
        warehouse_location: "required",
      },
      packagingRacks: readPackagingRacks(),
      dryingLocations: readDryingLocations(),
      intakeLocations: readDryingLocations(),
      warehouseLocations: readDryingLocations(),
      timingRules: readTimingRules(),
      auditRetentionDays: "365",
      orderHistoryRetentionDays: "0",
      telegramBotUsername: "",
      telegramBotDescription: "",
      telegramBotToken: "",
      telegramWebhookSecret: "",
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
        phone: companyInfo.phone ?? "",
        customerPhone: companyInfo.customerPhone ?? "",
        address: companyInfo.address ?? "",
        waiverMaxAmount: companyInfo.waiverMaxAmount ?? "",
        waiverCommentThreshold: companyInfo.waiverCommentThreshold ?? "",
        qualityCallEnabled: companyInfo.qualityCallEnabled ?? true,
        autoPromiseEnabled: companyInfo.autoPromiseEnabled ?? true,
        internalRulesEnabled: companyInfo.internalRulesEnabled ?? true,
        intakePermissions: emptyActionForm(
          companyInfo.actionPermissions as StoredActionPermissions,
          "intake_confirm",
        ),
        warehouseDispatchPermissions: emptyActionForm(
          companyInfo.actionPermissions as StoredActionPermissions,
          "warehouse_dispatch",
        ),
        urgentPermissions: emptyActionForm(
          companyInfo.actionPermissions as StoredActionPermissions,
          "order_mark_urgent",
        ),
        expenseApprovePermissions: emptyActionForm(
          companyInfo.actionPermissions as StoredActionPermissions,
          "expense_approve",
        ),
        lossResolvePermissions: emptyActionForm(
          companyInfo.actionPermissions as StoredActionPermissions,
          "loss_resolve",
        ),
        itemRemovePermissions: emptyActionForm(
          companyInfo.actionPermissions as StoredActionPermissions,
          "order_item_remove",
        ),
        rulesEditPermissions: emptyActionForm(
          companyInfo.actionPermissions as StoredActionPermissions,
          "rules_edit",
        ),
        fieldRules: readFieldRules(companyInfo.fieldRules),
        packagingRacks: readPackagingRacks(companyInfo.packagingRacks),
        dryingLocations: readDryingLocations(companyInfo.dryingLocations),
        intakeLocations: readDryingLocations(companyInfo.intakeLocations),
        warehouseLocations: readDryingLocations(
          companyInfo.warehouseLocations,
        ),
        timingRules: readTimingRules(companyInfo.timingRules),
        auditRetentionDays: String(companyInfo.auditRetentionDays ?? 365),
        orderHistoryRetentionDays: String(
          companyInfo.orderHistoryRetentionDays ?? 0,
        ),
        telegramBotUsername: companyInfo.telegramBotUsername ?? "",
        telegramBotDescription: companyInfo.telegramBotDescription ?? "",
        telegramBotToken: "",
        telegramWebhookSecret: "",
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

  const handleLogoSelect = async (
    event: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    await uploadLogo.mutateAsync(file);
  };

  const handleLogoRemove = async () => {
    await removeLogo.mutateAsync();
  };

  const handleAvatarSelect = async (
    event: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    await uploadAvatar.mutateAsync(file);
  };

  const handleAvatarRemove = async () => {
    await removeAvatar.mutateAsync();
  };

  const isLoading =
    (tab === "profile" &&
      (updateProfile.isPending ||
        uploadAvatar.isPending ||
        removeAvatar.isPending)) ||
    (tab === "password" && changePassword.isPending) ||
    ((tab === "company" ||
      tab === "work-rules" ||
      tab === "retention" ||
      tab === "customer-bot") &&
      updateCompany.isPending);

  const isTelegramLinkBusy =
    createTelegramLink.isPending || unlinkTelegram.isPending;
  const isCustomerBotSaving = updateCompany.isPending && tab === "customer-bot";

  return (
    <div className="mx-auto max-w-full space-y-6">
      <PageHeader
        title={t("settings.title")}
        description={t("settings.description")}
        icon={Settings}
      />

      <Tabs
        value={tab}
        onValueChange={(v) => setTab(v as typeof tab)}
        className="flex flex-col gap-5 lg:flex-row lg:items-start lg:gap-5"
      >
        <TabsList className={settingsNavList}>
          {(isCompanyAdmin || isSuperAdmin) && (
            <span role="presentation" className={settingsNavGroup}>
              {t("settings.groups.personal")}
            </span>
          )}
          <TabsTrigger value="profile" className={settingsNavItem}>
            <User className="size-4 shrink-0" />
            {t("settings.tabs.profile")}
          </TabsTrigger>
          <TabsTrigger value="password" className={settingsNavItem}>
            <KeyRound className="size-4 shrink-0" />
            {t("settings.tabs.password")}
          </TabsTrigger>
          <TabsTrigger value="telegram" className={settingsNavItem}>
            <Link2 className="size-4 shrink-0" />
            {t("settings.tabs.telegram")}
          </TabsTrigger>
          <TabsTrigger value="appearance" className={settingsNavItem}>
            <Palette className="size-4 shrink-0" />
            {t("settings.tabs.appearance")}
          </TabsTrigger>
          {isCompanyAdmin && (
            <span role="presentation" className={settingsNavGroup}>
              {t("settings.groups.company")}
            </span>
          )}
          {isCompanyAdmin && (
            <TabsTrigger value="company" className={settingsNavItem}>
              <Building2 className="size-4 shrink-0" />
              {t("settings.tabs.company")}
            </TabsTrigger>
          )}
          {isCompanyAdmin && (
            <TabsTrigger value="work-rules" className={settingsNavItem}>
              <ClipboardList className="size-4 shrink-0" />
              {t("settings.tabs.workRules")}
            </TabsTrigger>
          )}
          {isCompanyAdmin && (
            <TabsTrigger value="retention" className={settingsNavItem}>
              <History className="size-4 shrink-0" />
              {t("settings.tabs.retention")}
            </TabsTrigger>
          )}
          {isCompanyAdmin && (
            <TabsTrigger value="payroll" className={settingsNavItem}>
              <Coins className="size-4 shrink-0" />
              {t("payrollSettings.tab")}
            </TabsTrigger>
          )}
          {isCompanyAdmin && (
            <TabsTrigger value="notifications" className={settingsNavItem}>
              <Bell className="size-4 shrink-0" />
              {t("notificationSettings.tab")}
            </TabsTrigger>
          )}
          {isCompanyAdmin && (
            <TabsTrigger value="subscription" className={settingsNavItem}>
              <CalendarClock className="size-4 shrink-0" />
              {t("subscription.tab")}
            </TabsTrigger>
          )}
          {isCompanyAdmin && (
            <span role="presentation" className={settingsNavGroup}>
              {t("settings.groups.integrations")}
            </span>
          )}
          {isCompanyAdmin && (
            <TabsTrigger value="customer-bot" className={settingsNavItem}>
              <Bot className="size-4 shrink-0" />
              {t("settings.tabs.customerBot")}
            </TabsTrigger>
          )}
          {isCompanyAdmin && (
            <TabsTrigger value="telephony" className={settingsNavItem}>
              <PhoneCall className="size-4 shrink-0" />
              {t("settings.tabs.telephony")}
            </TabsTrigger>
          )}
          {isSuperAdmin && (
            <span role="presentation" className={settingsNavGroup}>
              {t("settings.groups.platform")}
            </span>
          )}
          {isSuperAdmin && (
            <TabsTrigger value="platform-bot" className={settingsNavItem}>
              <Bot className="size-4 shrink-0" />
              {t("settings.tabs.platformBot")}
            </TabsTrigger>
          )}
          {isSuperAdmin && (
            <TabsTrigger value="platform-rules" className={settingsNavItem}>
              <CalendarClock className="size-4 shrink-0" />
              {t("settings.tabs.platformRules")}
            </TabsTrigger>
          )}
          {isSuperAdmin && (
            <TabsTrigger value="platform-contacts" className={settingsNavItem}>
              <PhoneCall className="size-4 shrink-0" />
              {t("settings.tabs.platformContacts")}
            </TabsTrigger>
          )}
          {isSuperAdmin && (
            <TabsTrigger value="platform-ai" className={settingsNavItem}>
              <Sparkles className="size-4 shrink-0" />
              {t("settings.tabs.platformAi")}
            </TabsTrigger>
          )}
        </TabsList>

        <div className="min-w-0 flex-1">
          <TabsContent value="profile" className="mt-0">
            <Card>
              <SectionHeader
                icon={User}
                title={t("settings.profile.title")}
                description={t("settings.profile.description")}
              />
              <CardContent className="space-y-6">
                <UploadField
                  title={t("settings.profile.avatar")}
                  hint={t("settings.profile.avatarHint")}
                  preview={
                    <UserAvatar
                      avatarUrl={user?.avatarUrl}
                      fullName={user?.fullName ?? ""}
                      className="size-16 text-lg"
                      fallbackClassName="bg-primary/15 text-primary"
                      previewable
                      previewLabel={t("common.actions.viewImage")}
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
                      ? t("settings.profile.avatarUploading")
                      : t("settings.profile.avatarUpload")}
                  </Button>
                  {user?.avatarUrl && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="text-destructive hover:text-destructive"
                      disabled={
                        uploadAvatar.isPending || removeAvatar.isPending
                      }
                      onClick={handleAvatarRemove}
                    >
                      <Trash2 className="size-4" />
                      {removeAvatar.isPending
                        ? t("settings.profile.avatarRemoving")
                        : t("settings.profile.avatarRemove")}
                    </Button>
                  )}
                </UploadField>

                <div className="divide-y divide-border/50 overflow-hidden rounded-xl bg-muted/40">
                  <InfoLine
                    icon={ShieldCheck}
                    label={t("common.fields.role")}
                    value={
                      <span className="rounded-full bg-primary/10 px-2.5 py-0.5 text-xs font-semibold text-primary">
                        {user ? (roles[user.role] ?? user.role) : "—"}
                      </span>
                    }
                  />
                  {user?.companyName && (
                    <InfoLine
                      icon={Building2}
                      label={t("common.fields.company")}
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
                      label={t("common.fields.fullNameLong")}
                    />
                    <FormInput<ProfileFormData>
                      name="phone"
                      label={t("settings.profile.phoneLogin")}
                      phone
                    />
                    <Button type="submit" disabled={isLoading}>
                      {isLoading
                        ? t("common.actions.saving")
                        : t("common.actions.save")}
                    </Button>
                  </form>
                </Form>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="telegram" className="mt-0">
            <Card>
              <SectionHeader
                icon={Link2}
                title={t("settings.telegram.title")}
                description={t(
                  isSuperAdmin
                    ? "settings.telegram.descriptionPlatform"
                    : "settings.telegram.description",
                )}
              />
              <CardContent className="space-y-5">
                <div className="space-y-2.5">
                  <p className="text-sm font-medium text-foreground">
                    {t("settings.telegram.benefitsTitle")}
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
                      {t("settings.telegram.statusLabel")}
                    </p>
                    {isTelegramLinked ? (
                      linkedTelegramHandle ? (
                        <p className="mt-0.5 text-xs text-muted-foreground">
                          {t("settings.telegram.statusLinkedAs")}{" "}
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
                          {t("settings.telegram.statusLinkedHint")}
                        </p>
                      )
                    ) : (
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {t("settings.telegram.statusNotLinkedHint")}
                      </p>
                    )}
                  </div>
                  {telegramLoading ? (
                    <span className="text-xs text-muted-foreground">
                      {t("common.loading")}
                    </span>
                  ) : isTelegramLinked ? (
                    <Badge variant="success">
                      {t("settings.telegram.linked")}
                    </Badge>
                  ) : (
                    <Badge variant="muted">
                      {t("settings.telegram.notLinked")}
                    </Badge>
                  )}
                </div>

                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    disabled={isTelegramLinkBusy}
                    onClick={async () => {
                      const data = await createTelegramLink.mutateAsync();
                      if (data.deepLink) {
                        window.open(
                          data.deepLink,
                          "_blank",
                          "noopener,noreferrer",
                        );
                      }
                    }}
                  >
                    {createTelegramLink.isPending ? (
                      <Loader2 className="size-4 animate-spin" />
                    ) : (
                      <Link2 className="size-4" />
                    )}
                    {createTelegramLink.isPending
                      ? t("common.loading")
                      : isTelegramLinked
                        ? t("settings.telegram.relink")
                        : t("settings.telegram.link")}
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
                        ? t("common.loading")
                        : t("settings.telegram.unlink")}
                    </Button>
                  )}
                </div>

                <ol className="space-y-2 rounded-xl border border-border/60 bg-card px-4 py-3.5 text-sm text-muted-foreground">
                  <li className="flex gap-2.5">
                    <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-primary/10 text-[11px] font-semibold text-primary">
                      1
                    </span>
                    <span>{t("settings.telegram.step1")}</span>
                  </li>
                  <li className="flex gap-2.5">
                    <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-primary/10 text-[11px] font-semibold text-primary">
                      2
                    </span>
                    <span>{t("settings.telegram.step2")}</span>
                  </li>
                  <li className="flex gap-2.5">
                    <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-primary/10 text-[11px] font-semibold text-primary">
                      3
                    </span>
                    <span>{t("settings.telegram.step3")}</span>
                  </li>
                </ol>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="password" className="mt-0">
            <Card>
              <SectionHeader
                icon={KeyRound}
                title={t("settings.password.title")}
                description={t("settings.password.description")}
              />
              <CardContent>
                <Form {...passwordForm}>
                  <form
                    onSubmit={passwordForm.handleSubmit(handlePasswordSave)}
                    className="space-y-4"
                  >
                    <FormInput<PasswordChangeFormData>
                      name="currentPassword"
                      label={t("settings.password.current")}
                      type="password"
                    />
                    <FormInput<PasswordChangeFormData>
                      name="newPassword"
                      label={t("settings.password.new")}
                      type="password"
                      hint={t("common.validation.passwordMinLength")}
                    />
                    <FormInput<PasswordChangeFormData>
                      name="confirmPassword"
                      label={t("settings.password.confirm")}
                      type="password"
                    />
                    <Button type="submit" disabled={isLoading}>
                      {isLoading
                        ? t("common.actions.updating")
                        : t("settings.password.submit")}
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
                title={t("settings.preferences.title")}
                description={t("settings.preferences.description")}
              />
              <CardContent>
                <PreferencesPanel />
              </CardContent>
            </Card>
          </TabsContent>

          {isSuperAdmin && (
            <TabsContent value="platform-bot" className="mt-0">
              <PlatformBotTab />
            </TabsContent>
          )}

          {isSuperAdmin && (
            <TabsContent value="platform-rules" className="mt-0">
              <PlatformSubscriptionRulesTab />
            </TabsContent>
          )}

          {isSuperAdmin && (
            <TabsContent value="platform-contacts" className="mt-0">
              <PlatformContactsTab />
            </TabsContent>
          )}

          {isSuperAdmin && (
            <TabsContent value="platform-ai" className="mt-0">
              <PlatformAiTab />
            </TabsContent>
          )}

          {isCompanyAdmin && (
            <TabsContent value="subscription" className="mt-0">
              <SubscriptionSettingsPanel />
            </TabsContent>
          )}

          {isCompanyAdmin && (
            <TabsContent value="customer-bot" className="mt-0">
              <Card>
                <SectionHeader
                  icon={Bot}
                  title={t("settings.company.customerBot.title")}
                  description={t("settings.company.customerBot.description")}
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
                            ? t("settings.company.customerBot.enabled")
                            : t("settings.company.customerBot.disabledHint")}
                        </p>
                        <div className="flex flex-wrap items-center gap-2">
                          {companyInfo?.telegramCustomerBotEnabled ? (
                            <Badge variant="success">
                              {t("settings.company.customerBot.statusOn")}
                            </Badge>
                          ) : (
                            <Badge variant="muted">
                              {t("settings.company.customerBot.statusOff")}
                            </Badge>
                          )}
                          {companyInfo?.telegramBotHealth &&
                            companyInfo.telegramBotHealth.status !==
                              "disabled" && (
                              <Badge
                                variant={
                                  companyInfo.telegramBotHealth.status === "ok"
                                    ? "success"
                                    : "muted"
                                }
                              >
                                {(() => {
                                  const healthKey = {
                                    ok: "healthOk",
                                    mismatch: "healthMismatch",
                                    missing_url: "healthMissing",
                                    no_public_url: "healthNoPublic",
                                    error: "healthError",
                                    disabled: "healthDisabled",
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
                        label={t("settings.company.customerBot.username")}
                        hint={t("settings.company.customerBot.usernameHint")}
                      />
                      <FormTextarea<CompanySettingsFormData>
                        name="telegramBotDescription"
                        label={t("settings.company.customerBot.botDescription")}
                        hint={t(
                          "settings.company.customerBot.botDescriptionHint",
                        )}
                        placeholder={t(
                          "settings.company.customerBot.botDescriptionPlaceholder",
                        )}
                        rows={4}
                      />
                      <FormInput<CompanySettingsFormData>
                        name="telegramBotToken"
                        label={t("settings.company.customerBot.token")}
                        hint={
                          companyInfo?.telegramBotTokenHint
                            ? t(
                                "settings.company.customerBot.tokenHintConfigured",
                                { hint: companyInfo.telegramBotTokenHint },
                              )
                            : t("settings.company.customerBot.tokenHint")
                        }
                        type="password"
                        autoComplete="off"
                      />
                      <FormInput<CompanySettingsFormData>
                        name="telegramWebhookSecret"
                        label={t("settings.company.customerBot.webhookSecret")}
                        hint={
                          companyInfo?.telegramWebhookSecretHint
                            ? t(
                                "settings.company.customerBot.webhookSecretHintConfigured",
                                {
                                  hint: companyInfo.telegramWebhookSecretHint,
                                },
                              )
                            : t(
                                "settings.company.customerBot.webhookSecretHint",
                              )
                        }
                        type="password"
                        autoComplete="off"
                      />
                      {(companyInfo?.telegramWebhookUrl ||
                        companyInfo?.telegramWebhookPath) && (
                        <div className="rounded-xl border border-border/60 bg-muted/30 px-4 py-3 text-xs break-all">
                          <p className="font-medium text-foreground">
                            {t("settings.company.customerBot.webhookUrl")}
                          </p>
                          <p className="mt-1 text-muted-foreground">
                            {companyInfo.telegramWebhookUrl ??
                              companyInfo.telegramWebhookPath}
                          </p>
                          <p className="mt-2 text-muted-foreground">
                            {t("settings.company.customerBot.webhookHelp")}
                          </p>
                        </div>
                      )}

                      <Button type="submit" disabled={isCustomerBotSaving}>
                        {isCustomerBotSaving ? (
                          <Loader2 className="size-4 animate-spin" />
                        ) : null}
                        {isCustomerBotSaving
                          ? t("common.actions.saving")
                          : t("settings.company.customerBot.submit")}
                      </Button>
                    </form>
                  </Form>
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
                      title={t("settings.company.profileTitle")}
                      description={t("settings.company.profileDescription")}
                    />
                    <CardContent className="space-y-6">
                      {companyInfo && (
                        <div className="divide-y divide-border/50 overflow-hidden rounded-xl bg-muted/40">
                          <InfoLine
                            icon={CalendarDays}
                            label={t("settings.company.registeredAt")}
                            value={formatDate(companyInfo.createdAt)}
                          />
                        </div>
                      )}

                      <UploadField
                        title={t("settings.company.logo")}
                        hint={t("settings.company.logoHint")}
                        preview={
                          <CompanyLogo
                            logoUrl={
                              companyInfo?.logoUrl ?? user?.companyLogoUrl
                            }
                            name={companyInfo?.name ?? user?.companyName ?? ""}
                            alt={companyInfo?.name ?? user?.companyName ?? ""}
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
                          disabled={
                            uploadLogo.isPending || removeLogo.isPending
                          }
                          onClick={() => logoInputRef.current?.click()}
                        >
                          <ImagePlus className="size-4" />
                          {uploadLogo.isPending
                            ? t("settings.company.logoUploading")
                            : t("settings.company.logoUpload")}
                        </Button>
                        {(companyInfo?.logoUrl ?? user?.companyLogoUrl) && (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="text-destructive hover:text-destructive"
                            disabled={
                              uploadLogo.isPending || removeLogo.isPending
                            }
                            onClick={handleLogoRemove}
                          >
                            <Trash2 className="size-4" />
                            {removeLogo.isPending
                              ? t("settings.company.logoRemoving")
                              : t("settings.company.logoRemove")}
                          </Button>
                        )}
                      </UploadField>

                      <div className="grid gap-4 sm:grid-cols-2">
                        <FormInput<CompanySettingsFormData>
                          name="name"
                          label={t("common.fields.companyName")}
                        />
                        <FormInput<CompanySettingsFormData>
                          name="phone"
                          label={t("settings.company.phone")}
                          phone
                        />
                      </div>
                      <div className="grid gap-4 sm:grid-cols-2">
                        <FormInput<CompanySettingsFormData>
                          name="customerPhone"
                          label={t("settings.company.customerPhone")}
                          hint={t("settings.company.customerPhoneHint")}
                          phone
                        />
                        <FormInput<CompanySettingsFormData>
                          name="address"
                          label={t("settings.company.address")}
                          hint={t("settings.company.addressHint")}
                        />
                      </div>
                    </CardContent>
                  </Card>

                  <Button type="submit" disabled={isLoading}>
                    {isLoading
                      ? t("common.actions.saving")
                      : t("settings.company.submit")}
                  </Button>
                </form>
              </Form>
            </TabsContent>
          )}

          {isCompanyAdmin && (
            <TabsContent value="work-rules" className="mt-0">
              <Form {...companyForm}>
                <form
                  onSubmit={companyForm.handleSubmit(handleCompanySave)}
                  className="space-y-5"
                >
                  <Card>
                    <SectionHeader
                      icon={ShieldCheck}
                      title={t("settings.company.intakeRoles.title")}
                      description={t(
                        "settings.company.intakeRoles.description",
                      )}
                    />
                    <CardContent>
                      <Controller
                        control={companyForm.control}
                        name="intakePermissions"
                        render={({ field }) => (
                          <ActionPermissionSettingsCard
                            value={field.value}
                            onChange={field.onChange}
                          />
                        )}
                      />
                    </CardContent>
                  </Card>

                  {/*
                  Ombor va berib yuborish — BITTA huquq: javonga qo'yadigan
                  odam o'sha javondan olib topshiradi ham. Ilgari ikki
                  alohida sozlama edi va ular ajralib qolsa yarim ishlaydigan
                  huquq chiqardi.
                */}
                  <Card>
                    <SectionHeader
                      icon={Archive}
                      title={t("settings.company.warehouseDispatchRoles.title")}
                      description={t(
                        "settings.company.warehouseDispatchRoles.description",
                      )}
                    />
                    <CardContent>
                      <Controller
                        control={companyForm.control}
                        name="warehouseDispatchPermissions"
                        render={({ field }) => (
                          <ActionPermissionSettingsCard
                            value={field.value}
                            onChange={field.onChange}
                          />
                        )}
                      />
                    </CardContent>
                  </Card>

                  <Card>
                    <SectionHeader
                      icon={TriangleAlert}
                      title={t("settings.company.urgentRoles.title")}
                      description={t(
                        "settings.company.urgentRoles.description",
                      )}
                    />
                    <CardContent>
                      <Controller
                        control={companyForm.control}
                        name="urgentPermissions"
                        render={({ field }) => (
                          <ActionPermissionSettingsCard
                            value={field.value}
                            onChange={field.onChange}
                          />
                        )}
                      />
                    </CardContent>
                  </Card>

                  <Card>
                    <SectionHeader
                      icon={ReceiptText}
                      title={t("settings.company.expenseApproveRoles.title")}
                      description={t(
                        "settings.company.expenseApproveRoles.description",
                      )}
                    />
                    <CardContent>
                      <Controller
                        control={companyForm.control}
                        name="expenseApprovePermissions"
                        render={({ field }) => (
                          <ActionPermissionSettingsCard
                            value={field.value}
                            onChange={field.onChange}
                          />
                        )}
                      />
                    </CardContent>
                  </Card>

                  <Card>
                    <SectionHeader
                      icon={PackageX}
                      title={t("settings.company.lossResolveRoles.title")}
                      description={t(
                        "settings.company.lossResolveRoles.description",
                      )}
                    />
                    <CardContent>
                      <Controller
                        control={companyForm.control}
                        name="lossResolvePermissions"
                        render={({ field }) => (
                          <ActionPermissionSettingsCard
                            value={field.value}
                            onChange={field.onChange}
                          />
                        )}
                      />
                    </CardContent>
                  </Card>

                  <Card>
                    <SectionHeader
                      icon={Trash2}
                      title={t("settings.company.itemRemoveRoles.title")}
                      description={t(
                        "settings.company.itemRemoveRoles.description",
                      )}
                    />
                    <CardContent>
                      <Controller
                        control={companyForm.control}
                        name="itemRemovePermissions"
                        render={({ field }) => (
                          <ActionPermissionSettingsCard
                            value={field.value}
                            onChange={field.onChange}
                          />
                        )}
                      />
                    </CardContent>
                  </Card>

                  <Card>
                    <SectionHeader
                      icon={BookMarked}
                      title={t("settings.company.internalRules.title")}
                      description={t(
                        "settings.company.internalRules.description",
                      )}
                      action={
                        <Controller
                          control={companyForm.control}
                          name="internalRulesEnabled"
                          render={({ field }) => (
                            <Switch
                              checked={field.value}
                              onCheckedChange={field.onChange}
                            />
                          )}
                        />
                      }
                    />
                  </Card>

                  <Card>
                    <SectionHeader
                      icon={Pencil}
                      title={t("settings.company.rulesEditRoles.title")}
                      description={t(
                        "settings.company.rulesEditRoles.description",
                      )}
                    />
                    <CardContent>
                      <Controller
                        control={companyForm.control}
                        name="rulesEditPermissions"
                        render={({ field }) => (
                          <ActionPermissionSettingsCard
                            value={field.value}
                            onChange={field.onChange}
                          />
                        )}
                      />
                    </CardContent>
                  </Card>

                  <Card>
                    <SectionHeader
                      icon={CalendarClock}
                      title={t("settings.company.autoPromise.title")}
                      description={t(
                        "settings.company.autoPromise.description",
                      )}
                      action={
                        <Controller
                          control={companyForm.control}
                          name="autoPromiseEnabled"
                          render={({ field }) => (
                            <Switch
                              checked={field.value}
                              onCheckedChange={field.onChange}
                            />
                          )}
                        />
                      }
                    />
                  </Card>

                  <Card>
                    <SectionHeader
                      icon={MapPin}
                      title={t("settings.company.fieldRules.title")}
                      description={t("settings.company.fieldRules.description")}
                    />
                    <CardContent>
                      <Controller
                        control={companyForm.control}
                        name="fieldRules"
                        render={({ field }) => (
                          <div className="space-y-3">
                            {LOCATION_FIELDS.map((code) => (
                              <div
                                key={code}
                                className="flex flex-col gap-3 rounded-xl border border-border/60 bg-muted/20 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between"
                              >
                                <div className="min-w-0 space-y-1">
                                  <p className="text-sm font-medium leading-snug">
                                    {t(
                                      `settings.company.fieldRules.fields.${code}.label`,
                                    )}
                                  </p>
                                  <p className="text-xs leading-relaxed text-muted-foreground">
                                    {t(
                                      `settings.company.fieldRules.fields.${code}.hint`,
                                    )}
                                  </p>
                                </div>
                                <Select
                                  value={field.value[code]}
                                  onValueChange={(mode) =>
                                    field.onChange({
                                      ...field.value,
                                      [code]: mode as FieldMode,
                                    })
                                  }
                                >
                                  <SelectTrigger className="w-full sm:w-44">
                                    <SelectValue />
                                  </SelectTrigger>
                                  <SelectContent>
                                    {(
                                      ["off", "optional", "required"] as const
                                    ).map((mode) => (
                                      <SelectItem key={mode} value={mode}>
                                        {t(
                                          `settings.company.fieldRules.modes.${mode}`,
                                        )}
                                      </SelectItem>
                                    ))}
                                  </SelectContent>
                                </Select>
                              </div>
                            ))}
                          </div>
                        )}
                      />
                    </CardContent>
                  </Card>

                  {/*
                    QADOQLASH JAVONI — katak to'r. O'chirilgan holatda javon
                    raqami erkin matn bo'lib qoladi (bugungi xatti-harakat),
                    shuning uchun to'r alohida yoqiladi.
                  */}
                  <Card>
                    <SectionHeader
                      icon={LayoutGrid}
                      title={t("settings.company.packagingRacks.title")}
                      description={t(
                        "settings.company.packagingRacks.description",
                      )}
                    />
                    <CardContent>
                      <Controller
                        control={companyForm.control}
                        name="packagingRacks"
                        render={({ field }) => {
                          const mode = field.value.mode;
                          const isLinear = mode === "linear";
                          const rows = Number(field.value.rows) || 0;
                          // Chiziqli javonda ustun yo'q — namuna ham,
                          // saqlanadigan qiymat ham 1 ustundan iborat.
                          const columns = isLinear
                            ? 1
                            : Number(field.value.columns) || 0;
                          const codes = field.value.enabled
                            ? slotCodes({ mode, rows, columns })
                            : [];
                          // Matritsada ikkita o'lcham, chiziqlida bitta
                          // («joylar soni») so'raladi.
                          const dimensions = isLinear
                            ? (["rows"] as const)
                            : (["rows", "columns"] as const);
                          return (
                            <div className="space-y-4">
                              <div className="flex flex-col gap-3 rounded-xl border border-border/60 bg-muted/20 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between">
                                <div className="min-w-0 space-y-1">
                                  <p className="text-sm font-medium leading-snug">
                                    {t(
                                      "settings.company.packagingRacks.enabled",
                                    )}
                                  </p>
                                  <p className="text-xs leading-relaxed text-muted-foreground">
                                    {t(
                                      "settings.company.packagingRacks.enabledHint",
                                    )}
                                  </p>
                                </div>
                                <Switch
                                  checked={field.value.enabled}
                                  onCheckedChange={(enabled) =>
                                    field.onChange({ ...field.value, enabled })
                                  }
                                />
                              </div>

                              {field.value.enabled ? (
                                <>
                                  <div className="flex flex-col gap-3 rounded-xl border border-border/60 bg-muted/20 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between">
                                    <div className="min-w-0 space-y-1">
                                      <p className="text-sm font-medium leading-snug">
                                        {t(
                                          "settings.company.packagingRacks.mode",
                                        )}
                                      </p>
                                      <p className="text-xs leading-relaxed text-muted-foreground">
                                        {t(
                                          `settings.company.packagingRacks.modes.${mode}Hint`,
                                        )}
                                      </p>
                                    </div>
                                    <Select
                                      value={mode}
                                      onValueChange={(next) =>
                                        field.onChange({
                                          ...field.value,
                                          mode: next as SlotLayoutMode,
                                        })
                                      }
                                    >
                                      <SelectTrigger className="w-full sm:w-56">
                                        <SelectValue />
                                      </SelectTrigger>
                                      <SelectContent>
                                        {(["grid", "linear"] as const).map(
                                          (option) => (
                                            <SelectItem
                                              key={option}
                                              value={option}
                                            >
                                              {t(
                                                `settings.company.packagingRacks.modes.${option}`,
                                              )}
                                            </SelectItem>
                                          ),
                                        )}
                                      </SelectContent>
                                    </Select>
                                  </div>

                                  <div className="grid gap-3 sm:grid-cols-2">
                                    {dimensions.map(
                                      (dimension) => (
                                        <div
                                          key={dimension}
                                          className="space-y-1.5 rounded-xl border border-border/60 bg-muted/20 px-4 py-3.5"
                                        >
                                          <p className="text-sm font-medium leading-snug">
                                            {t(
                                              `settings.company.packagingRacks.${
                                                isLinear ? "slots" : dimension
                                              }`,
                                            )}
                                          </p>
                                          <p className="text-xs leading-relaxed text-muted-foreground">
                                            {t(
                                              `settings.company.packagingRacks.${
                                                isLinear ? "slots" : dimension
                                              }Hint`,
                                            )}
                                          </p>
                                          <Input
                                            type="number"
                                            min={1}
                                            max={26}
                                            value={field.value[dimension]}
                                            onChange={(e) =>
                                              field.onChange({
                                                ...field.value,
                                                [dimension]: e.target.value,
                                              })
                                            }
                                            className="h-9 w-24"
                                          />
                                        </div>
                                      ),
                                    )}
                                  </div>

                                  {codes.length > 0 ? (
                                    <div className="space-y-2 rounded-xl border border-border/60 bg-muted/20 px-4 py-3.5">
                                      <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                                        {t(
                                          "settings.company.packagingRacks.previewTitle",
                                          { count: codes.length },
                                        )}
                                      </p>
                                      <div className="overflow-x-auto">
                                        <div
                                          className="inline-grid gap-1"
                                          style={{
                                            gridTemplateColumns: `repeat(${columns}, minmax(2.25rem, 1fr))`,
                                          }}
                                        >
                                          {codes.map((code) => (
                                            <span
                                              key={code}
                                              className="rounded-md border border-border/60 bg-background px-1.5 py-1 text-center text-[11px] font-medium text-muted-foreground"
                                            >
                                              {code}
                                            </span>
                                          ))}
                                        </div>
                                      </div>
                                    </div>
                                  ) : null}

                                  <p className="text-xs leading-relaxed text-muted-foreground">
                                    {t(
                                      "settings.company.packagingRacks.multiHint",
                                    )}
                                  </p>
                                  <p className="text-xs leading-relaxed text-muted-foreground">
                                    {t(
                                      "settings.company.packagingRacks.shrinkHint",
                                    )}
                                  </p>
                                  {rackMap?.outside?.length ? (
                                    <p className="text-xs leading-relaxed text-amber-600 dark:text-amber-500">
                                      {t(
                                        "settings.company.packagingRacks.outsideWarning",
                                        {
                                          slots: rackMap.outside
                                            .map(
                                              (slot) =>
                                                `${slot.code} (${slot.itemCount})`,
                                            )
                                            .join(", "),
                                        },
                                      )}
                                    </p>
                                  ) : null}
                                </>
                              ) : null}
                            </div>
                          );
                        }}
                      />
                    </CardContent>
                  </Card>

                  {/*
                    SEXDAGI JOY va QURITISH JOYLARI — bitta model
                    (chiziqli + «tezkor uchun»), shuning uchun bitta
                    komponent bilan chiziladi. Ikki nusxa qilib yozilsa
                    ular ajralib ketardi.
                  */}
                  <LinearSlotsCard
                    control={companyForm.control}
                    name="intakeLocations"
                    icon={MapPin}
                    group="intakeLocations"
                    outside={intakeMap?.outside}
                  />

                  <LinearSlotsCard
                    control={companyForm.control}
                    name="dryingLocations"
                    icon={Wind}
                    group="dryingLocations"
                    outside={dryingMap?.outside}
                  />

                  <LinearSlotsCard
                    control={companyForm.control}
                    name="warehouseLocations"
                    icon={Warehouse}
                    group="warehouseLocations"
                    outside={warehouseMap?.outside}
                    withExpress={false}
                  />

                  <Card>
                    <SectionHeader
                      icon={Timer}
                      title={t("settings.company.timingRules.title")}
                      description={t(
                        "settings.company.timingRules.description",
                      )}
                    />
                    <CardContent>
                      <div className="space-y-6">
                        {TIMING_GROUPS.map((group) => (
                          <div key={group.key} className="space-y-3">
                            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                              {t(
                                `settings.company.timingRules.groups.${group.key}`,
                              )}
                            </p>
                            {group.fields.map((code) => (
                              <div
                                key={code}
                                className="flex flex-col gap-3 rounded-xl border border-border/60 bg-muted/20 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between"
                              >
                                <div className="min-w-0 space-y-1">
                                  <p className="text-sm font-medium leading-snug">
                                    {t(
                                      `settings.company.timingRules.fields.${code}.label`,
                                    )}
                                  </p>
                                  <p className="text-xs leading-relaxed text-muted-foreground">
                                    {t(
                                      `settings.company.timingRules.fields.${code}.hint`,
                                    )}
                                  </p>
                                </div>
                                <div className="sm:w-44">
                                  {HOUR_FIELDS.has(code) ? (
                                    <Controller
                                      control={companyForm.control}
                                      name={`timingRules.${code}` as const}
                                      render={({ field }) => (
                                        <Select
                                          value={field.value}
                                          onValueChange={field.onChange}
                                        >
                                          <SelectTrigger className="w-full">
                                            <SelectValue />
                                          </SelectTrigger>
                                          <SelectContent>
                                            {HOUR_OPTIONS.map((option) => (
                                              <SelectItem
                                                key={option.value}
                                                value={option.value}
                                              >
                                                {option.label}
                                              </SelectItem>
                                            ))}
                                          </SelectContent>
                                        </Select>
                                      )}
                                    />
                                  ) : (
                                    <div className="flex items-center gap-2">
                                      <Input
                                        type="number"
                                        inputMode="numeric"
                                        min={TIMING_LIMITS[code]?.min}
                                        max={TIMING_LIMITS[code]?.max}
                                        className="w-full"
                                        {...companyForm.register(
                                          `timingRules.${code}` as const,
                                        )}
                                      />
                                      <span className="whitespace-nowrap text-xs text-muted-foreground">
                                        {t(
                                          `settings.company.timingRules.fields.${code}.unit`,
                                        )}
                                      </span>
                                    </div>
                                  )}
                                  {companyForm.formState.errors.timingRules?.[
                                    code
                                  ] ? (
                                    <p className="mt-1.5 text-xs text-destructive">
                                      {t(
                                        "settings.company.timingRules.range",
                                        TIMING_LIMITS[code] ?? {
                                          min: 0,
                                          max: 0,
                                        },
                                      )}
                                    </p>
                                  ) : null}
                                </div>
                              </div>
                            ))}
                          </div>
                        ))}
                      </div>
                    </CardContent>
                  </Card>

                  <Card>
                    <SectionHeader
                      icon={PhoneCall}
                      title={t("settings.company.qualityCall.title")}
                      description={t(
                        "settings.company.qualityCall.description",
                      )}
                      action={
                        <Controller
                          control={companyForm.control}
                          name="qualityCallEnabled"
                          render={({ field }) => (
                            <Switch
                              checked={field.value}
                              onCheckedChange={field.onChange}
                            />
                          )}
                        />
                      }
                    />
                  </Card>

                  <Card>
                    <SectionHeader
                      icon={Coins}
                      title={t("settings.company.waiver.title")}
                      description={t("settings.company.waiver.description")}
                    />
                    <CardContent>
                      <FormInput<CompanySettingsFormData>
                        name="waiverCommentThreshold"
                        label={t("settings.company.waiver.autoLimitLabel")}
                        hint={t("settings.company.waiver.autoLimitHint")}
                        money
                      />
                    </CardContent>
                  </Card>

                  <Button type="submit" disabled={isLoading}>
                    {isLoading
                      ? t("common.actions.saving")
                      : t("settings.company.workRulesSubmit")}
                  </Button>
                </form>
              </Form>
            </TabsContent>
          )}

          {isCompanyAdmin && (
            <TabsContent value="retention" className="mt-0">
              <Form {...companyForm}>
                <form
                  onSubmit={companyForm.handleSubmit(handleCompanySave)}
                  className="space-y-5"
                >
                  <Card>
                    <SectionHeader
                      icon={History}
                      title={t("settings.company.auditRetention.title")}
                      description={t(
                        "settings.company.auditRetention.description",
                      )}
                    />
                    <CardContent className="space-y-4">
                      <FormInput<CompanySettingsFormData>
                        name="auditRetentionDays"
                        label={t("settings.company.auditRetention.label")}
                        hint={t("settings.company.auditRetention.hint")}
                        type="number"
                      />
                      <FormInput<CompanySettingsFormData>
                        name="orderHistoryRetentionDays"
                        label={t(
                          "settings.company.orderHistoryRetention.label",
                        )}
                        hint={t("settings.company.orderHistoryRetention.hint")}
                        type="number"
                      />
                    </CardContent>
                  </Card>

                  <Button type="submit" disabled={isLoading}>
                    {isLoading
                      ? t("common.actions.saving")
                      : t("common.actions.save")}
                  </Button>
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
                  title={t("notificationSettings.title")}
                  description={t("notificationSettings.description")}
                />
                <CardContent>
                  <NotificationSettingsTab active={tab === "notifications"} />
                </CardContent>
              </Card>
            </TabsContent>
          )}

          {isCompanyAdmin && (
            <TabsContent value="telephony" className="mt-0">
              <TelephonySettingsTab />
            </TabsContent>
          )}
        </div>
      </Tabs>
    </div>
  );
}
