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
import { UserPresenceService } from '../services/user-presence.service';

@Injectable()
export class TenantInterceptor implements NestInterceptor {
  constructor(private readonly presence: UserPresenceService) {}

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

    // Har autentifikatsiyalangan so‘rov — oxirgi faollik (throttle ichida).
    this.presence.touch(user.userId);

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
