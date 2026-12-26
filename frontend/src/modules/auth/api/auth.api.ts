import type { LeadDeclineReasons } from '@/modules/order-requests/utils/decline-reasons';
import type { AddonPricing } from '@/modules/services/utils/addon-pricing';
import { serializeServiceAreaForm } from '@/modules/customers/service-area';
import { api } from '@/api';
import {
  serializeContactLinksForm,
  type ContactLinksDto,
} from '../schemas/contact-links-form';
import type { StoredActionPermissions } from '@/modules/companies/action-permissions';
import {
  applyManagerPermissions,
  serializeActionForm,
} from '@/modules/companies/action-permissions';
import type { LoginResponse } from '@/modules/face-auth/face-login';
import type { AuthUser } from '@/stores/auth-store';
import type {
  ChangePasswordResult,
  ClientDeviceInfo,
} from '@/modules/sessions/types';
import type {
  CompanySettingsFormData,
  LoginFormData,
  PasswordChangeFormData,
  ProfileFormData,
} from '../schemas/auth.schema';

interface AuthTokenResponse {
  accessToken: string;
  user: AuthUser;
}

interface CompanyTelegramBotHealth {
  status:
    | 'disabled'
    | 'ok'
    | 'mismatch'
    | 'missing_url'
    | 'no_public_url'
    | 'error';
  detail: string | null;
  telegramUrl: string | null;
  lastErrorMessage: string | null;
}

interface CompanyTelegramBotSync {
  webhookOk: boolean | null;
  commandsOk: boolean | null;
  descriptionOk: boolean | null;
  message: string | null;
}

/** «2015» → 2015; bo'sh yoki noto'g'ri — `null` (server ham chegarani tekshiradi). */
function foundedYearOf(v: string): number | null {
  const n = Number(v.trim());
  return v.trim() && Number.isInteger(n) ? n : null;
}

export interface CustomerBotSettingsDto {
  ordering: boolean;
  rating: boolean;
  /** Operator javobi tepasida ismi (bot va Instagram); eski javobda yo'q — yoqiq. */
  staffName?: boolean;
  /** Daqiqada (kun boshidan, Toshkent); `null` — kiritilmagan. */
  hours: { days: number[]; open: number; close: number } | null;
  /** `/start` dagi korxona matni; `null` — standart qator. */
  welcome?: { uz: string | null; ru: string | null };
  /** Salomlashuv rasmi (`/uploads/...`). */
  welcomePhoto?: string | null;
  /** Bot tavsifining ruscha nusxasi. */
  descriptionRu?: string | null;
  /** Erkin matnga AI javobi (eski serverda yo'q). */
  ai?: {
    enabled: boolean;
    /** Jim qolgan mijozga bitta eslatma (eski serverda yo'q — yoniq). */
    nudge?: boolean;
    /** Korxonaning savol-javoblari (eski serverda yo'q). */
    faq?: Array<{ q: string; a: string }>;
    /** Korxona ochilgan yil — AI tajribani shundan aytadi (eski serverda yo'q). */
    foundedYear?: number | null;
    /** Mo'ljal — «qayerdasiz?» savoliga (eski serverda yo'q). */
    landmark?: string | null;
  };
  /** Kabinet ko'rinishi (eski serverda yo'q). */
  cabinet?: {
    logo: 'auto' | 'mark' | 'wordmark';
    color: string | null;
    slogan: { uz: string | null; ru: string | null };
    tagline: { uz: string | null; ru: string | null };
    /** «Biz haqimizda» matni (eski serverda yo'q). */
    about?: { uz: string | null; ru: string | null };
  };
}

