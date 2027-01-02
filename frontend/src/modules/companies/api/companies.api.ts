import { api } from '@/api';
import type {
  CompanyAdminFormData,
  CreateCompanyFormData,
  EditCompanyFormData,
} from '../schemas/company.schema';
import type {
  Company,
  CompanyAdminCredentials,
  CompanyOverview,
  CreateCompanyResponse,
} from '../types/company.types';

export const companiesApi = {
  create: (data: CreateCompanyFormData) =>
    api
      .post<CreateCompanyResponse>('/companies', {
        name: data.name,
        phone: data.phone || undefined,
        trialDays: Number(data.trialDays),
        isDemo: data.isDemo,
        adminFullName: data.adminFullName || undefined,
        adminPhone: data.adminPhone,
        adminPassword: data.adminPassword || undefined,
      })
      .then((r) => r.data),

  update: (id: string, data: EditCompanyFormData) =>
    api
      .patch<Company>(`/companies/${id}`, {
        name: data.name,
        phone: data.phone?.trim() ?? '',
      })
      .then((r) => r.data),

  getOverview: (id: string) =>
    api.get<CompanyOverview>(`/companies/${id}/overview`).then((r) => r.data),

  /** Rahbarsiz qolgan korxonaga rahbar tayinlash (faqat platforma). */
  createAdmin: (id: string, data: CompanyAdminFormData) =>
    api
      .post<CompanyAdminCredentials>(`/companies/${id}/admins`, {
        phone: data.phone,
        fullName: data.fullName?.trim() || undefined,
        password: data.password?.trim() || undefined,
      })
      .then((r) => r.data),

  /**
   * Yuz orqali kirishni O'CHIRISH — rahbar qulflanib qolganda qutqarish.
   * Yoqish platformada yo'q: uni faqat o'z yuzini kiritgan rahbar qiladi.
   */
  setDemo: (id: string, isDemo: boolean) =>
    api.patch<Company>(`/companies/${id}`, { isDemo }).then((r) => r.data),

  /** AI yordamchi: yoqish/o'chirish va korxonaning oylik hisobi ($, `null` — umumiy). */
  setAiControl: (
    id: string,
    data: {
      aiEnabled?: boolean;
      aiMonthlyUsd?: number | null;
      aiDailyUserLimit?: number | null;
      aiTalkMinutes?: number;
    },
  ) => api.patch<Company>(`/companies/${id}`, data).then((r) => r.data),

  /** SMS: korxona holati va shu oy sarfi (super admin). */
  getSms: (id: string) =>
    api
      .get<CompanySmsOverview>(`/platform/sms/companies/${id}`)
      .then((r) => r.data),

  setSmsName: (id: string, smsName: string) =>
    api
      .post<CompanySmsOverview>(`/platform/sms/companies/${id}/name`, { smsName })
      .then((r) => r.data),

  /** SMS ruxsati va korxonaga alohida oylik chegara (`null` — umumiy). */
  setSmsControl: (
    id: string,
    data: {
      smsAllowed?: boolean;
      smsMonthlyLimit?: number | null;
      smsBilling?: SmsBilling;
      smsMarkupPct?: number | null;
      smsPromoMonthlyMax?: number | null;
    },
  ) => api.patch<Company>(`/companies/${id}`, data).then((r) => r.data),

  setRahmatAllowed: (id: string, rahmatAllowed: boolean) =>
    api.patch<Company>(`/companies/${id}`, { rahmatAllowed }).then((r) => r.data),

  disableFaceLogin: (id: string) =>
    api
      .patch<Company>(`/companies/${id}`, { faceLoginRequired: false })
      .then((r) => r.data),

  /** Rahbar parolini tiklash — yangi parol bir marta qaytariladi. */
  resetAdminPassword: (id: string, password?: string) =>
    api
      .post<CompanyAdminCredentials>(`/companies/${id}/admins/reset-password`, {
        password: password?.trim() || undefined,
      })
      .then((r) => r.data),

  /** Butun ish ma'lumoti — tozalashdan oldin nusxa olish uchun. */
  exportData: (id: string) =>
    api
      .get<Blob>(`/companies/${id}/export`, { responseType: 'blob' })
      .then((r) => r.data),

  archive: (id: string) =>
    api.post<Company>(`/companies/${id}/archive`, {}).then((r) => r.data),

  restore: (id: string) =>
    api.post<Company>(`/companies/${id}/restore`, {}).then((r) => r.data),

  remove: (id: string, confirmName?: string) =>
    api
      .delete<{ deleted: boolean; name: string }>(`/companies/${id}`, {
        params: confirmName ? { confirmName } : undefined,
      })
      .then((r) => r.data),
};

/** `GET /platform/sms/companies/:id` (backend `CustomerSmsService.overview`). */
export type CompanySmsOverview = {
  enabled: boolean;
  allowed: boolean;
  ownLimit: number | null;
  platformLimit: number;
  /** Tarif chegarasi; `null` — tarif bermagan (platformaniki ishlaydi). */
  planLimit?: number | null;
  off: 'platform' | 'not_allowed' | 'company' | null;
  groups: string[];
  allGroups: string[];
  limit: number;
  limitOwn: boolean;
  used: number;
  notSent: number;
  platformReady: boolean;
  /** Korxona tanlovi: Telegramdagi mijozga ham SMS. */
  alsoTelegram?: boolean;
  /** Kod SMS'ining korxona nomi bilan Eskiz shablonlari. */
  /** SMS'da amalda chiqadigan korxona nomi. */
  smsNameShown?: string;
  /** Kiritilgan qisqa nom (`null` — kiritilmagan). */
  smsName?: string | null;
  companyName?: string | null;
  smsNameMax?: number;
  /** `at_cost` — hamma SMS balansdan tannarxda, chegarasiz. Eski serverda yo'q. */
  billing?: SmsBilling;
  /** Korxona SMS balansi. */
  balance?: number | null;
  /** Shu oy balans yetmagani uchun ketmaganlar. */
  noBalance?: number;
  /** Shu oy kim hisobidan ketgani, qismlar. */
  paidBy?: { quota: number; balance: number; cleanet: number };
  /** Amaldagi ustama, korxonaning o'zi (`null` — umumiy) va platformaniki, %. */
  markupPct?: number;
  ownMarkupPct?: number | null;
  platformMarkupPct?: number;
  /** Bir mijozga 30 kunda xabarnoma SMS'i: korxonaniki (`null` — umumiy) va umumiy. */
  ownPromoMax?: number | null;
  platformPromoMax?: number;
};

export type SmsBilling = 'included' | 'at_cost';
