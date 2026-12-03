import { WorkCalendarCard } from "@/components/settings/WorkCalendarCard";
import { LabelPreviewButton } from "@/components/item-labels/LabelPreviewDialog";
import { DispatchSettingsCard } from "@/components/settings/DispatchSettingsCard";
import { ServiceAreaCard } from "@/components/settings/ServiceAreaCard";
import {
  EMPTY_SERVICE_AREA_FORM,
  readServiceAreaForm,
} from "@/modules/customers/service-area";
import { useDispatchSettings, useSaveDispatchSettings } from "@/modules/dispatch";
import { downscaleImage } from '@/lib/resize-image';
import { useEffect, useRef } from "react";
import { Navigate, useSearchParams } from "react-router-dom";
import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useForm, type Control } from "react-hook-form";
import {
  Bell,
  BellRing,
  Building2,
  CalendarDays,
  Check,
  ClipboardList,
  Coins,
  History,
  MapPin,
  Navigation,
  Inbox,
  Warehouse,
  Timer,
  ImagePlus,
  KeyRound,
  MonitorSmartphone,
  Link2,
  CalendarClock,
  QrCode,
  FileSignature,
  PhoneCall,
  Settings,
  ShieldCheck,
  Archive,
  Sun,
  Trash2,
  Unlink,
  User,
  BookMarked,
  Bot,
  Loader2,
  Sparkles,
  MessageSquare,
  CreditCard,
  Zap,
  type LucideIcon,
  ScanFace,
  UserRoundCheck,
  CalendarCheck2,
  UserCog,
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
  physicalLocationIcon,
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
import { FormInput } from "@/components/forms";
import {
  PageHeader,
  CompanyLogo,
  SectionHeader,
  ChoiceRow,
  InfoCallout,
  UnsavedChangesBar,
  UserAvatar,
} from "@/components/common";
import { InstagramGlyph } from "@/components/common/social-icons";
import { NAVIGATION_APPS, resolveNavigationApp } from "@/lib/geocode";
import { PrintLocaleCard } from "@/components/settings/PrintLocaleCard";
import { resolvePrintLocale } from "@/components/item-labels/use-print-locale";
import {
  PlatformAiTab,
  PlatformBotTab,
  PlatformClickTab,
  PlatformMetaTab,
  PlatformContactsTab,
  PlatformGeoTab,
  PlatformSmsTab,
} from "@/components/platform";
import { CustomerBotTab } from "@/components/settings/CustomerBotTab";
import { Form } from "@/components/ui/form";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ActiveSessionsCard } from "@/components/users/ActiveSessionsCard";
import { SubscriptionSettingsPanel } from "@/components/subscription/SubscriptionSettingsPanel";
import { PlatformSubscriptionRulesTab } from "@/components/platform/PlatformSubscriptionRulesTab";
import { NotificationSettingsTab } from "@/components/notifications/NotificationSettingsTab";
import { CustomerSmsSettingsTab } from "@/components/notifications/CustomerSmsSettingsTab";
import { MyNotificationsTab } from "@/components/notifications/MyNotificationsTab";
import { canTuneWatchNotifications } from "@/modules/notifications";
import { TelephonySettingsTab } from "@/components/telephony/TelephonySettingsTab";
import { InstagramConnectTab } from "@/components/instagram/InstagramConnectTab";
import { CompanyClickSettingsTab } from "@/components/company-click/CompanyClickSettingsTab";
import { CompanyAiSettingsTab } from "@/components/company-ai/CompanyAiSettingsTab";
import { FaceLoginSettingsTab } from "@/components/face-auth/FaceLoginSettingsTab";
import { StaffFacesCard } from "@/components/face-auth/StaffFacesCard";
import { AttendanceSettingsTab } from "@/components/attendance/AttendanceSettingsTab";
import { PayrollRatesTab } from "@/components/payroll/PayrollRatesTab";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useTranslation, useFormatDate } from "@/i18n";
import { useLabels } from "@/i18n/useLabels";
import type { FieldMode } from "@/lib/field-rules";
import { DEFAULT_FIELD_MODES } from "@/lib/field-rules";
import {
  emptyActionForm,
  managerPermissionsForm,
  type StoredActionPermissions,
} from "@/modules/companies/action-permissions";
import { ActionPermissionMatrix } from "@/components/settings/ActionPermissionMatrix";
import {
  VehicleRulesCard,
  WorkRulesNav,
  WorkRulesSection,
} from "@/components/settings/WorkRulesSections";
import { ManagerPermissionsCard } from "@/components/settings/ManagerPermissionsCard";
import { useUrlTabs } from "@/hooks/useUrlTabs";
import { ReadinessCard } from "@/components/readiness/ReadinessCard";
import { telegramBenefitKeys } from "@/lib/telegram-bot-caps";
import { CustomerContactCard } from "@/components/settings/CustomerContactCard";
import { readContactLinksForm } from "@/modules/auth/schemas/contact-links-form";
import { readCustomerBotForm } from "@/modules/auth/schemas/customer-bot-form";

// Chap tomonda vertikal navigatsiya (desktop), mobil'da tepada gorizontal scroll.
// Active uslub asosiy sidebar bilan bir xil: yumshoq primary fon + yashil ikonka.
//
// Desktopda ro'yxat SCROLLDA QOTIB turadi (`lg:sticky`): sozlamalar kartalari
// uzun (ayniqsa «Ish qoidalari»), pastga tushgan odam esa boshqa bo'limga
// o'tish uchun butun sahifani qaytadan tepaga aylantirishi kerak bo'lardi.
// `top-20` — asosiy headerning balandligi (h-16) ustiga bir oz havo.
// Menyuning O'ZI past ekranga sig'masligi mumkin, shuning uchun balandlik
// cheklanadi va u o'z ichida aylanadi — aks holda oxirgi bandlar («Click
// to'lov») ekran ostida qolib, umuman bosib bo'lmasdi.
const settingsNavList =
  "flex w-full gap-1 overflow-x-auto rounded-xl bg-card p-1.5 shadow-[var(--shadow-card)] lg:sticky lg:top-20 lg:max-h-[calc(100vh_-_6rem)] lg:w-52 lg:shrink-0 lg:flex-col lg:overflow-y-auto lg:overflow-x-hidden lg:p-2";

