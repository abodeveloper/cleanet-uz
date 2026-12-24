import { api } from '@/api';

export type AnnouncementKind = 'promo' | 'news' | 'notice';
export type AnnouncementButton = 'order' | 'details' | 'none';
export type AnnouncementAudience = 'all' | 'customers' | 'prospects';
export type AnnouncementPhase = 'draft' | 'scheduled' | 'active' | 'ended';
export type AnnouncementBotStatus = 'scheduled' | 'sending' | 'sent' | 'cancelled' | null;

/** Rahbar ko'radigan e'lon — natijalari bilan. */
export interface Announcement {
  id: string;
  kind: AnnouncementKind;
  title: string;
  body: string;
  photo: string | null;
  button: AnnouncementButton;
  service: { id: string; name: string } | null;
  serviceId: string | null;
  audience: AnnouncementAudience;
  status: 'draft' | 'published';
  phase: AnnouncementPhase;
  /** Matndagi kodning aksiyasi to'xtagan — mijozga ko'rinmaydi (`phase` = `ended`). */
  promoStopped?: boolean;
  startsAt: string;
  endsAt: string | null;
  pinned: boolean;
  bot: {
    status: AnnouncementBotStatus;
    sendAt: string | null;
    startedAt: string | null;
    finishedAt: string | null;
    total: number;
    sent: number;
    blocked: number;
    failed: number;
    pending: number;
    optedOut: number;
  };
  /**
   * `requests` — aynan shu e'lon formasidan yuborilgan murojaatlar, `orders` —
   * ulardan ochilgan buyurtmalar, `later` — tugmani bosib, keyin boshqa yo'l
   * bilan bog'langanlar (7 kun; eski server yubormaydi).
   */
  stats: { views: number; clicks: number; requests: number; orders?: number; later?: number };
}

export interface AnnouncementInput {
  kind?: AnnouncementKind;
  title?: string;
  body?: string;
  photo?: string | null;
  button?: AnnouncementButton;
  serviceId?: string | null;
  audience?: AnnouncementAudience;
  status?: 'draft' | 'published';
  startsAt?: string | null;
  endsAt?: string | null;
  pinned?: boolean;
  sendToBot?: boolean;
  botSendAt?: string | null;
}

export interface AnnouncementAudienceCounts {
  total: number;
  bot: number;
  notLinked: number;
  optedOut: number;
}

export const announcementsApi = {
  list: () =>
    api
      .get<{ botReady: boolean; items: Announcement[] }>('/announcements')
      .then((r) => r.data),
  get: (id: string) => api.get<Announcement>(`/announcements/${id}`).then((r) => r.data),
  audience: (audience: AnnouncementAudience) =>
    api
      .get<AnnouncementAudienceCounts>('/announcements/audience', { params: { audience } })
      .then((r) => r.data),
  /** Rasm serverda kichraytiriladi va metama'lumotdan (GPS) tozalanadi. */
  uploadPhoto: (file: File) => {
    const formData = new FormData();
    formData.append('file', file);
    return api
      .post<{ url: string }>('/announcements/photos', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      })
      .then((r) => r.data.url);
  },
  create: (input: AnnouncementInput) =>
    api.post<Announcement>('/announcements', input).then((r) => r.data),
  update: (id: string, input: AnnouncementInput) =>
    api.patch<Announcement>(`/announcements/${id}`, input).then((r) => r.data),
  end: (id: string) => api.post<Announcement>(`/announcements/${id}/end`).then((r) => r.data),
  cancelBot: (id: string) =>
    api.post<Announcement>(`/announcements/${id}/bot/cancel`).then((r) => r.data),
  remove: (id: string) => api.delete(`/announcements/${id}`).then(() => undefined),
};
