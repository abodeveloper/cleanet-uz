import { api } from '@/api';

export type TelephonyProviderKind = 'zadarma';

export interface TelephonySettingsView {
  provider: TelephonyProviderKind | null;
  apiKey: string | null;
  /** Secret hech qachon qaytarilmaydi — faqat kiritilgan-kiritilmagani. */
  hasApiSecret: boolean;
  enabled: boolean;
  /** Provayder kabinetiga qo'yiladigan manzil. Token birinchi saqlashda yaraladi. */
  webhookUrl: string | null;
}

export type CallDirection = 'incoming' | 'outgoing' | 'internal';
export type CallStatus =
  | 'ringing'
  | 'answered'
  | 'missed'
  | 'busy'
  | 'cancelled'
  | 'failed';

export interface TelephonyCall {
  id: string;
  direction: CallDirection;
  status: CallStatus;
  callerNumber: string;
  calleeNumber: string | null;
  internalExtension: string | null;
  startedAt: string;
  answeredAt: string | null;
  endedAt: string | null;
  durationSec: number;
  hasRecording: boolean;
  customer: { id: string; fullName: string; phoneNumber: string } | null;
  operator: { id: string; fullName: string } | null;
}

export interface UpdateTelephonySettingsPayload {
  provider?: TelephonyProviderKind;
  apiKey?: string;
  /** Bo'sh yuborilsa avvalgi secret saqlanib qoladi. */
  apiSecret?: string;
  enabled?: boolean;
}

export interface ImportCallsPayload {
  /** ISO sana. Berilmasa — oxirgi oy. */
  from?: string;
  to?: string;
}

export interface ImportCallsResult {
  /** Provayder tarixida topilgan qo'ng'iroqlar. */
  fetched: number;
  /** Bazaga yangi qo'shilgani. */
  created: number;
  /** Mavjud yozuvda bo'sh maydonlari to'ldirilgani. */
  updated: number;
}

export const telephonyApi = {
  getSettings: () =>
    api.get<TelephonySettingsView>('/telephony/settings').then((r) => r.data),

  updateSettings: (data: UpdateTelephonySettingsPayload) =>
    api
      .patch<TelephonySettingsView>('/telephony/settings', data)
      .then((r) => r.data),

  /** Provayder tarixidan yo'qolgan qo'ng'iroqlarni tortib oladi. */
  importCalls: (data: ImportCallsPayload = {}) =>
    api
      .post<ImportCallsResult>('/telephony/import', data)
      .then((r) => r.data),

  /**
   * Yozuvni o'z serverimizdan oladi (provayder havolasi brauzerga chiqmaydi).
   * Autentifikatsiya sarlavhasi kerak bo'lgani uchun `<audio src>` ga
   * to'g'ridan-to'g'ri bera olmaymiz — blob qilib olamiz. Yon foyda: fayl
   * xotirada bo'lgach, to'lqinning istalgan joyiga bosish bir zumda ishlaydi.
   */
  fetchRecording: (
    callId: string,
    onProgress?: (percent: number) => void,
  ): Promise<string> =>
    api
      .get<Blob>(`/telephony/calls/${callId}/recording`, {
        responseType: 'blob',
        onDownloadProgress: (e) => {
          if (onProgress && e.total) {
            onProgress(Math.min(100, Math.round((e.loaded / e.total) * 100)));
          }
        },
      })
      .then((r) =>
        URL.createObjectURL(new Blob([r.data], { type: 'audio/mpeg' })),
      ),
};