const LEGACY_TAB_ALIASES = {
  platform: "platform-bot",
  // Eski ajratilgan AI tablari → bitta sozlama.
  "platform-ai-connect": "platform-ai",
  "platform-ai-limits": "platform-ai",
  // Til/tema navbar va avatar sheet'da — eski havola profilga tushadi.
  appearance: "profile",
} as const;

/** Natija sozlamada emas — eski nazorat tabi `/platform/ai` ga. */
const SETTINGS_AI_OVERSIGHT_REDIRECT = "platform-ai-oversight";

const settingsNavGroup =
  "hidden px-3 pb-1 pt-3 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground/70 first:pt-1 lg:block";

const settingsNavItem =
  "relative flex min-h-9 shrink-0 items-center gap-2.5 whitespace-nowrap rounded-lg px-3 py-2 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted/60 hover:text-foreground dark:text-foreground/60 dark:hover:bg-white/5 dark:hover:text-foreground data-[state=active]:bg-primary/10 data-[state=active]:font-medium data-[state=active]:text-foreground data-[state=active]:shadow-none [&_svg]:text-muted-foreground/60 hover:[&_svg]:text-foreground data-[state=active]:[&_svg]:text-primary lg:w-full lg:justify-start lg:before:absolute lg:before:left-0 lg:before:top-1/2 lg:before:h-5 lg:before:w-[3px] lg:before:-translate-y-1/2 lg:before:rounded-r-full lg:before:bg-primary lg:before:opacity-0 lg:before:content-[''] lg:data-[state=active]:before:opacity-100";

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
      "quality_call_delay_hours",
      "quality_call_hour",
      // Murojaat javobsiz qolsa — rahbarga xabar (0 — o'chiq).
      "lead_response_minutes",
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
  {
    // Logistika taxtasidagi «Diqqat talab qiladi» chegaralari.
    key: "logistics",
    fields: [
      "logistics_en_route_minutes",
      "logistics_in_van_minutes",
      "logistics_handover_minutes",
      "logistics_signal_minutes",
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
  quality_call_delay_hours: { min: 1, max: 72 },
  loss_investigation_days: { min: 0, max: 60 },
  lead_response_minutes: { min: 0, max: 240 },
  logistics_in_van_minutes: { min: 15, max: 720 },
  logistics_en_route_minutes: { min: 15, max: 720 },
  logistics_handover_minutes: { min: 5, max: 480 },
  logistics_signal_minutes: { min: 5, max: 240 },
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
  quality_call_delay_hours: 18,
  loss_investigation_days: 3,
  lead_response_minutes: 0,
  logistics_in_van_minutes: 120,
  logistics_en_route_minutes: 120,
  logistics_handover_minutes: 30,
  logistics_signal_minutes: 15,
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
    intake_location:
      (stored?.intake_location as FieldMode) ??
      DEFAULT_FIELD_MODES.intake_location,
    drying_location:
      (stored?.drying_location as FieldMode) ??
      DEFAULT_FIELD_MODES.drying_location,
    packaging_rack:
      (stored?.packaging_rack as FieldMode) ??
      DEFAULT_FIELD_MODES.packaging_rack,
    warehouse_location:
      (stored?.warehouse_location as FieldMode) ??
      DEFAULT_FIELD_MODES.warehouse_location,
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
 * Joy sxemasi sozlamalari — umumiy panel qobig‘i.
 * LinearSlotsCard va qadoqlash javoni bir xil uslubda chiziladi.
 */
function SlotSettingsPanel({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "overflow-hidden rounded-xl border border-border/60 bg-muted/20",
        className,
      )}
    >
      {children}
    </div>
  );
}

function SlotSettingsPanelHead({
  title,
  hint,
  trailing,
}: {
  title: string;
  hint?: string;
  trailing?: React.ReactNode;
}) {
  return (
    <div className="flex items-start justify-between gap-4 border-b border-border/50 px-4 py-3.5 dark:border-white/10">
      <div className="min-w-0 space-y-1">
        <p className="text-sm font-medium leading-snug tracking-tight">{title}</p>
        {hint ? (
          <p className="text-xs leading-relaxed text-muted-foreground">{hint}</p>
        ) : null}
      </div>
      {trailing ? <div className="shrink-0 pt-0.5">{trailing}</div> : null}
    </div>
  );
}

function SlotCodeChip({
  code,
  active,
  onClick,
  interactive,
}: {
  code: string;
  active?: boolean;
  onClick?: () => void;
  interactive?: boolean;
}) {
  const className = cn(
    "inline-flex h-9 min-w-9 items-center justify-center rounded-md border px-2.5 text-xs font-semibold tabular-nums tracking-wide shadow-sm transition-colors",
    active
      ? "border-amber-500/50 bg-amber-500/20 text-amber-900 ring-1 ring-amber-500/25 dark:text-amber-200"
      : "border-border bg-card text-foreground dark:border-white/18 dark:bg-background",
    interactive &&
      !active &&
      "hover:border-primary/40 hover:bg-primary/5 hover:text-foreground",
    interactive && active && "hover:bg-amber-500/30",
  );

  if (interactive && onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        aria-pressed={active}
        className={className}
      >
        {code}
      </button>
    );
  }

  return <span className={className}>{code}</span>;
}

function SlotOutsideCallout({ message }: { message: string }) {
  return <InfoCallout tone="warning">{message}</InfoCallout>;
}