interface CompanyProfile {
  id: string;
  name: string;
  phone: string | null;
  customerPhone?: string | null;
  address?: string | null;
  /** Mijozlar uchun qo'shimcha aloqa (eski serverda yo'q). */
  contactLinks?: ContactLinksDto;
  /** Korxona nuqtasi (davomatdagi sex joyi bilan bitta; eski serverda yo'q). */
  workshopLocation?: { lat: number; lng: number } | null;
  /** Sexning ish kalendari (eski serverda yo'q). `configured: false` — kiritilmagan. */
  workCalendar?: {
    workDays: number[];
    holidays: { date: string; name: string }[];
    configured: boolean;
  };
  /** «Yo'l» tugmasi qaysi ilovani ochadi (eski serverda yo'q). */
  navigationApp?: 'yandex' | 'google';
  /** Murojaatlarni tizim taqsimlaydi (eski serverda yo'q). */
  leadAutoAssign?: boolean;
  /** Voz kechish sabablari (eski serverda yo'q). */
  leadDeclineReasons?: LeadDeclineReasons;
  /** Yorliq va chek tili — korxona bo'yicha (eski serverda yo'q). */
  printLocale?: string;
  /** Xizmat hududi (eski serverda yo'q). */
  serviceArea?: { radiusKm: number | null; outside: 'flag' | 'reject' };
  logoUrl: string | null;
  subscriptionStatus: string;
  isActive: boolean;
  createdAt: string;
  waiverMaxAmount: string;
  waiverCommentThreshold: string;
  qualityCallEnabled: boolean;
  /** Va'da muddati avtomatik hisoblansinmi. */
  autoPromiseEnabled?: boolean;
  /** Ichki tartib-qoidalar bo'limi ishlatilsinmi. */
  internalRulesEnabled?: boolean;
  addonPricing?: AddonPricing;
  itemLabelsEnabled?: boolean;
  pickupContractRequired?: boolean;
  itemLabelBadLimit?: number;
  itemLabelBadWindowMinutes?: number;
  /** Yuz orqali kirish majburiymi. */
  faceLoginRequired?: boolean;
  auditRetentionDays: number;
  orderHistoryRetentionDays?: number;
  /** Davomat belgilash surati necha kun saqlanadi. */
  attendancePhotoRetentionDays?: number;
  telegramCustomerBotEnabled?: boolean;
  telegramBotUsername?: string | null;
  telegramBotDescription?: string | null;
  telegramBotTokenConfigured?: boolean;
  telegramBotTokenHint?: string | null;
  telegramWebhookSecretConfigured?: boolean;
  telegramBotDeepLink?: string | null;
  telegramBotHealth?: CompanyTelegramBotHealth | null;
  telegramBotSync?: CompanyTelegramBotSync | null;
  /** Saqlangan amal huquqlari (xom holda — rahbarsiz). */
  actionPermissions?: StoredActionPermissions;
  /** Saqlangan maydon rejimlari (xom holda). */
  fieldRules?: Record<string, string>;
  /** Vaqt qoidalari — hisoblangan holda (backend defaultlari qo'llangan). */
  timingRules?: Record<string, number>;
  /** Mijoz boti sozlamasi (backend defaultlari qo'llangan). */
  customerBotSettings?: CustomerBotSettingsDto;
  /** Qadoqlash javoni sxemasi; `rows: 0` — sozlanmagan. */
  packagingRacks?: { mode: 'grid' | 'linear'; rows: number; columns: number };
  /** Quritish joylari (chiziqli) va «tezkor uchun» belgilari. */
  dryingLocations?: { rows: number; columns: number; express: string[] };
  /** Sexdagi qabul joylari — quritish bilan bir xil model. */
  intakeLocations?: { rows: number; columns: number; express: string[] };
  /** Ombor joylari (chiziqli, tezkor belgisisiz). */
  warehouseLocations?: { rows: number; columns: number };
}


