import { api } from '@/api';

/** Korxona portfoliosi — mijoz botida va «Kabinet» da ko'rinadigan oldin/keyin ishlar. */
export interface PortfolioItem {
  id: string;
  beforePhoto: string;
  afterPhoto: string;
  combinedPhoto: string | null;
  title: string | null;
  /** Ish haqida 1–2 jumla (eski serverda yo'q). */
  description?: string | null;
  serviceId: string | null;
  service: { id: string; name: string } | null;
  published: boolean;
  sortOrder: number;
}

export interface PortfolioInput {
  beforePhoto?: string;
  afterPhoto?: string;
  title?: string | null;
  description?: string | null;
  serviceId?: string | null;
  published?: boolean;
}

export interface PortfolioServiceOption {
  id: string;
  name: string;
  /** Buyumning o'zi, turisiz: «Gilam». */
  item: string;
  kind: string | null;
}

/** Buyum nomi kiritilmagan eski xizmat: «Gilam yuvish (Oddiy)» → «Gilam yuvish». */
function itemFromName(name: string): string {
  return name.replace(/\s*\([^)]*\)\s*$/, '').trim() || name;
}

export const portfolioApi = {
  list: () => api.get<PortfolioItem[]>('/portfolio').then((r) => r.data),

  /** Rasm serverda kichraytiriladi va metama'lumotdan (GPS) tozalanadi. */
  uploadPhoto: (file: File) => {
    const formData = new FormData();
    formData.append('file', file);
    return api
      .post<{ url: string }>('/portfolio/photos', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      })
      .then((r) => r.data.url);
  },

  create: (input: PortfolioInput) =>
    api.post<PortfolioItem>('/portfolio', input).then((r) => r.data),

  update: (id: string, input: PortfolioInput) =>
    api.patch<PortfolioItem>(`/portfolio/${id}`, input).then((r) => r.data),

  remove: (id: string) => api.delete(`/portfolio/${id}`).then(() => undefined),

  reorder: (ids: string[]) => api.put('/portfolio/order', { ids }).then(() => undefined),

  /** Ixtiyoriy bog'lanish uchun faol xizmatlar. */
  services: () =>
    api
      .get<{ data: { id: string; name: string; itemName?: string | null; itemKind?: string | null }[] }>('/services', {
        params: { isActive: 'true', limit: 100 },
      })
      .then((r) => 
        r.data.data.map((s) => ({
          id: s.id,
          name: s.name,
          item: s.itemName?.trim() || itemFromName(s.name),
          kind: s.itemKind ?? null,
        })),
      ),
};
