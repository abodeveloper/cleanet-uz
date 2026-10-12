import axios from 'axios';
import type {
  AttendanceDirection,
  KioskConfirmResult,
  KioskIdentifyResult,
  KioskInfo,
} from '../types';

/**
 * Korxonadagi davomat qurilmasi (faqat web).
 *
 * Umumiy `api` mijozidan ATAYLAB alohida: u xodim tokenini qo'shadi va 401
 * da sessiyani yopadi. Qurilmada xodim sessiyasi yo'q — o'z kaliti bor, va
 * uning 401 i «qurilma o'chirilgan» degani, «tizimdan chiqing» emas.
 */
const STORAGE_KEY = 'cleanet-kiosk';

export const kioskToken = {
  get: (): string | null => {
    try {
      return localStorage.getItem(STORAGE_KEY);
    } catch {
      return null;
    }
  },
  set: (token: string) => localStorage.setItem(STORAGE_KEY, token),
  clear: () => localStorage.removeItem(STORAGE_KEY),
};

const client = axios.create({
  baseURL: import.meta.env.VITE_API_URL ?? '/api',
});

client.interceptors.request.use((config) => {
  const token = kioskToken.get();
  if (token) config.headers['x-kiosk-token'] = token;
  return config;
});

/** Server xabari (o'zbekcha) yoki `null`. */
export function kioskErrorMessage(error: unknown): string | null {
  if (axios.isAxiosError(error)) {
    const message = (error.response?.data as { message?: unknown } | undefined)?.message;
    if (typeof message === 'string') return message;
    if (Array.isArray(message) && typeof message[0] === 'string') return message[0];
  }
  return null;
}

export function isKioskUnauthorized(error: unknown): boolean {
  return axios.isAxiosError(error) && error.response?.status === 401;
}

const frameForm = (frame: Blob, extra: Record<string, string> = {}) => {
  const form = new FormData();
  form.append('frame', frame, 'frame.jpg');
  for (const [k, v] of Object.entries(extra)) form.append(k, v);
  return form;
};

export const kioskApi = {
  /** Ulash kodi bilan ulanadi — kalit faqat shu javobda keladi. */
  pair: (code: string) =>
    client.post<{ token: string }>('/attendance/kiosk/pair', { code }).then((r) => r.data),

  info: () => client.get<KioskInfo>('/attendance/kiosk/info').then((r) => r.data),

  staff: () =>
    client
      .get<{ userId: string; fullName: string }[]>('/attendance/kiosk/staff')
      .then((r) => r.data),

  identify: (frame: Blob) =>
    client
      .post<KioskIdentifyResult>('/attendance/kiosk/identify', frameForm(frame))
      .then((r) => r.data),

  verify: (userId: string, frame: Blob) =>
    client
      .post<KioskIdentifyResult>('/attendance/kiosk/verify', frameForm(frame, { userId }))
      .then((r) => r.data),

  /**
   * Kelish yoki ketishni SERVER aniqlaydi (bazadagi ochiq kelishdan).
   * `direction` faqat yaqinda kelgan odam ATAYLAB bosgan «Ishdan
   * ketyapman» uchun — boshqa holatda server unga qaramaydi.
   */
  confirm: (ticket: string, direction?: AttendanceDirection) =>
    client
      .post<KioskConfirmResult>('/attendance/kiosk/confirm', { ticket, direction })
      .then((r) => r.data),

  /**
   * Tanilgan odamning KIRITILGAN yuz rasmi — faqat amaldagi chipta bilan.
   * Blob bo'lib olinadi va keshlanmaydi (biometrik ma'lumot).
   */
  ticketPhoto: (ticket: string) =>
    client
      .get<Blob>(`/attendance/kiosk/ticket/${ticket}/photo`, { responseType: 'blob' })
      .then((r) => r.data),
};
