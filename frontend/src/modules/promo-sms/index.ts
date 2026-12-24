import { keepPreviousData, useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/api';
import { smsCostlyChar, smsParts, smsPlain } from './sms-text';
import { appToast } from '@/lib/app-toast';
import { formatMoney } from '@/lib/number-format';

/**
 * SMS xabarnoma — reklama SMS tarqatmasi (e'lonlardan alohida). Faqat
 * aksiya SMS'iga rozi mijozlarga, korxona SMS balansidan.
 */
export const PROMO_AUDIENCE_KINDS = ['all', 'customers', 'prospects', 'inactive', 'regular', 'lapsed'] as const;
export type PromoAudienceKind = (typeof PROMO_AUDIENCE_KINDS)[number];
/** `exclude` — rahbar ro'yxatdan chiqargan mijozlar (ko'pi bilan `PROMO_EXCLUDE_MAX`). */
export type PromoAudience = { kind: PromoAudienceKind; days?: number; exclude?: string[] };
export const PROMO_EXCLUDE_MAX = 100;
/** Tez tanlov — «oxirgi buyurtmasidan N kun» (server 7–730 ga qisadi). */
/**
 * «Ancha vaqtdan beri kelmaganlar» tanlovi — odam o'ylaydigan birlikda
 * (hafta, oy, yil), kun soni emas; «Boshqa muddat» — istalgan kun.
 */
export const PROMO_INACTIVE_PRESETS = [
  { days: 14, key: 'w2' },
  { days: 30, key: 'm1' },
  { days: 60, key: 'm2' },
  { days: 90, key: 'm3' },
  { days: 180, key: 'm6' },
  { days: 365, key: 'y1' },
] as const;
export const PROMO_INACTIVE_DAYS_DEFAULT = 60;
/** Server chegarasi (`PROMO_INACTIVE_DAYS_MIN/MAX`) — undan tashqarisini server o'zi qisadi. */
export const PROMO_INACTIVE_DAYS_MIN = 7;
export const PROMO_INACTIVE_DAYS_MAX = 730;

export type PromoSmsStatus = 'scheduled' | 'sending' | 'sent' | 'cancelled';
export type PromoSmsModeration = 'moderation' | 'approved' | 'rejected';

export type PromoSmsSendError =
  | 'by_owner'
  | 'not_approved'
  | 'text_changed'
  | 'sms_off'
  | 'subscription'
  | 'no_recipients'
  | 'eskiz_low'
  | 'balance'
  | 'send_failed';

/** Matn — bir marta moderatsiyadan o'tadi, qayta-qayta ishlatiladi. */
export type PromoSmsTemplate = {
  id: string;
  text: string;
  /** Yuboriladigan to'liq matn («<SMS nomi>: <matn>»). */
  full: string | null;
  parts: number;
  /** `null` — hali yuborilmagan (yoki SMS nomi o'zgarib eskirgan — `stale`). */
  moderation: PromoSmsModeration | null;
  stale: boolean;
  /** Eskiz kabinetidan o'chirilgan — qayta yuborish yoki o'chirish kerak (eski serverda yo'q). */
  missing?: boolean;
  submittedAt: string | null;
  createdAt: string;
  /** Nechta tarqatmada ishlatilgan. */
  used: number;
  /** Matnda aksiya kodi bor — jo'natma shu aksiyaga bog'lanadi (eski serverda yo'q). */
  promotion?: { id: string; name: string; code: string; days: number } | null;
};

export type PromoSmsCampaign = {
  id: string;
  templateId: string | null;
  text: string;
  full: string | null;
  audience: PromoAudience;
  status: PromoSmsStatus;
  sendAt: string | null;
  startedAt: string | null;
  finishedAt: string | null;
  total: number;
  reserved: number;
  /** Haqiqiy narx (ustama bilan) — yakundan keyin. */
  cost: number | null;
  settledAt: string | null;
  error: PromoSmsSendError | string | null;
  createdAt: string;
  createdByName?: string | null;
  pending: number;
  sent: number;
  delivered: number;
  failed: number;
  skipped: number;
  /** Eskiz javob bermadi — ketgan bo'lishi mumkin (eski serverda yo'q). */
  unknown?: number;
  /** Eskiz aniq rad etdi — ketmagan (eski serverda yo'q). */
  rejected?: number;
  /** SMS uzoq yuborib bo'lmadi — ketmagan (eski serverda yo'q). */
  expired?: number;
  /** Matndagi kod bo'yicha: jo'natmadan keyin kod bilan buyurtma berganlar. */
  promo?: {
    name: string;
    code: string | null;
    days: number;
    customers: number;
    orders: number;
    revenue: number;
  } | null;
};

export type PromoSmsOverview = {
  /** SMS boshidagi nom (eski serverda yo'q). */
  senderName?: string;
  /** Mijozlar uchun telefon («+998…») — namunalarga qo'yiladi; `null` — kiritilmagan. */
  phone?: string | null;
  available: boolean;
  off: 'platform' | 'not_allowed' | 'company' | null;
  balance: number;
  consented: number;
  /** Rozilar qayerdan: bot / Kabinet / xodim (eski serverda yo'q). */
  consentedBySource?: { bot: number; kabinet: number; staff: number };
  submitAllowed: boolean;
  textMax: number;
  /** Bir mijozga 30 kunda nechta xabarnoma SMS'i (super admin sozlamasi; eski serverda yo'q). */
  monthlyMax?: number;
  /** Xabarnoma uchun ishlatsa bo'ladigan summa (xizmat SMS zaxirasidan tashqari). */
  spendable?: number;
  /** Buyurtma SMS'lari uchun balansda qoladigan summa (0 — kerak emas). */
  serviceKeep?: number;
  /** Bir SMS qismi, taxminan (yakuniy narx). */
  partCost?: number;
  /** Qoidalar joriy tahrirda qabul qilinganmi; eski serverda yo'q. */
  rulesAccepted?: boolean;
  rulesAcceptedAt?: string | null;
  rulesAcceptedByName?: string | null;
  /** Shu so'rovda tushgan bir martalik sovg'a (so'm); faqat birinchi ochilishda > 0. */
  giftGranted?: number;
};

/** Tanlovdagi odamlar — «N kishiga boradi» bilan aynan bir shart (server). */
export type PromoAudiencePeople = {
  total: number;
  people: {
    id: string;
    name: string;
    phone: string;
    consentAt: string | null;
    consentSource: 'kabinet' | 'bot' | 'staff' | null;
  }[];
  /** 30 kunlik chegaraga yetganlar — jo'natmaga qo'shilmaydi; `nextAt` — qachondan yana oladi. */
  capped?: { id: string; name: string; phone: string; nextAt: string | null }[];
};

export type PromoTextCheck = {
  key: 'latin' | 'parts' | 'deadline' | 'phone' | 'claim' | 'currency' | 'prize';
  /** `ok` — joyida; `warn` — moderator rad etishi yoki qonunga zid bo'lishi mumkin; `error` — saqlanmaydi. */
  level: 'ok' | 'warn' | 'error' | 'info';
  /** Topilgan so'z (masalan «eng arzon»). */
  word?: string;
  parts?: number;
};

const UZ_MONTHS = ['yanvar', 'fevral', 'mart', 'aprel', 'may', 'iyun', 'iyul', 'avgust', 'sentabr', 'oktabr', 'noyabr', 'dekabr'];

/** Backend `PROMO_SMS_CURRENCY_RE` bilan bir (narx chet valyutasida — O'RQ-776, 16-modda). */
const CURRENCY_RE = /\$|€|\b(usd|eur|dollar|dollor|yevro|evro|euro)\b|у\.\s?е\.|долл|евро/i;
const CLAIM_RE = /\b(eng\s+(arzon|yaxshi|sifatli|zo['‘’ʻ]?r|tez|katta|ishonchli)|100\s?%\s?kafolat|kafolatlaymiz|raqobatchi\w*|birinchi\s+raqamli)\b/i;
const PRIZE_RE = /\b(sovg['‘’ʻ]?a\w*|yutuq\w*|sovrin\w*|konkurs\w*|lotereya\w*|o['‘’ʻ]yin\w*)\b/i;
const DEADLINE_RE = new RegExp(`\\d{1,2}[-.\\s]?(${UZ_MONTHS.join('|')})|gacha\\b|bugun|ertaga|hafta|shu oy|\\d{1,2}\\.\\d{1,2}`, 'i');
/** Taklif (chegirma, aksiya) bormi — muddat faqat shunda so'raladi. */
const OFFER_RE = /%|chegirma|aksiya|bepul|tekin|чегирма|акция|бепул|текин|скидк/i;

/** Telefon — kamida 9 raqam: «1 200 000 so'm» narx telefon deb olinmasin. */
function hasPhone(text: string): boolean {
  return (text.match(/\+?\d[\d\s()-]{7,}\d/g) ?? []).some((x) => x.replace(/\D/g, '').length >= 9);
}

/**
 * Matn yozilayotganda jonli tekshiruv — Eskiz qoidalarini ochiq e'lon qilmagan,
 * shuning uchun bandlar reklama qonuni (O'RQ-776) va Eskiz shartnomasidan.
 * Faqat `currency` saqlashni to'xtatadi (server ham rad etadi); qolgani maslahat.
 */
export function promoTextChecks(text: string, full: string): PromoTextCheck[] {
  const parts = promoSmsParts(full);
  const claim = text.match(CLAIM_RE)?.[0];
  // To'liq matnda: korxona nomi kirillda bo'lsa ham SMS qimmat tarifga o'tadi.
  const costly = smsCostlyChar(smsPlain(full));
  const out: PromoTextCheck[] = [
    { key: 'latin', level: costly ? 'warn' : 'ok', ...(costly ? { word: costly } : {}) },
    { key: 'parts', level: parts > 2 ? 'error' : 'ok', parts },
    // Chegirmasiz matnga («uyingizdan olib ketamiz») muddat shart emas.
    ...(OFFER_RE.test(text) ? [{ key: 'deadline' as const, level: DEADLINE_RE.test(text) ? ('ok' as const) : ('warn' as const) }] : []),
    { key: 'phone', level: hasPhone(text) ? 'ok' : 'warn' },
  ];
  if (claim) out.push({ key: 'claim', level: 'warn', word: claim });
  if (CURRENCY_RE.test(text)) out.push({ key: 'currency', level: 'error' });
  if (PRIZE_RE.test(text)) out.push({ key: 'prize', level: 'info' });
  return out;
}

/**
 * Tayyor namuna matnlar (SMS — doim o'zbek lotin, interfeys tilidan qat'i
 * nazar). Reklama qonuni va SMS marketing qoidalari bo'yicha (rahbar
 * «bachkana» deb rad etgan avvalgi variantdan keyin, 2026-11-30): bitta aniq
 * taklif va uning SHARTI (nimaga, qancha, qachongacha), isbotsiz «eng»
 * da'vosi yo'q, bosim va hissiy chaqiriq yo'q, bitta harakat va aloqa.
 * `{phone}` — mijozlar uchun telefon, `{until}` — taklif muddati (standart:
 * oy oxiri). Foizlar namuna — rahbar haqiqiy aksiyasiga moslaydi. Har biri
 * eng uzun nom (24 belgi) bilan ham 1 SMS'ga sig'adi (test).
 */
/**
 * Aksiya SMS'i faqat 09:00–18:00 (Toshkent) — qonun 18:00–09:00 ni taqiqlaydi
 * (backend `isPromoSmsQuietHour`). Forma tanlovi 17:00 gacha.
 */
export const PROMO_SMS_SEND_HOURS = Array.from({ length: 9 }, (_, i) => `${String(9 + i).padStart(2, '0')}:00`);

/** Hozir (Toshkent) aksiya SMS'i yuborib bo'lmaydigan soatmi: 18:00–09:00. */
export function isPromoSmsQuietHour(at: Date = new Date()): boolean {
  const h = new Date(at.getTime() + 5 * 60 * 60 * 1000).getUTCHours();
  return h >= 18 || h < 9;
}

export const PROMO_SMS_EXAMPLES = [
  { key: 'discount', text: 'Gilam yuvish xizmatiga 20% chegirma. Aksiya {until}gacha amal qiladi. Buyurtma uchun: {phone}.' },
  { key: 'pickup', text: "Gilamingizni uyingizdan olib ketamiz, yuvib, qaytarib keltiramiz. Buyurtma uchun: {phone}." },
  { key: 'services', text: "Gilamdan tashqari ko'rpa va pardalarni ham yuvamiz. {until}gacha bu xizmatlarga 10% chegirma. Buyurtma: {phone}." },
  { key: 'loyal', text: 'Doimiy mijozlarimiz uchun keyingi buyurtmaga 15% chegirma. Taklif {until}gacha amal qiladi. Buyurtma: {phone}.' },
  { key: 'holiday', text: "Bayram oldidan gilam va ko'rpalaringizni yuvib beramiz. Buyurtmalarni hozirdan qabul qilamiz: {phone}." },
  { key: 'comeback', text: "Oxirgi buyurtmangizdan beri ancha vaqt o'tdi. Qaytgan mijozlarga {until}gacha 15% chegirma. Buyurtma: {phone}." },
] as const;


/** Taklif muddati: Toshkent bo'yicha joriy oy oxiri; 5 kundan kam qolgan bo'lsa — keyingi oy oxiri. */
export function promoUntilLabel(now: Date = new Date()): string {
  const tz = new Date(now.getTime() + 5 * 3600_000);
  let y = tz.getUTCFullYear();
  let m = tz.getUTCMonth();
  const lastDay = (yy: number, mm: number) => new Date(Date.UTC(yy, mm + 1, 0)).getUTCDate();
  if (lastDay(y, m) - tz.getUTCDate() < 5) {
    m += 1;
    if (m > 11) {
      m = 0;
      y += 1;
    }
  }
  return `${lastDay(y, m)}-${UZ_MONTHS[m]}`;
}

/** Namunani to'ldirish: nom, telefon (yo'q — o'sha gap tushadi) va muddat. */
export function fillPromoExample(
  example: string,
  name: string | undefined,
  phone: string | null | undefined,
  until: string = promoUntilLabel(),
): string {
  let out = example.replace(/\{name\}/g, name || '').replace(/\{until\}/g, until);
  out = phone ? out.replace(/\{phone\}/g, phone) : out.replace(/\s*[^.!?]*\{phone\}\.?$/, '');
  return out.trim();
}

/** Matn oxiriga aloqa raqami — namunalar kabi doim lotincha (SMS matni tarjima qilinmaydi). */
export function addPromoPhone(text: string, phone: string): string {
  const body = text.trim().replace(/[.,;:\s]+$/, '');
  const lead = !body ? '' : /[!?]$/.test(body) ? `${body} ` : `${body}. `;
  return `${lead}Buyurtma uchun: ${phone}.`;
}

/** SMS qismlari — server `smsSegments` bilan bir xil sanaladi. */
export const promoSmsParts = (full: string): number => smsParts(smsPlain(full));

export type PromoSmsCampaignInput = { templateId: string; audience: PromoAudience; sendAt: string | null };

const keys = {
  all: ['promo-sms'] as const,
  overview: ['promo-sms', 'overview'] as const,
  templates: ['promo-sms', 'templates'] as const,
  campaigns: ['promo-sms', 'campaigns'] as const,
  campaign: (id: string) => ['promo-sms', 'campaign', id] as const,
  audience: (a: PromoAudience, parts: number) =>
    ['promo-sms', 'audience', a.kind, a.days ?? null, (a.exclude ?? []).join(','), parts] as const,
  people: (a: PromoAudience, q: string) => ['promo-sms', 'people', a.kind, a.days ?? null, q] as const,
  counts: (days: number) => ['promo-sms', 'counts', days] as const,
  recipients: (id: string, group: string, q: string) => ['promo-sms', 'campaign', id, 'recipients', group, q] as const,
};

/** Natija sahifasidagi oluvchi guruhi (server `promoRecipientGroup`). */
export type PromoRecipientGroup = 'delivered' | 'failed' | 'waiting' | 'notSent';
export type PromoCampaignRecipients = {
  /** Tanlangan tab va qidiruvga mos jami (sahifalashsiz). */
  matched: number;
  counts: { all: number } & Record<PromoRecipientGroup, number>;
  people: {
    id: string;
    customerId: string;
    name: string;
    phone: string;
    group: PromoRecipientGroup;
    /** unreachable | operator | unknown | noConsent | skipped | rejected | expired | pending */
    reason: string | null;
    at: string | null;
  }[];
};

export const promoSmsApi = {
  overview: () =>
    api.get<PromoSmsOverview>('/promo-sms/overview').then((r) => {
      // Sovg'a server bir marta yozgan so'rovdagina keladi — xabar ham bir marta.
      if (r.data.giftGranted && r.data.giftGranted > 0) {
        appToast.success('smsCampaigns.hub.status.giftToast', { sum: formatMoney(r.data.giftGranted) });
      }
      return r.data;
    }),
  audiencePeople: (a: PromoAudience, q = '') =>
    api
      .get<PromoAudiencePeople>('/promo-sms/audience/people', {
        params: { kind: a.kind, days: a.days, q: q || undefined },
      })
      .then((r) => r.data),
  templates: () => api.get<PromoSmsTemplate[]>('/promo-sms/templates').then((r) => r.data),
  // Moderatorga izoh yo'q (2026-12-02): Eskiz API uni yetkazmaydi — matn
  // to'liq, o'zgaruvchan qismsiz; foiz yoki sana boshqa bo'lsa — yangi matn.
  createTemplate: (text: string) =>
    api.post<PromoSmsTemplate>('/promo-sms/templates', { text }).then((r) => r.data),
  updateTemplate: (id: string, text: string) =>
    api.patch<PromoSmsTemplate>(`/promo-sms/templates/${id}`, { text }).then((r) => r.data),
  resubmitTemplate: (id: string) => api.post<PromoSmsTemplate>(`/promo-sms/templates/${id}/submit`).then((r) => r.data),
  removeTemplate: (id: string) => api.delete(`/promo-sms/templates/${id}`).then((r) => r.data),
  campaigns: () => api.get<PromoSmsCampaign[]>('/promo-sms').then((r) => r.data),
  campaign: (id: string) => api.get<PromoSmsCampaign>(`/promo-sms/${id}`).then((r) => r.data),
  recipients: (id: string, group: string, q: string, offset = 0) =>
    api
      .get<PromoCampaignRecipients>(`/promo-sms/${id}/recipients`, {
        params: { group: group === 'all' ? undefined : group, q: q || undefined, offset: offset || undefined },
      })
      .then((r) => r.data),
  createCampaign: (input: PromoSmsCampaignInput) => api.post<PromoSmsCampaign>('/promo-sms', input).then((r) => r.data),
  cancelCampaign: (id: string) => api.post<PromoSmsCampaign>(`/promo-sms/${id}/cancel`).then((r) => r.data),
  acceptRules: () => api.post<PromoSmsOverview>('/promo-sms/rules/accept').then((r) => r.data),
  audience: (a: PromoAudience, parts: number) =>
    api
      .get<{
        recipients: number;
        estimate: number;
        /** Cleanet SMS xizmati (Eskiz hisobi) hozir buni qoplamaydi — yuborib bo'lmaydi (eski serverda yo'q). */
        serviceLimited?: boolean;
        /** Rozi, lekin 30 kunlik chegaraga yetgan — bu jo'natmaga qo'shilmaydi (eski serverda yo'q). */
        capped?: number;
      }>('/promo-sms/audience', {
        params: { kind: a.kind, days: a.days, parts, exclude: a.exclude?.length ? a.exclude.join(',') : undefined },
      })
      .then((r) => r.data),
  /** Har «Kimga» kartasidagi son (eski serverda yo'q — 404, karta sonsiz qoladi). */
  audienceCounts: (days: number) =>
    api
      .get<Record<PromoAudienceKind, number>>('/promo-sms/audience/counts', { params: { days } })
      .then((r) => r.data),
};

export function usePromoSmsOverview() {
  return useQuery({ queryKey: keys.overview, queryFn: promoSmsApi.overview });
}

/** `enabled` — boshqa sahifadan (aksiya) chaqirilganda: bo'lim faqat rahbarga ochiq. */
export function usePromoSmsTemplates(enabled = true) {
  return useQuery({ queryKey: keys.templates, queryFn: promoSmsApi.templates, enabled });
}

export function usePromoSmsCampaigns(enabled = true) {
  return useQuery({
    queryKey: keys.campaigns,
    queryFn: promoSmsApi.campaigns,
    enabled,
    refetchInterval: (q) => (q.state.data?.some((c) => c.status === 'sending' || promoSmsHeld(c)) ? 10_000 : false),
  });
}

/** Jo'natma oluvchilari — guruh (`all` — hammasi) va qidiruv bilan. */
/**
 * Server 50 tadan beradi (`PROMO_RECIPIENTS_PAGE`) — ming kishilik jo'natma
 * ham bir zumda ochiladi, qolgani «Yana ko'rsatish» bilan.
 */
export function usePromoCampaignRecipients(id: string, group: string, q: string, live: boolean) {
  return useInfiniteQuery({
    queryKey: keys.recipients(id, group, q),
    queryFn: ({ pageParam }) => promoSmsApi.recipients(id, group, q, pageParam),
    initialPageParam: 0,
    getNextPageParam: (last, pages) => {
      const loaded = pages.reduce((n, p) => n + p.people.length, 0);
      return last.people.length > 0 && loaded < last.matched ? loaded : undefined;
    },
    placeholderData: keepPreviousData,
    // Yuborilayotganda va hisobotlar kelayotganda holatlar o'zgaradi.
    refetchInterval: live ? 15_000 : false,
  });
}

export function usePromoSmsCampaign(id: string | undefined) {
  return useQuery({
    queryKey: keys.campaign(id ?? ''),
    queryFn: () => promoSmsApi.campaign(id!),
    enabled: !!id,
    // Ketayotgan yuborish jarayoni va yakuniy narx o'zi ko'rinsin (owner
    // 2026-12-06: «UI o'zi avtomatik yangilanmay qolyabdi»).
    refetchInterval: (q) => {
      const c = q.state.data;
      return c && (c.status === 'sending' || c.status === 'scheduled' || promoSmsHeld(c)) ? 10_000 : false;
    },
  });
}

/** Tanlov o'zgarganda — nechta kishi va qancha turadi. */
export function usePromoAudiencePreview(a: PromoAudience, parts: number, enabled = true) {
  return useQuery({
    queryKey: keys.audience(a, parts),
    queryFn: () => promoSmsApi.audience(a, parts),
    enabled,
    placeholderData: keepPreviousData,
  });
}

/** «Kimga» kartalaridagi sonlar — bitta so'rovda. */
export function usePromoAudienceCounts(days: number) {
  return useQuery({
    queryKey: keys.counts(days),
    queryFn: () => promoSmsApi.audienceCounts(days),
    placeholderData: keepPreviousData,
    retry: false,
  });
}

function useInvalidating<A, R>(fn: (arg: A) => Promise<R>, toast?: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: keys.all });
      if (toast) appToast.success(toast);
    },
    onError: appToast.fromError,
  });
}

