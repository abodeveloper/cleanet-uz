import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { IS_PUBLIC_KEY } from '../decorators/roles.decorator';
import { ALLOW_WHEN_LOCKED_KEY } from '../decorators/subscription.decorator';
import { SubscriptionAccessMode, UserRole } from '../enums';
import { SubscriptionBlockedException } from '../exceptions/subscription-blocked.exception';
import { AuthUser } from '../interfaces/auth.interface';
import { CompanyAccessService } from '../services/company-access.service';

/** O'zgartirmaydigan (o'qish) metodlari — faqat ko'rish rejimida ochiq qoladi. */
const READ_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/**
 * Obuna holatiga qarab so'rovni o'tkazadi yoki 402 bilan to'xtatadi.
 *
 * Qaror bu yerda qayta hisoblanmaydi — `resolveSubscription` qaytargan
 * `mode` ga qarab ish ko'riladi (yagona manba shu funksiya).
 *
 * `read_only` da o'qish ochiq qolishi ataylab: obuna tugagani sexdagi
 * jarayonni to'xtatmasligi, ma'lumot ko'rinib turishi kerak. Yozuv esa
 * yopiladi — yangi buyurtma olinmaydi, to'lov qabul qilinmaydi.
 */
@Injectable()
export class CompanySubscriptionGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly companyAccess: CompanyAccessService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const [isPublic, allowWhenLocked] = [
      IS_PUBLIC_KEY,
      ALLOW_WHEN_LOCKED_KEY,
    ].map((key) =>
      this.reflector.getAllAndOverride<boolean>(key, [
        context.getHandler(),
        context.getClass(),
      ]),
    );

    if (isPublic || allowWhenLocked) {
      return true;
    }

    const request = context
      .switchToHttp()
      .getRequest<{ user?: AuthUser; method?: string }>();
    const user = request.user;

    // Super adminning obunasi yo'q — u obunani boshqaradi.
    if (!user || user.role === UserRole.SUPER_ADMIN || !user.companyId) {
      return true;
    }

    const snapshot = await this.companyAccess.getSnapshot(user.companyId);

    if (snapshot.mode === SubscriptionAccessMode.FULL) {
      return true;
    }

    if (
      snapshot.mode === SubscriptionAccessMode.READ_ONLY &&
      READ_METHODS.has((request.method ?? 'GET').toUpperCase())
    ) {
      return true;
    }

    throw new SubscriptionBlockedException(
      snapshot,
      await this.companyAccess.getSupportContacts(),
    );
  }
}
