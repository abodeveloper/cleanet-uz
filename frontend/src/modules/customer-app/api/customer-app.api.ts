import axios from 'axios';
import type {
  CustomerAppAiChat,
  CustomerAppAiTurn,
  CustomerAppAnnouncement,
  CustomerAppArticle,
  CustomerAppArticleCard,
  CustomerAppCatalog,
  CustomerAppLocale,
  CustomerAppPayResult,
  CustomerAppCancelReason,
  CustomerAppMessages,
  CustomerAppGeoHit,
  CustomerAppSavedAddress,
  CustomerAppLinks,
  CustomerAppSavedAddressInput,
  CustomerAppPayment,
  CustomerAppRatingReason,
  CustomerAppRequestInput,
  CustomerAppPromoOffers,
  CustomerAppReferral,
  CustomerAppBonus,
  CustomerAppPromoCheck,
  CustomerAppOrderDetail,
  CustomerAppOverview,
  CustomerAppSession,
  CustomerAppWebBoot,
  CustomerAppCodeSent,
  CustomerAppPrivacyPolicy,
} from '../types';

/**
 * Mijoz Telegram Mini App'i (faqat web).
 *
 * Umumiy `api` mijozidan ATAYLAB alohida: u xodim tokenini qo'shadi va 401
 * da xodimni login sahifasiga yuboradi. Bu yerda xodim yo'q — mijoz tokeni
 * Telegram imzosidan olinadi va XOTIRADA turadi (ilova har ochilganda
 * qayta beriladi). Brauzerdagi Kabinet (SMS kod) tokenini sahifa o'zi
 * `web-session-store.ts` da saqlaydi va `useToken` bilan beradi.
 */
let token: string | null = null;
/** Brauzer sessiyasi o'ldi (401) — sahifa mehmon rejimiga qaytadi. */
let onUnauthorized: (() => void) | null = null;

const client = axios.create({
  baseURL: import.meta.env.VITE_API_URL ?? '/api',
});