export function useCreatePromoTemplate() {
  return useInvalidating(
    ({ text }: { text: string }) => promoSmsApi.createTemplate(text),
    'smsCampaigns.templates.created',
  );
}

export function useUpdatePromoTemplate() {
  return useInvalidating(
    ({ id, text }: { id: string; text: string }) => promoSmsApi.updateTemplate(id, text),
    'smsCampaigns.templates.created',
  );
}

export function useResubmitPromoTemplate() {
  return useInvalidating((id: string) => promoSmsApi.resubmitTemplate(id), 'smsCampaigns.templates.created');
}

export function useRemovePromoTemplate() {
  return useInvalidating((id: string) => promoSmsApi.removeTemplate(id));
}

export function useCreatePromoCampaign() {
  return useInvalidating((input: PromoSmsCampaignInput) => promoSmsApi.createCampaign(input), 'smsCampaigns.send.scheduledToast');
}

export function useAcceptPromoRules() {
  return useInvalidating(() => promoSmsApi.acceptRules(), 'smsCampaigns.legal.acceptedToast');
}

export function useCancelPromoCampaign() {
  return useInvalidating((id: string) => promoSmsApi.cancelCampaign(id));
}

/**
 * Panel ochilganda yuklanadi (`enabled`) — har tanlov almashganda emas.
 * Chiqarilganlar ham keladi (server `exclude` ni olmaydi) — belgisiz ko'rinadi.
 */
