import axios from 'axios';
import type {
  CustomerAppCatalog,
  CustomerAppLocale,
  CustomerAppPayResult,
  CustomerAppCancelReason,
  CustomerAppMessages,
  CustomerAppGeoHit,
  CustomerAppSavedAddress,
  CustomerAppSavedAddressInput,
  CustomerAppPayment,
  CustomerAppRatingReason,
  CustomerAppRequestInput,
  CustomerAppOrderDetail,
  CustomerAppOverview,
  CustomerAppSession,
} from '../types';

/**
 * Mijoz Telegram Mini App'i (faqat web).
 *
 * Umumiy `api` mijozidan ATAYLAB alohida: u xodim tokenini qo'shadi va 401
 * da xodimni login sahifasiga yuboradi. Bu yerda xodim yo'q — mijoz tokeni
 * Telegram imzosidan olinadi va faqat XOTIRADA turadi (ilova har ochilganda
 * qayta beriladi).
 */
let token: string | null = null;

const client = axios.create({
  baseURL: import.meta.env.VITE_API_URL ?? '/api',
});

client.interceptors.request.use((config) => {
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

export const customerAppApi = {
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