export const authApi = {
  /**
   * `faceCapable` — bu mijoz yuz sinovini ko'rsata oladi. Javob token YOKI
   * sinov bo'ladi (`isFaceRequired`): chaqiruvchi ikkalasini ham hal qilishi
   * SHART, aks holda yuz majburiy korxonada kirish jim qotib qoladi.
   */
  login: (data: LoginFormData, device?: ClientDeviceInfo) =>
    api
      .post<LoginResponse>('/auth/login', {
        ...data,
        ...device,
        faceCapable: true,
      })
      .then((r) => r.data),

  /** Joriy profil — boshqa qurilmada o'zgargan bo'lsa yangisi. */
  me: () => api.get<AuthUser>('/auth/me').then((r) => r.data),

  updateProfile: (data: ProfileFormData) =>
    api.patch<AuthTokenResponse>('/auth/profile', data).then((r) => r.data),

  changePassword: (data: PasswordChangeFormData) =>
    api
      .patch<ChangePasswordResult>('/auth/password', data)
      .then((r) => r.data),

  updatePreferences: (data: { preferredLocale?: string; themeMode?: string }) =>
    api.patch<AuthUser>('/auth/preferences', data).then((r) => r.data),

  /**
   * Ombor: joy so'ralishi va joylar soni — faqat shu ikki maydon (`PATCH`
   * qolganiga tegmaydi, backend `fieldRules`ni qo'shib saqlaydi).
   */
  saveWarehouse: (data: { mode: 'off' | 'optional' | 'required'; rows: number }) =>
    api
      .patch<CompanyProfile>('/companies/me', {
        fieldRules: { warehouse_location: data.mode },
        warehouseLocations: { rows: data.rows },
      })
      .then((r) => r.data),

  getMyCompany: () =>
    api.get<CompanyProfile>('/companies/me').then((r) => r.data),

  /**
   * `fieldRules` va `warehouseLocations` ixtiyoriy: web ularni yubormaydi
   * (ombor — `saveWarehouse`), muzlatilgan mobil ilova esa hali yuboradi.
   */
  updateMyCompany: (
    data: Omit<CompanySettingsFormData, 'fieldRules' | 'warehouseLocations'> &
      Partial<Pick<CompanySettingsFormData, 'fieldRules' | 'warehouseLocations'>>,
  ) => {
    const body: Record<string, unknown> = {
      name: data.name,
      phone: data.phone || null,
      customerPhone: data.customerPhone || null,
      address: data.address?.trim() || null,
      contactLinks: serializeContactLinksForm(data.contactLinks),
      ...(data.navigationApp ? { navigationApp: data.navigationApp } : {}),
      ...(data.leadAutoAssign !== undefined ? { leadAutoAssign: data.leadAutoAssign } : {}),
      ...(data.leadDeclineReasons ? { leadDeclineReasons: data.leadDeclineReasons } : {}),
      ...(data.printLocale ? { printLocale: data.printLocale } : {}),
      ...(data.serviceArea
        ? { serviceArea: serializeServiceAreaForm(data.serviceArea) }
        : {}),
      ...(data.workshopLocationTouched
        ? { workshopLocation: data.workshopLocation ?? null }
        : {}),
      ...(data.workCalendarTouched && data.workCalendar
        ? { workCalendar: data.workCalendar }
        : {}),
      waiverMaxAmount: Number(data.waiverMaxAmount) || 0,
      waiverCommentThreshold: Number(data.waiverCommentThreshold) || 0,
      qualityCallEnabled: data.qualityCallEnabled,
      autoPromiseEnabled: data.autoPromiseEnabled,
      internalRulesEnabled: data.internalRulesEnabled,
      addonPricing: data.addonPricing,
      itemLabelsEnabled: data.itemLabelsEnabled,
      pickupContractRequired: data.pickupContractRequired,
      itemLabelBadLimit: data.itemLabelBadLimit,
      itemLabelBadWindowMinutes: data.itemLabelBadWindowMinutes,
      actionPermissions: applyManagerPermissions(
        {
          intake_confirm: serializeActionForm(data.intakePermissions),
          warehouse_dispatch: serializeActionForm(
            data.warehouseDispatchPermissions,
          ),
          order_mark_urgent: serializeActionForm(data.urgentPermissions),
          expense_approve: serializeActionForm(data.expenseApprovePermissions),
          loss_resolve: serializeActionForm(data.lossResolvePermissions),
          item_label_reissue: serializeActionForm(data.itemLabelReissuePermissions),
          order_item_remove: serializeActionForm(data.itemRemovePermissions),
          rules_edit: serializeActionForm(data.rulesEditPermissions),
          vehicle_manage: serializeActionForm(data.vehicleManagePermissions),
          vehicle_engine_control: serializeActionForm(data.vehicleEnginePermissions),
          promotions_manage: serializeActionForm(data.promotionsManagePermissions),
          customer_gift: serializeActionForm(data.customerGiftPermissions),
        },
        data.managerPermissions,
      ),
      // Qabul/quritish/javon — `/place-areas`. Ombor web'da `saveWarehouse`
      // bilan; bu yerda faqat chaqiruvchi bergan bo'lsa (mobil) ketadi.
      ...(data.fieldRules
        ? { fieldRules: { warehouse_location: data.fieldRules.warehouse_location } }
        : {}),
      ...(data.warehouseLocations
        ? {
            warehouseLocations: data.warehouseLocations.enabled
              ? { rows: Number(data.warehouseLocations.rows) || 0 }
              : { rows: 0 },
          }
        : {}),
      // Ish vaqti o'chirilsa `null` — botda umuman aytilmaydi.
      customerBotSettings: {
        ordering: data.customerBot.ordering,
        rating: data.customerBot.rating,
        staffName: data.customerBot.staffName,
        hours:
          data.customerBot.hoursEnabled && data.customerBot.days.length
            ? {
                days: data.customerBot.days,
                open: data.customerBot.open,
                close: data.customerBot.close,
              }
            : null,
        // Sozlama butunligicha qayta yoziladi — salomlashuv ham har safar
        // yuboriladi, aks holda boshqa bo'limni saqlash uni o'chirardi.
        welcome: {
          uz: data.customerBot.welcomeUz.trim() || null,
          ru: data.customerBot.welcomeRu.trim() || null,
        },
        welcomePhoto: data.customerBot.welcomePhoto || null,
        descriptionRu: data.customerBot.descriptionRu.trim() || null,
        ai: {
          enabled: data.customerBot.aiEnabled,
          nudge: data.customerBot.aiNudge,
          // Bo'sh qatorlar yuborilmaydi (server ham tashlaydi).
          faq: data.customerBot.aiFaq
            .map((i) => ({ q: i.q.trim(), a: i.a.trim() }))
            .filter((i) => i.q && i.a),
          foundedYear: foundedYearOf(data.customerBot.aiFoundedYear),
          landmark: data.customerBot.aiLandmark.trim() || null,
        },
        cabinet: {
          logo: data.customerBot.cabinetLogo,
          color: data.customerBot.cabinetColor,
          slogan: {
            uz: data.customerBot.sloganUz.trim() || null,
            ru: data.customerBot.sloganRu.trim() || null,
          },
          tagline: {
            uz: data.customerBot.taglineUz.trim() || null,
            ru: data.customerBot.taglineRu.trim() || null,
          },
          about: {
            uz: data.customerBot.aboutUz.trim() || null,
            ru: data.customerBot.aboutRu.trim() || null,
          },
        },
      },
      // Formadagi matnlar songa aylantiriladi; chegaralarni backend qisadi.
      timingRules: Object.fromEntries(
        Object.entries(data.timingRules).map(([code, value]) => [
          code,
          Number(value) || 0,
        ]),
      ),
      auditRetentionDays: Number(data.auditRetentionDays) || 365,
      orderHistoryRetentionDays: Number(data.orderHistoryRetentionDays) || 0,
      attendancePhotoRetentionDays: Number(data.attendancePhotoRetentionDays) || 90,
      telegramBotUsername: data.telegramBotUsername ?? '',
      telegramBotDescription: data.telegramBotDescription ?? '',
    };
    if (data.telegramBotToken?.trim()) {
      body.telegramBotToken = data.telegramBotToken.trim();
    }
    if (data.telegramWebhookSecret?.trim()) {
      body.telegramWebhookSecret = data.telegramWebhookSecret.trim();
    }
    // Username bo‘sh = bot uzilgan. Bot tavsifi yuborilaveradi: ilgari u ham
    // bo'shatilardi va bot ulanmagan korxona yozgan matnini yo'qotardi.
    if (!(data.telegramBotUsername ?? '').trim()) {
      body.telegramBotToken = '';
      body.telegramWebhookSecret = '';
    }
    return api.patch<CompanyProfile>('/companies/me', body).then((r) => r.data);
  },

  /** Mijoz botini uzish — faqat ulanish maydonlari, matnlar tegilmaydi. */
  disconnectCustomerBot: () =>
    api
      .patch<CompanyProfile>('/companies/me', {
        telegramBotUsername: '',
        telegramBotToken: '',
        telegramWebhookSecret: '',
      })
      .then((r) => r.data),

  reconnectCustomerBot: () =>
    api
      .post<CompanyProfile>('/companies/me/telegram-bot/reconnect')
      .then((r) => r.data),

  getTelegramLinkStatus: () =>
    api
      .get<{
        telegramLinked: boolean;
        telegramChatId: string | null;
        telegramUsername: string | null;
        botUsername: string | null;
        deepLink: string | null;
      }>('/telegram/link-status')
      .then((r) => r.data),

  createTelegramLink: () =>
    api
      .post<{
        token: string;
        deepLink: string | null;
        expiresAt: string;
        telegramLinked: boolean;
        telegramChatId: string | null;
        telegramUsername: string | null;
        botUsername: string | null;
      }>('/telegram/link')
      .then((r) => r.data),

  unlinkTelegram: () =>
    api.delete<{ success: boolean }>('/telegram/link').then((r) => r.data),

  requestPasswordReset: (phone: string) =>
    api
      .post<{
        sent: boolean;
        channel: string | null;
        message: string;
        expiresInSeconds: number;
        resendInSeconds: number;
      }>('/auth/password-reset/request', { phone })
      .then((r) => r.data),

  verifyPasswordReset: (data: { phone: string; code: string }) =>
    api
      .post<{
        verified: boolean;
        expiresInSeconds: number;
        message: string;
      }>('/auth/password-reset/verify', data)
      .then((r) => r.data),

  confirmPasswordReset: (data: {
    phone: string;
    code: string;
    newPassword: string;
  }) =>
    api
      .post<{ success: boolean; message: string }>(
        '/auth/password-reset/confirm',
        data,
      )
      .then((r) => r.data),
};

export type { CompanyProfile };