export function usePromoAudiencePeople(a: PromoAudience, enabled: boolean, q = '') {
  return useQuery({
    queryKey: keys.people(a, q),
    queryFn: () => promoSmsApi.audiencePeople(a, q),
    enabled,
    placeholderData: keepPreviousData,
  });
}

/**
 * Jonli ko'rinish uchun to'liq matn — server `composePromoSms` bilan bir xil:
 * matnda korxona nomi bo'lsa boshiga qo'yilmaydi, bo'lmasa «<nom>: <matn>».
 */
export function composePromoFull(name: string, text: string): string {
  const norm = (v: string) => v.toLocaleLowerCase('en').replace(/\s+/g, ' ');
  return norm(text).includes(norm(name)) ? text : `${name}: ${text}`;
}

/** Bir mijozga 30 kunda nechta xabarnoma SMS'i — matnlar shu sonni aytadi. */
export function usePromoMonthlyMax(): number {
  return usePromoSmsOverview().data?.monthlyMax ?? 2;
}

/** Yuborilgan, lekin yakuniy narxi hali yo'q — pul ushlab turilibdi. */
export function promoSmsHeld(c: Pick<PromoSmsCampaign, 'status' | 'cost' | 'reserved'>): boolean {
  return c.status === 'sent' && c.cost == null && c.reserved > 0;
}