/**
 * Chiziqli joylar kartasi — sexdagi joy, quritish va ombor.
 * Ko‘rinish tanlovi yo‘q (har doim chiziqli). `withExpress` — tezkor joylar.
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
                <SlotSettingsPanel>
                  <SlotSettingsPanelHead
                    title={t(key("enabled"))}
                    hint={t(key("enabledHint"))}
                    trailing={
                      <Switch
                        checked={field.value.enabled}
                        onCheckedChange={(enabled) =>
                          field.onChange({ ...field.value, enabled })
                        }
                      />
                    }
                  />
                </SlotSettingsPanel>

                {field.value.enabled ? (
                  <>
                    <SlotSettingsPanel>
                      <SlotSettingsPanelHead
                        title={t(key("slots"))}
                        hint={t(key("slotsHint"))}
                      />
                      <div className="space-y-3 px-4 py-4">
                        <div className="flex flex-wrap items-end gap-3">
                          <div className="space-y-1.5">
                            <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                              {t(key("slotsCountLabel"))}
                            </p>
                            <Input
                              type="number"
                              min={1}
                              max={26}
                              value={field.value.rows}
                              onChange={(e) =>
                                field.onChange({
                                  ...field.value,
                                  rows: e.target.value,
                                })
                              }
                              className="h-11 w-28 text-base font-semibold tabular-nums"
                            />
                          </div>
                          {codes.length > 0 ? (
                            <div className="min-w-0 flex-1 space-y-1.5">
                              <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                                {t(key("previewLabel"), { count: codes.length })}
                              </p>
                              <div className="flex flex-wrap gap-1.5">
                                {codes.map((code) => (
                                  <SlotCodeChip key={code} code={code} />
                                ))}
                              </div>
                            </div>
                          ) : null}
                        </div>
                        <p className="text-xs leading-relaxed text-muted-foreground">
                          {t(key("multiHint"))}
                        </p>
                      </div>
                    </SlotSettingsPanel>

                    {withExpress && codes.length > 0 ? (
                      <SlotSettingsPanel>
                        <div className="border-b border-border/50 px-4 py-3.5 dark:border-white/10">
                          <div className="flex items-start gap-2.5">
                            <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-md bg-amber-500/15 text-amber-700 dark:text-amber-300">
                              <Zap className="size-3.5" strokeWidth={2} />
                            </span>
                            <div className="min-w-0 space-y-1">
                              <p className="text-sm font-medium leading-snug tracking-tight">
                                {t(key("expressTitle"))}
                              </p>
                              <p className="text-xs leading-relaxed text-muted-foreground">
                                {t(key("expressHint"))}
                              </p>
                            </div>
                          </div>
                        </div>
                        <div className="flex flex-wrap gap-1.5 px-4 py-4">
                          {codes.map((code) => (
                            <SlotCodeChip
                              key={code}
                              code={code}
                              interactive
                              active={field.value.express.includes(code)}
                              onClick={() => toggleExpress(code)}
                            />
                          ))}
                        </div>
                      </SlotSettingsPanel>
                    ) : null}

                    {outside?.length ? (
                      <SlotOutsideCallout
                        message={t(
                          "settings.company.packagingRacks.outsideWarning",
                          {
                            slots: outside
                              .map((slot) => `${slot.code} (${slot.itemCount})`)
                              .join(", "),
                          },
                        )}
                      />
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
  const [searchParams] = useSearchParams();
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
  // Shaxsiy sozlama faqat KUZATUVCHI xabar oladigan rollarga ma'noli:
  // haydovchi/yuvuvchi faqat o'z vazifasini oladi, u o'chirilmaydi.
  const canTuneNotifications = canTuneWatchNotifications(user?.role);
  const settingsTabs = isCompanyAdmin
    ? ([
        "profile",
        "password",
        "devices",
        "telegram",
        "my-notifications",
        "company",
        "work-rules",
        "retention",
        "faces",
        "face-login",
        "attendance",
        "payroll",
        "notifications",
        "subscription",
        "customer-bot",
        "instagram",
        "sms",
        "telephony",
        "company-click",
        "company-ai",
      ] as const)
    : isSuperAdmin
      ? ([
          "profile",
          "password",
          "devices",
          "telegram",
          "platform-bot",
          "platform-contacts",
          "platform-rules",
          "platform-ai",
          "platform-geo",
          "platform-sms",
          "platform-click",
          "platform-meta",
        ] as const)
      : ([
          "profile",
          "password",
          "devices",
          "telegram",
          "my-notifications",
        ] as const);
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
  const { data: dispatchSettings } = useDispatchSettings(isCompanyAdmin);
  const saveDispatch = useSaveDispatchSettings();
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
      contactLinks: readContactLinksForm(),
      workshopLocation: null,
      workshopLocationTouched: false,
      workCalendarTouched: false,
      navigationApp: "yandex",
      leadAutoAssign: false,
      printLocale: "uz-Latn",
      serviceArea: EMPTY_SERVICE_AREA_FORM,
      waiverMaxAmount: "",
      waiverCommentThreshold: "",
      qualityCallEnabled: true,
      autoPromiseEnabled: true,
      internalRulesEnabled: true,
      itemLabelsEnabled: false,
      pickupContractRequired: false,
      itemLabelBadLimit: 10,
      itemLabelBadWindowMinutes: 10,
      managerPermissions: managerPermissionsForm(),
      intakePermissions: emptyActionForm(),
      warehouseDispatchPermissions: emptyActionForm(
        undefined,
        "warehouse_dispatch",
      ),
      urgentPermissions: emptyActionForm(undefined, "order_mark_urgent"),
      expenseApprovePermissions: emptyActionForm(undefined, "expense_approve"),
      lossResolvePermissions: emptyActionForm(undefined, "loss_resolve"),
      itemLabelReissuePermissions: emptyActionForm(undefined, "item_label_reissue"),
      itemRemovePermissions: emptyActionForm(undefined, "order_item_remove"),
      rulesEditPermissions: emptyActionForm(undefined, "rules_edit"),
      vehicleManagePermissions: emptyActionForm(undefined, "vehicle_manage"),
      vehicleEnginePermissions: emptyActionForm(
        undefined,
        "vehicle_engine_control",
      ),
      promotionsManagePermissions: emptyActionForm(
        undefined,
        "promotions_manage",
      ),
      customerGiftPermissions: emptyActionForm(undefined, "customer_gift"),
      fieldRules: {
        intake_location: DEFAULT_FIELD_MODES.intake_location,
        drying_location: DEFAULT_FIELD_MODES.drying_location,
        packaging_rack: DEFAULT_FIELD_MODES.packaging_rack,
        warehouse_location: DEFAULT_FIELD_MODES.warehouse_location,
      },
      packagingRacks: readPackagingRacks(),
      dryingLocations: readDryingLocations(),
      intakeLocations: readDryingLocations(),
      warehouseLocations: readDryingLocations(),
      timingRules: readTimingRules(),
      customerBot: readCustomerBotForm(),
      auditRetentionDays: "365",
      orderHistoryRetentionDays: "0",
      attendancePhotoRetentionDays: "90",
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
        contactLinks: readContactLinksForm(companyInfo.contactLinks),
        workshopLocation: companyInfo.workshopLocation ?? null,
        workCalendar: companyInfo.workCalendar
          ? {
              workDays: companyInfo.workCalendar.workDays,
              holidays: companyInfo.workCalendar.holidays,
            }
          : undefined,
        navigationApp: resolveNavigationApp(companyInfo.navigationApp),
        leadAutoAssign: companyInfo.leadAutoAssign === true,
        printLocale: resolvePrintLocale(companyInfo.printLocale),
        serviceArea: readServiceAreaForm(companyInfo.serviceArea),
        workshopLocationTouched: false,
      workCalendarTouched: false,
        waiverMaxAmount: companyInfo.waiverMaxAmount ?? "",
        waiverCommentThreshold: companyInfo.waiverCommentThreshold ?? "",
        qualityCallEnabled: companyInfo.qualityCallEnabled ?? true,
        autoPromiseEnabled: companyInfo.autoPromiseEnabled ?? true,
        internalRulesEnabled: companyInfo.internalRulesEnabled ?? true,
        itemLabelsEnabled: companyInfo.itemLabelsEnabled ?? false,
        pickupContractRequired: companyInfo.pickupContractRequired ?? false,
        itemLabelBadLimit: companyInfo.itemLabelBadLimit ?? 10,
        itemLabelBadWindowMinutes: companyInfo.itemLabelBadWindowMinutes ?? 10,
        managerPermissions: managerPermissionsForm(
          companyInfo.actionPermissions as StoredActionPermissions,
        ),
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
        itemLabelReissuePermissions: emptyActionForm(
          companyInfo.actionPermissions as StoredActionPermissions,
          "item_label_reissue",
        ),
        itemRemovePermissions: emptyActionForm(
          companyInfo.actionPermissions as StoredActionPermissions,
          "order_item_remove",
        ),
        rulesEditPermissions: emptyActionForm(
          companyInfo.actionPermissions as StoredActionPermissions,
          "rules_edit",
        ),
        vehicleManagePermissions: emptyActionForm(
          companyInfo.actionPermissions as StoredActionPermissions,
          "vehicle_manage",
        ),
        vehicleEnginePermissions: emptyActionForm(
          companyInfo.actionPermissions as StoredActionPermissions,
          "vehicle_engine_control",
        ),
        promotionsManagePermissions: emptyActionForm(
          companyInfo.actionPermissions as StoredActionPermissions,
          "promotions_manage",
        ),
        customerGiftPermissions: emptyActionForm(
          companyInfo.actionPermissions as StoredActionPermissions,
          "customer_gift",
        ),
        fieldRules: readFieldRules(companyInfo.fieldRules),
        packagingRacks: readPackagingRacks(companyInfo.packagingRacks),
        dryingLocations: readDryingLocations(companyInfo.dryingLocations),
        intakeLocations: readDryingLocations(companyInfo.intakeLocations),
        warehouseLocations: readDryingLocations(
          companyInfo.warehouseLocations,
        ),
        timingRules: readTimingRules(companyInfo.timingRules),
        customerBot: readCustomerBotForm(companyInfo.customerBotSettings),
        auditRetentionDays: String(companyInfo.auditRetentionDays ?? 365),
        orderHistoryRetentionDays: String(
          companyInfo.orderHistoryRetentionDays ?? 0,
        ),
        attendancePhotoRetentionDays: String(
          companyInfo.attendancePhotoRetentionDays ?? 90,
        ),
        telegramBotUsername: companyInfo.telegramBotUsername ?? "",
        telegramBotDescription: companyInfo.telegramBotDescription ?? "",
        telegramBotToken: "",
        telegramWebhookSecret: "",
        // Taqsimlash alohida so'rov bilan keladi. `resetField` bu yerda
        // YARAMAYDI: tab ochilmaguncha maydon ro'yxatdan o'tmagan bo'ladi va
        // u jim hech narsa qilmaydi — karta bo'sh qiymat bilan umuman
        // chizilmay qolgan edi. Shuning uchun ikkala so'rov ham shu bitta
        // `reset` ga kiradi.
        dispatchRules: dispatchSettings ?? null,
      });
    }
  }, [companyInfo, dispatchSettings, companyForm]);

  const handleProfileSave = async (data: ProfileFormData) => {
    await updateProfile.mutateAsync(data);
  };

  const handlePasswordSave = async (data: PasswordChangeFormData) => {
    await changePassword.mutateAsync(data);
    passwordForm.reset();
  };

  /**
   * «Ish qoidalari» da saqlash BITTA: taqsimlash alohida endpointga ketadi,
   * qolgani korxona so'roviga. Faqat taqsimlash o'zgargan bo'lsa korxona
   * so'rovi yuborilmaydi (bot va boshqa sozlamalar bekorga qayta yozilmasin).
   */
  const handleCompanySave = async ({
    dispatchRules,
    ...company
  }: CompanySettingsFormData) => {
    const dirty = Object.keys(companyForm.formState.dirtyFields);
    const dispatchDirty = dirty.includes("dispatchRules");
    if (dispatchDirty && dispatchRules) {
      await saveDispatch.mutateAsync(dispatchRules);
    }
    if (!dispatchDirty || dirty.length > 1) {
      await updateCompany.mutateAsync(company);
    }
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
    // Telefon surati 2 MB chegaradan katta bo'ladi — yuklashdan oldin
    // kichraytiriladi (profil rasmi baribir kichik doirada ko'rinadi).
    await uploadAvatar.mutateAsync(await downscaleImage(file));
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
      (updateCompany.isPending || saveDispatch.isPending));

  const isTelegramLinkBusy =
    createTelegramLink.isPending || unlinkTelegram.isPending;
  const isCustomerBotSaving = updateCompany.isPending && tab === "customer-bot";

  // AI natijasi sozlamada emas — eski tabni alohida sahifaga yo‘naltiramiz.
  if (searchParams.get("tab") === SETTINGS_AI_OVERSIGHT_REDIRECT) {
    return <Navigate to="/platform/ai" replace />;
  }

  return (
    <div className="mx-auto max-w-full space-y-6">
      <PageHeader
        title={t("settings.title")}
        description={t("settings.description")}
        icon={Settings}
      />

      {/* Sidebar badge'i shu yerga olib keladi — nima sozlanmagani ko'rinsin. */}
      {isCompanyAdmin && <ReadinessCard />}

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
          <TabsTrigger value="devices" className={settingsNavItem}>
            <MonitorSmartphone className="size-4 shrink-0" />
            {t("settings.tabs.devices")}
          </TabsTrigger>
          <TabsTrigger value="telegram" className={settingsNavItem}>
            <Link2 className="size-4 shrink-0" />
            {t("settings.tabs.telegram")}
          </TabsTrigger>
          {canTuneNotifications && (
            <TabsTrigger value="my-notifications" className={settingsNavItem}>
              <BellRing className="size-4 shrink-0" />
              {t("myNotifications.tab")}
            </TabsTrigger>
          )}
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
            <TabsTrigger value="faces" className={settingsNavItem}>
              <UserRoundCheck className="size-4 shrink-0" />
              {t("settings.tabs.faces")}
            </TabsTrigger>
          )}
          {isCompanyAdmin && (
            <TabsTrigger value="face-login" className={settingsNavItem}>
              <ScanFace className="size-4 shrink-0" />
              {t("settings.tabs.faceLogin")}
            </TabsTrigger>
          )}
          {isCompanyAdmin && (
            <TabsTrigger value="attendance" className={settingsNavItem}>
              <CalendarCheck2 className="size-4 shrink-0" />
              {t("settings.tabs.attendance")}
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
            <TabsTrigger value="instagram" className={settingsNavItem}>
              <InstagramGlyph className="size-4 shrink-0" />
              {t("settings.tabs.instagram")}
            </TabsTrigger>
          )}
          {isCompanyAdmin && (
            <TabsTrigger value="sms" className={settingsNavItem}>
              <MessageSquare className="size-4 shrink-0" />
              {t("settings.tabs.sms")}
            </TabsTrigger>
          )}
          {isCompanyAdmin && (
            <TabsTrigger value="telephony" className={settingsNavItem}>
              <PhoneCall className="size-4 shrink-0" />
              {t("settings.tabs.telephony")}
            </TabsTrigger>
          )}
          {isCompanyAdmin && (
            <TabsTrigger value="company-click" className={settingsNavItem}>
              <CreditCard className="size-4 shrink-0" />
              {t("settings.tabs.companyClick")}
            </TabsTrigger>
          )}
          {isCompanyAdmin && (
            <TabsTrigger value="company-ai" className={settingsNavItem}>
              <Sparkles className="size-4 shrink-0" />
              {t("settings.tabs.companyAi")}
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
          {isSuperAdmin && (
            <TabsTrigger value="platform-geo" className={settingsNavItem}>
              <MapPin className="size-4 shrink-0" />
              {t("settings.tabs.platformGeo")}
            </TabsTrigger>
          )}
          {isSuperAdmin && (
            <TabsTrigger value="platform-sms" className={settingsNavItem}>
              <MessageSquare className="size-4 shrink-0" />
              {t("settings.tabs.platformSms")}
            </TabsTrigger>
          )}
          {isSuperAdmin && (
            <TabsTrigger value="platform-click" className={settingsNavItem}>
              <CreditCard className="size-4 shrink-0" />
              {t("settings.tabs.platformClick")}
            </TabsTrigger>
          )}
          {isSuperAdmin && (
            <TabsTrigger value="platform-meta" className={settingsNavItem}>
              <InstagramGlyph className="size-4 shrink-0" />
              {t("settings.tabs.platformMeta")}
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
                    accept="image/*"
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
                      <span className="shrink-0 whitespace-nowrap rounded-full bg-primary/10 px-2.5 py-0.5 text-xs font-semibold text-primary">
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

          <TabsContent value="devices" className="mt-0">
            <ActiveSessionsCard owner={{ kind: "me" }} />
          </TabsContent>

          {canTuneNotifications && (
            <TabsContent value="my-notifications" className="mt-0">
              <Card>
                <SectionHeader
                  icon={BellRing}
                  title={t("myNotifications.title")}
                  description={t("myNotifications.description")}
                />
                <CardContent>
                  <MyNotificationsTab active={tab === "my-notifications"} />
                </CardContent>
              </Card>
            </TabsContent>
          )}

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

          {isSuperAdmin && (
            <TabsContent value="platform-geo" className="mt-0">
              <PlatformGeoTab />
            </TabsContent>
          )}

          {isSuperAdmin && (
            <TabsContent value="platform-sms" className="mt-0">
              <PlatformSmsTab />
            </TabsContent>
          )}

          {isSuperAdmin && (
            <TabsContent value="platform-click" className="mt-0">
              <PlatformClickTab />
            </TabsContent>
          )}

          {isSuperAdmin && (
            <TabsContent value="platform-meta" className="mt-0">
              <PlatformMetaTab />
            </TabsContent>
          )}

          {isCompanyAdmin && (
            <TabsContent value="subscription" className="mt-0">
              <SubscriptionSettingsPanel />
            </TabsContent>
          )}

          {isCompanyAdmin && (
            <TabsContent value="customer-bot" className="mt-0">
              <CustomerBotTab
                form={companyForm}
                companyInfo={companyInfo}
                saving={isCustomerBotSaving}
                onSubmit={handleCompanySave}
              />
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
                          hint={t("settings.company.phoneHint")}
                          phone
                        />
                      </div>
                    </CardContent>
                  </Card>

                  {/* Mijoz ko'radigan aloqa — alohida karta, telefonlar bitta ro'yxatda. */}
                  <CustomerContactCard form={companyForm} />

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
                  className="space-y-8"
                >
                  <WorkRulesNav />

                  <WorkRulesSection id="who">
                    <ActionPermissionMatrix
                      control={companyForm.control}
                      itemLabelsEnabled={companyForm.watch("itemLabelsEnabled")}
                    />

                    <Card>
                      <SectionHeader
                        icon={UserCog}
                        title={t("settings.company.managerPermissions.title")}
                        description={t(
                          "settings.company.managerPermissions.description",
                        )}
                      />
                      <CardContent>
                        <Controller
                          control={companyForm.control}
                          name="managerPermissions"
                          render={({ field }) => (
                            <ManagerPermissionsCard
                              value={field.value}
                              onChange={field.onChange}
                            />
                          )}
                        />
                      </CardContent>
                    </Card>

                    {/* Murojaatlarni kim oladi — operator o'zi yoki tizim. */}
                    <Card>
                      <SectionHeader
                        icon={Inbox}
                        title={t("settings.company.leadAssign.title")}
                        description={t("settings.company.leadAssign.description")}
                      />
                      <CardContent>
                        <Controller
                          control={companyForm.control}
                          name="leadAutoAssign"
                          render={({ field }) => (
                            <div role="radiogroup" className="space-y-2">
                              {([false, true] as const).map((on) => (
                                <ChoiceRow
                                  key={String(on)}
                                  checked={(field.value ?? false) === on}
                                  title={t(`settings.company.leadAssign.${on ? "auto" : "claim"}`)}
                                  hint={t(`settings.company.leadAssign.${on ? "autoHint" : "claimHint"}`)}
                                  onSelect={() => field.onChange(on)}
                                />
                              ))}
                            </div>
                          )}
                        />
                      </CardContent>
                    </Card>
                  </WorkRulesSection>

                  <WorkRulesSection id="orders">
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
                        icon={Timer}
                        title={t("settings.company.timingRules.title")}
                        description={t(
                          "settings.company.timingRules.description",
                        )}
                      />
                      <CardContent>
                        <div className="space-y-4">
                          {TIMING_GROUPS.map((group) => {
                            const GroupIcon =
                              group.key === "promise"
                                ? CalendarClock
                                : group.key === "workshop"
                                  ? Sun
                                  : group.key === "reminders"
                                    ? Bell
                                    : Zap;
                            return (
                              <SlotSettingsPanel key={group.key}>
                                <div className="flex items-center gap-2.5 border-b border-border/50 px-4 py-3 dark:border-white/10">
                                  <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                                    <GroupIcon
                                      className="size-4"
                                      strokeWidth={1.75}
                                    />
                                  </span>
                                  <p className="text-sm font-medium tracking-tight">
                                    {t(
                                      `settings.company.timingRules.groups.${group.key}`,
                                    )}
                                  </p>
                                </div>
                                <div className="divide-y divide-border/50 dark:divide-white/10">
                                  {group.fields.map((code) => (
                                    <div
                                      key={code}
                                      className="flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between"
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
                                      <div className="shrink-0 sm:w-44">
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
                                              className="h-10 w-full font-semibold tabular-nums"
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
                                        {companyForm.formState.errors
                                          .timingRules?.[code] ? (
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
                              </SlotSettingsPanel>
                            );
                          })}
                        </div>
                      </CardContent>
                    </Card>

                    {companyInfo?.workCalendar ? (
                      <WorkCalendarCard
                        value={
                          companyForm.watch("workCalendar") ?? {
                            workDays: companyInfo.workCalendar.workDays,
                            holidays: companyInfo.workCalendar.holidays,
                          }
                        }
                        onChange={(next) => {
                          companyForm.setValue("workCalendar", next, {
                            shouldDirty: true,
                          });
                          companyForm.setValue("workCalendarTouched", true);
                        }}
                      />
                    ) : null}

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
                  </WorkRulesSection>

                  <WorkRulesSection id="places">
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
                              {LOCATION_FIELDS.map((code) => {
                                const Icon = physicalLocationIcon(code);
                                return (
                                <div
                                  key={code}
                                  className="flex flex-col gap-3 rounded-xl border border-border/60 bg-muted/20 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between"
                                >
                                  <div className="flex min-w-0 items-start gap-3">
                                    <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                                      <Icon className="size-4" strokeWidth={1.75} />
                                    </div>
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
                                );
                              })}
                            </div>
                          )}
                        />
                      </CardContent>
                    </Card>

                    {/*
                      Oqim tartibi: sex → quritish → qadoqlash → ombor.
                      Sex/quritish/ombor — chiziqli model (LinearSlotsCard).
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
                      icon={Sun}
                      group="dryingLocations"
                      outside={dryingMap?.outside}
                    />

                    {/*
                      QADOQLASH JAVONI — katak to'r. O'chirilgan holatda javon
                      raqami erkin matn bo'lib qoladi (bugungi xatti-harakat),
                      shuning uchun to'r alohida yoqiladi.
                    */}
                    <Card>
                      <SectionHeader
                        icon={Archive}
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
                                <SlotSettingsPanel>
                                  <SlotSettingsPanelHead
                                    title={t(
                                      "settings.company.packagingRacks.enabled",
                                    )}
                                    hint={t(
                                      "settings.company.packagingRacks.enabledHint",
                                    )}
                                    trailing={
                                      <Switch
                                        checked={field.value.enabled}
                                        onCheckedChange={(enabled) =>
                                          field.onChange({
                                            ...field.value,
                                            enabled,
                                          })
                                        }
                                      />
                                    }
                                  />
                                </SlotSettingsPanel>
                                {field.value.enabled ? (
                                  <>
                                    <SlotSettingsPanel>
                                      <SlotSettingsPanelHead
                                        title={t(
                                          "settings.company.packagingRacks.mode",
                                        )}
                                        hint={t(
                                          `settings.company.packagingRacks.modes.${mode}Hint`,
                                        )}
                                        trailing={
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
                                              {(
                                                ["grid", "linear"] as const
                                              ).map((option) => (
                                                <SelectItem
                                                  key={option}
                                                  value={option}
                                                >
                                                  {t(
                                                    `settings.company.packagingRacks.modes.${option}`,
                                                  )}
                                                </SelectItem>
                                              ))}
                                            </SelectContent>
                                          </Select>
                                        }
                                      />
                                    </SlotSettingsPanel>
                                    <div
                                      className={cn(
                                        "grid gap-3",
                                        isLinear ? "sm:grid-cols-1" : "sm:grid-cols-2",
                                      )}
                                    >
                                      {dimensions.map((dimension) => (
                                        <SlotSettingsPanel key={dimension}>
                                          <SlotSettingsPanelHead
                                            title={t(
                                              `settings.company.packagingRacks.${
                                                isLinear ? "slots" : dimension
                                              }`,
                                            )}
                                            hint={t(
                                              `settings.company.packagingRacks.${
                                                isLinear ? "slots" : dimension
                                              }Hint`,
                                            )}
                                          />
                                          <div className="px-4 py-4">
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
                                              className="h-11 w-28 text-base font-semibold tabular-nums"
                                            />
                                          </div>
                                        </SlotSettingsPanel>
                                      ))}
                                    </div>
                                    {codes.length > 0 ? (
                                      <SlotSettingsPanel>
                                        <SlotSettingsPanelHead
                                          title={t(
                                            "settings.company.packagingRacks.previewTitle",
                                            { count: codes.length },
                                          )}
                                          hint={t(
                                            "settings.company.packagingRacks.multiHint",
                                          )}
                                        />
                                        <div className="overflow-x-auto px-4 py-4">
                                          <div
                                            className="inline-grid gap-1.5"
                                            style={{
                                              gridTemplateColumns: `repeat(${columns}, minmax(2.25rem, 1fr))`,
                                            }}
                                          >
                                            {codes.map((code) => (
                                              <SlotCodeChip
                                                key={code}
                                                code={code}
                                              />
                                            ))}
                                          </div>
                                        </div>
                                      </SlotSettingsPanel>
                                    ) : null}
                                    <p className="text-xs leading-relaxed text-muted-foreground">
                                      {t(
                                        "settings.company.packagingRacks.shrinkHint",
                                      )}
                                    </p>
                                    {rackMap?.outside?.length ? (
                                      <SlotOutsideCallout
                                        message={t(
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
                                      />
                                    ) : null}
                                  </>
                                ) : null}
                              </div>
                            );
                          }}
                        />
                      </CardContent>
                    </Card>

                    <LinearSlotsCard
                      control={companyForm.control}
                      name="warehouseLocations"
                      icon={Warehouse}
                      group="warehouseLocations"
                      outside={warehouseMap?.outside}
                      withExpress={false}
                    />
                  </WorkRulesSection>

                  <WorkRulesSection id="control">
                    <Card>
                      <SectionHeader
                        icon={QrCode}
                        title={t("settings.company.itemLabels.title")}
                        description={t("settings.company.itemLabels.description")}
                        action={
                          <Controller
                            control={companyForm.control}
                            name="itemLabelsEnabled"
                            render={({ field }) => (
                              <Switch
                                checked={field.value}
                                onCheckedChange={field.onChange}
                              />
                            )}
                          />
                        }
                      >
                        <LabelPreviewButton />
                      </SectionHeader>
                      {companyForm.watch("itemLabelsEnabled") ? (
                        <CardContent className="space-y-5">
                          <Controller
                            control={companyForm.control}
                            name="itemLabelBadLimit"
                            render={({ field }) => (
                              <div className="space-y-3">
                                <div className="flex items-start justify-between gap-4">
                                  <div>
                                    <p className="text-sm font-medium">
                                      {t("settings.company.itemLabels.lockTitle")}
                                    </p>
                                    <p className="text-sm text-muted-foreground">
                                      {t("settings.company.itemLabels.lockHint")}
                                    </p>
                                  </div>
                                  <Switch
                                    checked={field.value > 0}
                                    onCheckedChange={(on) => field.onChange(on ? 10 : 0)}
                                  />
                                </div>
                                {field.value > 0 ? (
                                  <div className="grid gap-3 sm:grid-cols-2">
                                    <div className="space-y-1.5">
                                      <Label htmlFor="label-bad-limit">
                                        {t("settings.company.itemLabels.lockLimit")}
                                      </Label>
                                      <Input
                                        id="label-bad-limit"
                                        type="number"
                                        min={1}
                                        max={100}
                                        value={field.value}
                                        onChange={(e) =>
                                          field.onChange(
                                            Math.min(100, Math.max(1, Number(e.target.value) || 1)),
                                          )
                                        }
                                      />
                                    </div>
                                    <Controller
                                      control={companyForm.control}
                                      name="itemLabelBadWindowMinutes"
                                      render={({ field: minutes }) => (
                                        <div className="space-y-1.5">
                                          <Label htmlFor="label-bad-window">
                                            {t("settings.company.itemLabels.lockMinutes")}
                                          </Label>
                                          <Input
                                            id="label-bad-window"
                                            type="number"
                                            min={1}
                                            max={1440}
                                            value={minutes.value}
                                            onChange={(e) =>
                                              minutes.onChange(
                                                Math.min(1440, Math.max(1, Number(e.target.value) || 1)),
                                              )
                                            }
                                          />
                                        </div>
                                      )}
                                    />
                                  </div>
                                ) : null}
                              </div>
                            )}
                          />
                        </CardContent>
                      ) : null}
                    </Card>

                    <Card>
                      <SectionHeader
                        icon={FileSignature}
                        title={t("settings.company.pickupContract.title")}
                        description={t("settings.company.pickupContract.description")}
                        action={
                          <Controller
                            control={companyForm.control}
                            name="pickupContractRequired"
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

                    {/* Chek va yorliq tili — korxonaniki, xodim interfeysidan mustaqil. */}
                    <Controller
                      control={companyForm.control}
                      name="printLocale"
                      render={({ field }) => (
                        <PrintLocaleCard
                          value={field.value ?? "uz-Latn"}
                          onChange={field.onChange}
                        />
                      )}
                    />
                  </WorkRulesSection>

                  <WorkRulesSection id="logistics">
                    {/* Buyurtmalarni haydovchilarga taqsimlash — umumiy saqlash bilan. */}
                    <Controller
                      control={companyForm.control}
                      name="dispatchRules"
                      render={({ field }) => (
                        <DispatchSettingsCard
                          value={field.value}
                          onChange={field.onChange}
                        />
                      )}
                    />

                    {/*
                    «Yo'l» tugmasi — tashqi ilovaga havola, Cleanet ichidagi
                    xarita emas. Haydovchi kartalari, mijozlar xaritasi va
                    botdan kelgan so'rovlar shu sozlamaga qaraydi.
                  */}
                    <Card>
                      <SectionHeader
                        icon={Navigation}
                        title={t("settings.company.navigationApp.title")}
                        description={t(
                          "settings.company.navigationApp.description",
                        )}
                      />
                      <CardContent>
                        <Controller
                          control={companyForm.control}
                          name="navigationApp"
                          render={({ field }) => (
                            <div role="radiogroup" className="space-y-2">
                              {NAVIGATION_APPS.map((app) => (
                                <ChoiceRow
                                  key={app}
                                  checked={(field.value ?? "yandex") === app}
                                  title={t(
                                    `settings.company.navigationApp.${app}`,
                                  )}
                                  hint={t(
                                    `settings.company.navigationApp.${app}Hint`,
                                  )}
                                  onSelect={() => field.onChange(app)}
                                />
                              ))}
                            </div>
                          )}
                        />
                      </CardContent>
                    </Card>

                    {/* Xizmat hududi — xodimni to'smaydi, faqat aytadi. */}
                    <Controller
                      control={companyForm.control}
                      name="serviceArea"
                      render={({ field }) => (
                        <ServiceAreaCard
                          value={field.value}
                          onChange={field.onChange}
                          hasWorkshopPoint={Boolean(companyInfo?.workshopLocation)}
                        />
                      )}
                    />

                    <VehicleRulesCard />
                  </WorkRulesSection>

                  {/* Sahifa uzun — «Saqlash» eng pastda ko'rinmay qolardi.
                      Panel o'zgarish bo'lsa ekran pastida yopishib turadi. */}
                  {companyForm.formState.isDirty && (
                    <UnsavedChangesBar
                      saving={isLoading}
                      onCancel={() => companyForm.reset()}
                    />
                  )}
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
                      <FormInput<CompanySettingsFormData>
                        name="attendancePhotoRetentionDays"
                        label={t(
                          "settings.company.attendancePhotoRetention.label",
                        )}
                        hint={t(
                          "settings.company.attendancePhotoRetention.hint",
                        )}
                        type="number"
                      />
                      <Button type="submit" disabled={isLoading}>
                        {isLoading
                          ? t("common.actions.saving")
                          : t("common.actions.save")}
                      </Button>
                    </CardContent>
                  </Card>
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
            <TabsContent value="instagram" className="mt-0">
              <InstagramConnectTab />
            </TabsContent>
          )}

          {isCompanyAdmin && (
            <TabsContent value="sms" className="mt-0">
              <CustomerSmsSettingsTab active={tab === "sms"} />
            </TabsContent>
          )}

          {isCompanyAdmin && (
            <TabsContent value="telephony" className="mt-0">
              <TelephonySettingsTab />
            </TabsContent>
          )}

          {isCompanyAdmin && (
            <TabsContent value="faces" className="mt-0">
              <StaffFacesCard />
            </TabsContent>
          )}

          {isCompanyAdmin && (
            <TabsContent value="face-login" className="mt-0">
              <FaceLoginSettingsTab />
            </TabsContent>
          )}

          {isCompanyAdmin && (
            <TabsContent value="attendance" className="mt-0">
              <AttendanceSettingsTab />
            </TabsContent>
          )}

          {isCompanyAdmin && (
            <TabsContent value="company-click" className="mt-0">
              <CompanyClickSettingsTab />
            </TabsContent>
          )}

          {isCompanyAdmin && (
            <TabsContent value="company-ai" className="mt-0">
              <CompanyAiSettingsTab />
            </TabsContent>
          )}
        </div>
      </Tabs>
    </div>
  );
}
