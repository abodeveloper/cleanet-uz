import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import {
  MANAGER_GATE_KEY,
  REQUIRES_ACTION_KEY,
} from '../decorators/requires-action.decorator';
import type { CompanyActionCode } from '../permissions/action-permissions';
import { CompanyPermissionsService } from '../services/company-permissions.service';
import { UserRole } from '../enums';
import { AuthUser } from '../interfaces/auth.interface';

/**
 * `@RequiresAction(...)` bilan belgilangan endpointni korxona sozlamasi
 * bo'yicha tekshiradi. Menyuni yashirish himoya emas — haqiqiy to'siq shu yerda.
 */
@Injectable()
export class ActionPermissionGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly permissions: CompanyPermissionsService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const { user } = context.switchToHttp().getRequest<{ user: AuthUser }>();
    const managerGate = this.reflector.getAllAndOverride<CompanyActionCode>(
      MANAGER_GATE_KEY,
      [context.getHandler(), context.getClass()],
    );
    const action =
      this.reflector.getAllAndOverride<CompanyActionCode>(REQUIRES_ACTION_KEY, [
        context.getHandler(),
        context.getClass(),
      ]) ?? (user?.role === UserRole.MANAGER ? managerGate : undefined);
    if (!action) return true;

    if (user?.role === UserRole.SUPER_ADMIN) return true;
    if (!user?.companyId) {
      throw new ForbiddenException('Korxona konteksti topilmadi');
    }

    const allowed = await this.permissions.can(
      user.companyId,
      user.userId,
      user.role,
      action,
    );
    if (!allowed) {
      throw new ForbiddenException("Bu amal uchun ruxsat yo'q");
    }

    return true;
  }
}
