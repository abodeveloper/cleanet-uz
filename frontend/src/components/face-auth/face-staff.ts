/** Yuz holati va xodimlar ro'yxati — ikkala tab bitta keshni ulashadi. */
export const FACE_STATUS_KEY = ['face-auth', 'status'] as const;
export const FACE_STAFF_KEY = ['users', 'face-login-staff'] as const;

export interface FaceStaffRow {
  id: string;
  fullName: string;
  role: string;
  avatarUrl?: string | null;
}

/** «Xodimlar yuzlari» tabining manzili. */
export const FACES_TAB_HREF = '/settings?tab=faces';
