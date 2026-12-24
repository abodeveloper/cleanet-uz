import { api } from '@/api';

export type ArticleStatus = 'draft' | 'published';
export type ArticleBotStatus = 'scheduled' | 'sending' | 'sent' | 'cancelled' | null;

export interface ArticleSection {
  title: string;
  text: string;
  photo: string | null;
}

/** Rahbar ko'radigan maqola — natijalari bilan. */
export interface Article {
  id: string;
  title: string;
  summary: string;
  photo: string | null;
  sections: ArticleSection[];
  serviceId: string | null;
  service: { id: string; name: string; kind: string } | null;
  status: ArticleStatus;
  publishedAt: string | null;
  createdAt: string;
  bot: { status: ArticleBotStatus; sendAt: string | null; total: number; sent: number };
  /** `orders` — maqola ostidagi formadan kelgan murojaatdan ochilgan buyurtmalar. */
  stats: { views: number; requests: number; orders: number };
}

export interface ArticleInput {
  title?: string;
  summary?: string;
  photo?: string | null;
  sections?: ArticleSection[];
  serviceId?: string | null;
  status?: ArticleStatus;
  sendToBot?: boolean;
}

export interface ArticleDraft {
  title: string;
  summary: string;
  sections: { title: string; text: string }[];
}

export const articlesApi = {
  list: () => api.get<{ botReady: boolean; items: Article[] }>('/articles').then((r) => r.data),
  get: (id: string) => api.get<Article>(`/articles/${id}`).then((r) => r.data),
  /** Rasm serverda kichraytiriladi va metama'lumotdan (GPS) tozalanadi. */
  uploadPhoto: (file: File) => {
    const formData = new FormData();
    formData.append('file', file);
    return api
      .post<{ url: string }>('/articles/photos', formData, { headers: { 'Content-Type': 'multipart/form-data' } })
      .then((r) => r.data.url);
  },
  /** AI qoralamasi — saqlanmaydi, formaga tushadi. */
  aiDraft: (input: { topic: string; locale: string }) =>
    api.post<ArticleDraft>('/articles/ai-draft', input, { timeout: 60_000 }).then((r) => r.data),
  create: (input: ArticleInput) => api.post<Article>('/articles', input).then((r) => r.data),
  update: (id: string, input: ArticleInput) => api.patch<Article>(`/articles/${id}`, input).then((r) => r.data),
  remove: (id: string) => api.delete(`/articles/${id}`).then(() => undefined),
};
