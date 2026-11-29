import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/api';
import { appToast } from '@/lib/app-toast';

/** E'lonning SMS (reklama) kanali — matn, moderatsiya, oluvchilar, narx taxmini. */
export type AnnouncementSmsView = {
  /** Korxonada mijoz SMS'i yoqilgan. */
  available: boolean;
  off: 'platform' | 'not_allowed' | 'company' | null;
  text: string;
  textMax: number;
  /** Moderatsiyaga va yuborishga ketadigan to'liq matn. */
  full: string | null;
  parts: number;
  problem: 'empty' | 'too_long' | null;
  moderation: 'moderation' | 'approved' | 'rejected' | null;
  /** Nom yoki telefon o'zgargani uchun tasdiqlangan matn eskirgan. */
  stale: boolean;
  submittedAt: string | null;
  recipients: number;
  estimate: number;
  balance: number;
  enough: boolean;
  submitAllowed: boolean;
  send: AnnouncementSmsSend;
};

export type AnnouncementSmsSendError =
  | 'by_owner'
  | 'not_published'
  | 'ended'
  | 'not_approved'
  | 'text_changed'
  | 'sms_off'
  | 'no_recipients'
  | 'eskiz_low'
  | 'balance';

/** Yuborish holati: rejada → ketmoqda → ketdi (yoki bekor). */
export type AnnouncementSmsSend = {
  status: 'scheduled' | 'sending' | 'sent' | 'cancelled' | null;
  sendAt: string | null;
  total: number | null;
  reserved: number | null;
  /** Eskiz haqiqiy narxi (ustama bilan) — yakundan keyin. */
  cost: number | null;
  error: AnnouncementSmsSendError | string | null;
  pending: number;
  sent: number;
  delivered: number;
  failed: number;
  skipped: number;
};

const key = (id: string) => ['announcement-sms', id] as const;

export const announcementSmsApi = {
  get: (id: string) => api.get<AnnouncementSmsView>(`/announcements/${id}/sms`).then((r) => r.data),
  setText: (id: string, text: string) =>
    api.put<AnnouncementSmsView>(`/announcements/${id}/sms`, { text }).then((r) => r.data),
  submit: (id: string) => api.post<AnnouncementSmsView>(`/announcements/${id}/sms/submit`).then((r) => r.data),
  schedule: (id: string, sendAt: string | null) =>
    api.post<AnnouncementSmsView>(`/announcements/${id}/sms/schedule`, { sendAt }).then((r) => r.data),
  cancel: (id: string) => api.post<AnnouncementSmsView>(`/announcements/${id}/sms/cancel`).then((r) => r.data),
};

export function useAnnouncementSms(id: string) {
  return useQuery({
    queryKey: key(id),
    queryFn: () => announcementSmsApi.get(id),
    // Ketayotgan yuborish jarayoni ko'rinsin.
    refetchInterval: (q) => {
      const st = q.state.data?.send.status;
      return st === 'sending' || st === 'scheduled' ? 10_000 : false;
    },
  });
}

export function useSetAnnouncementSmsText(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (text: string) => announcementSmsApi.setText(id, text),
    onSuccess: (data) => qc.setQueryData(key(id), data),
    onError: appToast.fromError,
  });
}

export function useSubmitAnnouncementSms(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => announcementSmsApi.submit(id),
    onSuccess: (data) => {
      qc.setQueryData(key(id), data);
      appToast.success('announcementSms.submitted');
    },
    onError: appToast.fromError,
  });
}

export function useScheduleAnnouncementSms(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (sendAt: string | null) => announcementSmsApi.schedule(id, sendAt),
    onSuccess: (data) => {
      qc.setQueryData(key(id), data);
      appToast.success('announcementSms.send.scheduledToast');
    },
    onError: appToast.fromError,
  });
}

export function useCancelAnnouncementSms(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => announcementSmsApi.cancel(id),
    onSuccess: (data) => qc.setQueryData(key(id), data),
    onError: appToast.fromError,
  });
}
