import { ForbiddenException, Injectable } from '@nestjs/common';
import { TenantContext } from '../context/tenant.context';
import { UserRole } from '../enums';

@Injectable()
export class TenantService {
  requireCompanyId(): string {
    const companyId = TenantContext.getCompanyId();
    if (!companyId) {
      throw new ForbiddenException('Korxona konteksti topilmadi');
    }
    return companyId;
  }

  isSuperAdmin(): boolean {
    return TenantContext.getRole() === UserRole.SUPER_ADMIN;
  }
}
