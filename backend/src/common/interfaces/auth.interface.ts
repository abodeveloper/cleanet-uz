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
}

export interface AuthUser extends JwtPayload {
  userId: string;
}
