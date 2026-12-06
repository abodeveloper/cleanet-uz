import {
  Database,
  Bell,
  BellRing,
  Bot,
  Building2,
  CalendarCheck2,
  Wallet,
  Coins,
  CreditCard,
  History,
  KeyRound,
  MapPin,
  MessageSquare,
  MonitorSmartphone,
  PhoneCall,
  ScanFace,
  Send,
  ShieldCheck,
  Sparkles,
  Timer,
  Truck,
  User,
  UserRoundCheck,
  UsersRound,
  type LucideIcon,
} from "lucide-react";
import { InstagramGlyph } from "@/components/common/social-icons";

/**
 * Sozlamalar tuzilmasi (2026-12-04, rahbar bilan kelishilgan chizma).
 *
 * Ilgari 20 ta tab bitta ro'yxatda edi, shaxsiy sozlamalar korxonaniki bilan
 * aralash, «Ish qoidalari» esa 26 kartali bitta uzun tab. Endi:
 * - SHAXSIY sozlamalar o'ng tepadagi ism menyusidan ochiladi va Sozlamalar
 *   chap menyusida faqat o'zlari ko'rinadi (korxonaniki bilan aralashmaydi);
 * - korxona sozlamalari besh guruhda, «Ish qoidalari» — besh alohida sahifa.
 *
 * Tab qiymatlari (`?tab=`) backend bildirishnomalarida ham ishlatiladi
 * (`face-login`, `subscription`, `sms`, `company-ai`) — ularni o'zgartirmang.
 */

export interface SettingsNavItem {
  value: string;
  labelKey: string;
  icon: LucideIcon | typeof InstagramGlyph;
  /** Qidiruv shu sarlavhalar bo'yicha ham topadi (sahifadagi karta nomlari). */
  keywordKeys?: readonly string[];
}

export interface SettingsNavGroup {
  labelKey: string;
  items: readonly SettingsNavItem[];
}

const WR = "settings.company.workRulesSections";
const C = "settings.company";

export const PERSONAL_SETTINGS: readonly SettingsNavItem[] = [
  { value: "profile", labelKey: "settings.tabs.profile", icon: User },
  { value: "password", labelKey: "settings.tabs.password", icon: KeyRound },
  { value: "devices", labelKey: "settings.tabs.devices", icon: MonitorSmartphone },
  { value: "telegram", labelKey: "settings.tabs.telegram", icon: Send },
  { value: "my-notifications", labelKey: "myNotifications.tab", icon: BellRing },
];

export const PERSONAL_SETTINGS_TABS = PERSONAL_SETTINGS.map((i) => i.value);

export const WORK_RULES_TABS = [
  "rules-who",
  "rules-orders",
  "rules-places",
  "rules-control",
  "rules-logistics",
] as const;

export type WorkRulesTab = (typeof WORK_RULES_TABS)[number];

