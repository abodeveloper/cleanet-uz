import { api } from '@/api';
import type { FaceAuthStatus, LoginTokenResponse } from './face-login';

/** Web chaqiruvlari. Mobil multipart'ni o'z `postMultipart` bilan yuboradi. */
const multipart = { headers: { 'Content-Type': 'multipart/form-data' } };

export const FACE_LOGIN_PATH = '/auth/login/face';

export const faceAuthApi = {
  /** Kirishning 2-qadami: `challengeId`, `front`, `action`. */
  login: (form: FormData) =>
    api
      .post<LoginTokenResponse>(FACE_LOGIN_PATH, form, multipart)
      .then((r) => r.data),

  status: () => api.get<FaceAuthStatus>('/face-auth/status').then((r) => r.data),

  /** `photo` + `consent=true`. */
  enroll: (userId: string, form: FormData) =>
    api
      .put<{ userId: string; enrolledAt: string }>(
        `/face-auth/users/${userId}`,
        form,
        multipart,
      )
      .then((r) => r.data),

  remove: (userId: string) =>
    api
      .delete<{ userId: string; removed: boolean }>(`/face-auth/users/${userId}`)
      .then((r) => r.data),

  /** Faqat shu maydon yuboriladi — sozlamalar formasining qolgani tegilmaydi. */
  setRequired: (required: boolean) =>
    api
      .patch<{ faceLoginRequired?: boolean }>('/companies/me', {
        faceLoginRequired: required,
      })
      .then((r) => r.data),
};
