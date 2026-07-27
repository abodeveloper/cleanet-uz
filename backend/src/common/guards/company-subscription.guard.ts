import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { IS_PUBLIC_KEY } from '../decorators/roles.decorator';
import { UserRole } from '../enums';
import { AuthUser } from '../interfaces/auth.interface';
import { CompanyAccessService } from '../services/company-access.service';

@Injectable()
export class CompanySubscriptionGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly companyAccess: CompanyAccessService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    if (isPublic) {
      return true;
    }

    const request = context.switchToHttp().getRequest<{ user?: AuthUser }>();
    const user = request.user;

    if (!user || user.role === UserRole.SUPER_ADMIN || !user.companyId) {
      return true;
    }

    await this.companyAccess.assertAccess(user.companyId);
    return true;
  }
}
