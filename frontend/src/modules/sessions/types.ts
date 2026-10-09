/** `GET /auth/sessions` va `GET /users/:id/sessions` qatori. */
export interface ActiveSession {
  id: string;
  /** `web` | `ios` | `android` */
  platform: string;
  /** Mobil ilova yuboradi («iPhone 15 Pro»); web'da bo'sh. */
  deviceName: string | null;
  userAgent: string | null;
  ipAddress: string | null;
  face: boolean;
  createdAt: string;
  lastSeenAt: string;
  /** So'rov yuborgan qurilmaning o'zi. */
  current: boolean;
}

/** Kirishda mijoz o'zi aytadigan qurilma ma'lumoti. */
export interface ClientDeviceInfo {
  clientPlatform?: 'web' | 'ios' | 'android';
  deviceName?: string;
}

/** `PATCH /auth/password` javobi. */
export interface ChangePasswordResult {
  message: string;
  /** Chiqarilgan boshqa qurilmalar soni. */
  revokedSessions: number;
  /**
   * Faqat eski (qurilmaga bog'lanmagan) token bilan o'zgartirilganda:
   * u token ham yopildi, shu qurilma uchun yangisi berildi — mijoz SAQLASHI
   * shart, aks holda keyingi so'rovda o'zi ham chiqib ketadi.
   */
  accessToken?: string;
}