client.interceptors.request.use((config) => {
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

client.interceptors.response.use(undefined, (err: { response?: { status?: number } }) => {
  if (err?.response?.status === 401) onUnauthorized?.();
  return Promise.reject(err);
});

export const customerAppApi = {
  /** Saqlangan (brauzer) tokenini ishlatish; `null` — tokensiz. */
  useToken: (next: string | null) => {
    token = next;
  },
  /** 401 da chaqiriladi — faqat brauzer rejimi beradi. */
  setUnauthorizedHandler: (fn: (() => void) | null) => {
    onUnauthorized = fn;
  },

  /** Telegramsiz ochilgan Kabinet: mehmon tokeni va SMS bilan kirish yoqilganmi. */
  web: async (companyId: string) => {
    const { data } = await client.post<CustomerAppWebBoot>(`/customer-app/${companyId}/web`);
    token = data.guestToken;
    return data;
  },

  /** Javob raqam bazada bor-yo'qligidan qat'i nazar bir xil. */
  requestLoginCode: (companyId: string, phone: string) =>
    client
      .post<CustomerAppCodeSent>(`/customer-app/${companyId}/login/code`, { phone })
      .then((r) => r.data),

  /** Telegram orqali kirish — chipta va korxona botiga havola. */
  telegramLoginStart: (companyId: string) =>
    client
      .post<{ nonce: string; url: string; expiresInSeconds: number }>(
        `/customer-app/${companyId}/login/telegram`,
      )
      .then((r) => r.data),

  /** Bot odamni tanigach — sessiya tokeni (`ready`), aks holda kutish. */
  telegramLoginPoll: async (companyId: string, nonce: string) => {
    const { data } = await client.post<
      | { status: 'pending' | 'expired' }
      | { status: 'ready'; token: string; companyName: string; isNew: boolean }
    >(`/customer-app/${companyId}/login/telegram/poll`, { nonce });
    if (data.status === 'ready') token = data.token;
    return data;
  },

  verifyLogin: async (companyId: string, phone: string, code: string) => {
    const { data } = await client.post<{ token: string; companyName: string; isNew?: boolean }>(
      `/customer-app/${companyId}/login/verify`,
      { phone, code },
    );
    token = data.token;
    return data;
  },

  logout: () => client.post<{ ok: true }>('/customer-app/logout').then((r) => r.data),

  /** Telegram ichida BOSHQA raqam bilan kirish — kod faqat SMS (mehmon tokeni). */
  requestTelegramLinkCode: (phone: string) =>
    client.post<CustomerAppCodeSent>('/customer-app/telegram/link/code', { phone }).then((r) => r.data),

  verifyTelegramLink: (phone: string, code: string) =>
    client
      .post<{ ok: true; isNew: boolean }>('/customer-app/telegram/link/verify', { phone, code })
      .then((r) => r.data),

  /** «Maxfiylik siyosati» — mehmonga ham ochiq. */
  privacy: (lang: CustomerAppLocale) =>
    client.get<CustomerAppPrivacyPolicy>('/customer-app/privacy', { params: { lang } }).then((r) => r.data),
  /** Shaxsiy ma'lumotlarga rozilik (+ ixtiyoriy aksiya SMS belgisi). */
  acceptPrivacy: (promoSms: boolean) =>
    client.post<{ ok: true }>('/customer-app/profile/privacy', { promoSms }).then((r) => r.data),

  /** Aksiya SMS'iga rozilik / voz kechish. */
  setPromoSms: (consent: boolean) =>
    client.post<{ ok: true; consent: boolean }>('/customer-app/profile/promo-sms', { consent }).then((r) => r.data),
  /** Telegram'dagi Kabinetdan chiqish — shu Telegram hisobdan uziladi. */
  unlinkTelegram: () => client.post<{ ok: true }>('/customer-app/telegram/unlink').then((r) => r.data),

  /** Asosiy raqamni almashtirish — kod YANGI raqamga (SMS). */
  requestPhoneChangeCode: (phone: string) =>
    client.post<CustomerAppCodeSent>('/customer-app/profile/phone/code', { phone }).then((r) => r.data),

  verifyPhoneChange: (phone: string, code: string) =>
    client
      .post<{ ok: true; phone: string }>('/customer-app/profile/phone/verify', { phone, code })
      .then((r) => r.data),

  /** Yaqinining kartasini kuzatish — kod karta EGASIGA boradi. */
  requestFamilyCode: (phone: string) =>
    client.post<CustomerAppCodeSent>('/customer-app/family/code', { phone }).then((r) => r.data),

  verifyFamilyCode: (phone: string, code: string) =>
    client
      .post<{ ok: true; customerId: string; name: string }>('/customer-app/family/verify', { phone, code })
      .then((r) => r.data),

  /** `expectContact` — Kabinet hozir raqam so'raydi (bot kontaktni Kabinet uchun ulaydi). */
  session: async (
    companyId: string,
    initData: string,
    opts: { expectContact?: boolean } = {},
  ) => {
    const { data } = await client.post<CustomerAppSession>(
      `/customer-app/${companyId}/session`,
      { initData, ...(opts.expectContact ? { expectContact: true } : {}) },
    );
    // Mehmonga ham token — faqat ochiq ma'lumot uchun (narxlar, xarita).
    token = data.linked ? data.token : (data.guestToken ?? null);
    return data;
  },

  overview: (lang: CustomerAppLocale) =>
    client
      .get<CustomerAppOverview>('/customer-app/me', { params: { lang } })
      .then((r) => r.data),

  catalog: (lang: CustomerAppLocale) =>
    client
      .get<CustomerAppCatalog>('/customer-app/catalog', { params: { lang } })
      .then((r) => r.data),

  announcements: (lang: CustomerAppLocale) =>
    client
      .get<CustomerAppAnnouncement[]>('/customer-app/announcements', { params: { lang } })
      .then((r) => r.data),

  announcement: (id: string, lang: CustomerAppLocale) =>
    client
      .get<CustomerAppAnnouncement>(`/customer-app/announcements/${id}`, { params: { lang } })
      .then((r) => r.data),

  /** Foydali maslahatlar — eski serverda yo'q (404 → bo'sh). */
  articles: (lang: CustomerAppLocale) =>
    client.get<CustomerAppArticleCard[]>('/customer-app/articles', { params: { lang } }).then((r) => r.data),

  article: (id: string, lang: CustomerAppLocale) =>
    client.get<CustomerAppArticle>(`/customer-app/articles/${id}`, { params: { lang } }).then((r) => r.data),

  articleSeen: (id: string) =>
    client.post<{ ok: true }>(`/customer-app/articles/${id}/seen`).then((r) => r.data),

  /** Ko'rdi / tugmani bosdi — e'lon natijasi (mehmon sanalmaydi). Xatosi e'tiborsiz. */
  announcementSeen: (id: string, click = false) =>
    client
      .post<{ ok: true }>(`/customer-app/announcements/${id}/seen`, { click })
      .then((r) => r.data)
      .catch(() => undefined),

  /** Kabinetdan birinchi buyurtma bonusi — forma tepasida aytiladi. */
  promoBonus: () =>
    client.get<CustomerAppPromoOffers>('/customer-app/promo/bonus').then((r) => r.data),

  /** «Do'stingizni taklif qiling» — havola, mukofot, do'stlar. */
  referral: () => client.get<CustomerAppReferral>('/customer-app/referral').then((r) => r.data),
  bonus: () => client.get<CustomerAppBonus>('/customer-app/bonus').then((r) => r.data),
  /** «Bonus» sahifasidagi QR — har daqiqada almashadi. */
  bonusQr: () =>
    client.get<{ code: string; expiresAt: string }>('/customer-app/bonus/qr').then((r) => r.data),
  setBirthday: (date: string) => client.post('/customer-app/profile/birthday', { date }).then((r) => r.data),
  setOrderBonus: (orderNumber: number, use: boolean) =>
    client
      .post<{ amount: number; optOut: boolean }>(`/customer-app/orders/${orderNumber}/bonus`, { use })
      .then((r) => r.data),

  /** «Tekshirish»: kod shu mijozga yaraydimi. */
  checkPromo: (code: string) =>
    client.post<CustomerAppPromoCheck>('/customer-app/promo/check', { code }).then((r) => r.data),

  submitRequest: (input: CustomerAppRequestInput) =>
    client
      .post<{ ok: true; requestId: string }>('/customer-app/requests', input)
      .then((r) => r.data),

  updateRequest: (id: string, input: CustomerAppRequestInput) =>
    client
      .put<{ ok: true; requestId: string }>(`/customer-app/requests/${id}`, input)
      .then((r) => r.data),

  addresses: () =>
    client.get<CustomerAppSavedAddress[]>('/customer-app/addresses').then((r) => r.data),

  saveAddress: (input: CustomerAppSavedAddressInput, id?: string) =>
    (id
      ? client.put<CustomerAppSavedAddress>(`/customer-app/addresses/${id}`, input)
      : client.post<CustomerAppSavedAddress>('/customer-app/addresses', input)
    ).then((r) => r.data),

  makeMainAddress: (id: string) =>
    client
      .put<CustomerAppSavedAddress>(`/customer-app/addresses/${id}/main`)
      .then((r) => r.data),

  /** «Ulangan hisoblarim» — xodim mijoz sahifasida ko'radigan ro'yxatning o'zi. */
  links: () => client.get<CustomerAppLinks>('/customer-app/links').then((r) => r.data),

  removeAddress: (id: string) =>
    client.delete<{ ok: true }>(`/customer-app/addresses/${id}`).then((r) => r.data),

  geoSearch: (q: string) =>
    client.get<CustomerAppGeoHit[]>('/customer-app/geo/search', { params: { q } }).then((r) => r.data),

  geoReverse: (lat: number, lng: number) =>
    client
      .get<CustomerAppGeoHit | null>('/customer-app/geo/reverse', { params: { lat, lng } })
      .then((r) => r.data),

  /** Ism va qo'shimcha raqam — mijozning o'zi (bo'sh `phone2` — olib tashlash). */
  updateProfile: (body: { fullName?: string; phone2?: string }) =>
    client.put<{ ok: true }>('/customer-app/profile', body).then((r) => r.data),

  /** Asosiy raqamni almashtirish: keyingi kontakt (Telegram tasdig'i) shu maqsadda. */
  startPhoneChange: () =>
    client.post<{ ok: true }>('/customer-app/profile/phone').then((r) => r.data),

  /** Oila a'zosi: boshqa kartaga o'tish — yangi token shu kartani ochadi. */
  switchCard: async (customerId: string) => {
    const { data } = await client.post<{ token: string }>('/customer-app/cards/switch', { customerId });
    token = data.token;
  },

  muteCard: (customerId: string, muted: boolean) =>
    client.post<{ ok: true }>(`/customer-app/cards/${customerId}/mute`, { muted }).then((r) => r.data),

  /** Kuzatishni to'xtatish — so'ng o'z kartasiga qaytadi. */
  leaveCard: async (customerId: string) => {
    const { data } = await client.post<{ token: string }>(`/customer-app/cards/${customerId}/leave`);
    token = data.token;
  },

  /** Karta egasi kuzatuvchini olib tashlaydi. */
  removeFollower: (linkId: string) =>
    client.delete<{ ok: true }>(`/customer-app/followers/${linkId}`).then((r) => r.data),

  cancelRequest: (id: string) =>
    client.delete<{ ok: true }>(`/customer-app/requests/${id}`).then((r) => r.data),

  /** Bekor qilingandan keyin — ixtiyoriy sabab (botdagi bilan bir kodlar). */
  cancelReason: (id: string, reason: CustomerAppCancelReason) =>
    client
      .post<{ ok: true }>(`/customer-app/requests/${id}/cancel-reason`, { reason })
      .then((r) => r.data),

  messages: (lang: CustomerAppLocale) =>
    client
      .get<CustomerAppMessages>('/customer-app/messages', { params: { lang } })
      .then((r) => r.data),

  readMessages: (ids?: string[]) =>
    client.post<{ ok: true }>('/customer-app/messages/read', ids ? { ids } : {}).then((r) => r.data),

  /** Kabinet AI suhbati — yoqilganmi va tarix (faqat brauzer sessiyasi). */
  aiChat: () =>
    client.get<CustomerAppAiChat>('/customer-app/ai/chat').then((r) => r.data),

  /** Savol — javob 10–45 soniya o'ylanishi mumkin. */
  aiAsk: (text: string, lang: CustomerAppLocale) =>
    client
      .post<CustomerAppAiTurn>('/customer-app/ai/chat', { text, lang }, { timeout: 90_000 })
      .then((r) => r.data),

  /** Mikrofon → matn; `null` — eshitib bo'lmadi. Matnni mijoz o'zi yuboradi. */
  aiVoice: (blob: Blob, lang: CustomerAppLocale) => {
    const form = new FormData();
    form.append('audio', blob, blob.type.includes('mp4') ? 'voice.m4a' : 'voice.webm');
    return client
      .post<{ text: string | null }>('/customer-app/ai/voice', form, {
        params: { lang },
        timeout: 60_000,
        headers: { 'Content-Type': 'multipart/form-data' },
      })
      .then((r) => r.data.text ?? '');
  },

  payments: () =>
    client.get<CustomerAppPayment[]>('/customer-app/payments').then((r) => r.data),

  setLocale: (locale: CustomerAppLocale) =>
    client
      .post<{ ok: true; locale: CustomerAppLocale }>('/customer-app/locale', { locale })
      .then((r) => r.data),

  pay: (orderNumber: number, full = false) =>
    client
      .post<CustomerAppPayResult>(`/customer-app/orders/${orderNumber}/pay`, { full })
      .then((r) => r.data),

  rate: (
    orderNumber: number,
    stars: number,
    comment: string | null,
    reason: CustomerAppRatingReason | null = null,
    itemIds: string[] = [],
  ) =>
    client
      .post<{ ok: true }>(`/customer-app/orders/${orderNumber}/rating`, {
        stars,
        comment,
        reason,
        ...(itemIds.length ? { itemIds } : {}),
      })
      .then((r) => r.data),

  complain: (
    orderNumber: number,
    reason: CustomerAppRatingReason | null,
    comment: string | null,
    itemIds: string[] = [],
  ) =>
    client
      .post<{ ok: true }>(`/customer-app/orders/${orderNumber}/complaint`, {
        reason,
        comment,
        ...(itemIds.length ? { itemIds } : {}),
      })
      .then((r) => r.data),

  order: (orderNumber: number, lang: CustomerAppLocale) =>
    client
      .get<CustomerAppOrderDetail>(`/customer-app/orders/${orderNumber}`, {
        params: { lang },
      })
      .then((r) => r.data),
};
