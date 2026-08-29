/**
 * Ulashilgan domen modullari (`frontend/src/modules/*`) `@/api` dan shularni
 * kutadi. Mobilda `api` — SecureStore token'i bilan ishlaydigan axios mijozi,
 * qolgani esa web fayllarining o'zi (drift bo'lmasin uchun nusxa emas).
 */
export { API_URL, api, mediaUrl } from './client';
export { queryKeys } from './query-keys';
export type { PaginatedResponse, PaginationMeta } from '../../../frontend/src/api/types';
export {
  DEFAULT_PAGE_SIZE,
  PAGE_SIZE_OPTIONS,
} from '../../../frontend/src/api/types';
