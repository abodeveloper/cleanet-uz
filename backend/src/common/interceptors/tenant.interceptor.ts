import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
  UnauthorizedException,
} from '@nestjs/common';
import { Observable } from 'rxjs';
import type { Request } from 'express';
import { TenantContext } from '../context/tenant.context';
import { extractRequestMeta } from '../utils/request-meta.util';
import { UserRole } from '../enums';
import { AuthUser } from '../interfaces/auth.interface';

@Injectable()
export class TenantInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const request = context
      .switchToHttp()
      .getRequest<Request & { user?: AuthUser }>();
    const user = request.user;

    if (!user) {
      return next.handle();
    }

    if (user.role !== UserRole.SUPER_ADMIN && !user.companyId) {
      throw new UnauthorizedException('Korxona identifikatori topilmadi');
    }

    const { ipAddress, userAgent } = extractRequestMeta(request);

    return new Observable((observer) => {
      TenantContext.run(
        {
          companyId: user.companyId,
          userId: user.userId,
          role: user.role,
          ipAddress,
          userAgent,
        },
        () => {
          next.handle().subscribe({
            next: (value) => observer.next(value),
            error: (error) => observer.error(error),
            complete: () => observer.complete(),
          });
        },
      );
    });
  }
}
