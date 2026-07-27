import { UserRole } from '../enums';

export interface JwtPayload {
  sub: string;
  companyId: string | null;
  role: UserRole;
  fullName: string;
}

export interface AuthUser extends JwtPayload {
  userId: string;
}
