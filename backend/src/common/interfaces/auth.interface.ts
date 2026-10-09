import { UserRole } from '../enums';

export interface JwtPayload {
  sub: string;
  companyId: string | null;
  role: UserRole;
  fullName: string;
  /**
   * Token yuz tekshiruvidan o'tib olinganmi. Korxonada yuz orqali kirish
   * yoqilgan bo'lsa, bu belgisiz token rad etiladi (`JwtStrategy`) — ya'ni
   * yoqilishi bilan parol bilan ochilgan hamma sessiya yopiladi.
   */
  face?: boolean;
  /**
   * Qurilma sessiyasi (`user_sessions.id`). `JwtStrategy` har so'rovda shu
   * qator yopilmaganini tekshiradi. Sessiyalar jadvalidan OLDIN berilgan
   * tokenlarda yo'q — ular `users.legacy_tokens_invalid_before` bilan yopiladi.
   */
  sid?: string;
  /** Imzolangan payt (soniya) — `sid` siz tokenni yopish uchun. */
  iat?: number;
}

export interface AuthUser extends JwtPayload {
  userId: string;
}
