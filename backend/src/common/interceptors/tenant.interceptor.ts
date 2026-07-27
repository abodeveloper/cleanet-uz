import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
  UnauthorizedException,
} from '@nestjs/common';
import { Observable } from 'rxjs';
import { TenantContext } from '../context/tenant.context';
import { UserRole } from '../enums';
import { AuthUser } from '../interfaces/auth.interface';

@Injectable()
export class TenantInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const user = context.switchToHttp().getRequest<{ user?: AuthUser }>().user;

    if (!user) {
      return next.handle();
    }

    if (user.role !== UserRole.SUPER_ADMIN && !user.companyId) {
      throw new UnauthorizedException('Korxona identifikatori topilmadi');
    }

    return new Observable((observer) => {
      TenantContext.run(
        {
          companyId: user.companyId,
          userId: user.userId,
          role: user.role,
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