export const COMPANY_SETTINGS_GROUPS: readonly SettingsNavGroup[] = [
  {
    labelKey: "settings.groups.company",
    items: [
      { value: "company", labelKey: "settings.tabs.company", icon: Building2 },
      { value: "notifications", labelKey: "notificationSettings.tab", icon: Bell },
      // «Mijozlarga xabarlar» (2026-12-05): ilgari «Ulanishlar → SMS» edi. 2026-12-06
      // dan faqat Telegram tomoni; SMS — «SMS → Avtomatik SMS». Kalit `sms` eski
      // havolalar uchun qoldi (`?smsPaid`/`?topup` bilan kelganlari `/sms*` ga).
      {
        value: "sms",
        labelKey: "settings.tabs.sms",
        icon: MessageSquare,
        keywordKeys: ["customerMessages.channels.sms"],
      },
      // «Obuna» — faqat Cleanet obunasi. SMS puli 2026-12-06 dan «SMS → Hisob»
      // da (owner: «obuna alohida, SMS balansi boshqa narsa»); bir kun
      // «To'lovlar» bo'lib SMS bilan birga turdi — rejected.
      {
        value: "subscription",
        labelKey: "subscription.settingsTab",
        icon: Wallet,
        keywordKeys: ["subscription.tab"],
      },
    ],
  },
  {
    labelKey: "settings.groups.workRules",
    items: [
      {
        value: "rules-who",
        labelKey: `${WR}.who.title`,
        icon: UsersRound,
        keywordKeys: [
          `${C}.managerPermissions.title`,
          `${C}.leadAssign.title`,
        ],
      },
      {
        value: "rules-orders",
        labelKey: `${WR}.orders.title`,
        icon: Timer,
        keywordKeys: [
          `${C}.autoPromise.title`,
          `${C}.timingRules.title`,
          `${C}.qualityCall.title`,
          `${C}.waiver.title`,
        ],
      },
      {
        value: "rules-places",
        labelKey: `${WR}.places.title`,
        icon: MapPin,
        keywordKeys: [`${C}.fieldRules.title`, `${C}.packagingRacks.title`],
      },
      {
        value: "rules-control",
        labelKey: `${WR}.control.title`,
        icon: ShieldCheck,
        keywordKeys: [
          `${C}.itemLabels.title`,
          `${C}.pickupContract.title`,
          `${C}.internalRules.title`,
        ],
      },
      {
        value: "rules-logistics",
        labelKey: `${WR}.logistics.title`,
        icon: Truck,
        keywordKeys: [
          `${C}.navigationApp.title`,
          `${WR}.vehicleRules.title`,
        ],
      },
    ],
  },
  {
    labelKey: "settings.groups.staff",
    items: [
      { value: "attendance", labelKey: "settings.tabs.attendance", icon: CalendarCheck2 },
      { value: "payroll", labelKey: "payrollSettings.tab", icon: Coins },
    ],
  },
  {
    labelKey: "settings.groups.security",
    items: [
      { value: "face-login", labelKey: "settings.tabs.faceLogin", icon: ScanFace },
      { value: "faces", labelKey: "settings.tabs.faces", icon: UserRoundCheck },
      { value: "retention", labelKey: "settings.tabs.retention", icon: History },
    ],
  },
  {
    labelKey: "settings.groups.integrations",
    items: [
      { value: "customer-bot", labelKey: "settings.tabs.customerBot", icon: Bot },
      { value: "instagram", labelKey: "settings.tabs.instagram", icon: InstagramGlyph },
      { value: "telephony", labelKey: "settings.tabs.telephony", icon: PhoneCall },
      { value: "company-click", labelKey: "settings.tabs.companyClick", icon: CreditCard },
      { value: "company-ai", labelKey: "settings.tabs.companyAi", icon: Sparkles },
    ],
  },
];

export const PLATFORM_SETTINGS_GROUPS: readonly SettingsNavGroup[] = [
  {
    labelKey: "settings.groups.platform",
    items: [
      { value: "platform-bot", labelKey: "settings.tabs.platformBot", icon: Bot },
      // Tariflar va obuna qoidalari — «Tariflar va obuna» bo'limida; bu yerda faqat saqlash muddatlari.
      { value: "platform-data", labelKey: "settings.tabs.platformData", icon: Database },
      { value: "platform-contacts", labelKey: "settings.tabs.platformContacts", icon: PhoneCall },
      { value: "platform-ai", labelKey: "settings.tabs.platformAi", icon: Sparkles },
      { value: "platform-geo", labelKey: "settings.tabs.platformGeo", icon: MapPin },
      { value: "platform-sms", labelKey: "settings.tabs.platformSms", icon: MessageSquare },
      { value: "platform-click", labelKey: "settings.tabs.platformClick", icon: CreditCard },
      { value: "platform-meta", labelKey: "settings.tabs.platformMeta", icon: InstagramGlyph },
    ],
  },
];

/** Shaxsiy sozlamaga havola — ism menyusi va boshqa joylar uchun. */
export const personalSettingsHref = (value: string) => `/settings?tab=${value}`;

/** Qidiruvda apostrof turlari (ʻ ‘ ’ ') farq qilmasin. */
export function normalizeSearch(text: string): string {
  return text.toLowerCase().replace(/[ʻʼ‘’`']/g, "'").trim();
}
