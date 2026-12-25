import { registerDecorator, ValidationArguments } from 'class-validator';
import { isCommonPassword } from '../utils/common-password.util';

export const COMMON_PASSWORD_MESSAGE =
  'Bu parolni topish oson. Boshqasini tanlang, masalan ikki so‘z va raqam';

/**
 * Yangi parol o'rnatiladigan HAR joyda turadi. Kirish (`LoginDto`) va joriy
 * parolda turmaydi: eski oddiy paroli bor xodim ishdan chetda qolmasin.
 */
export function IsNotCommonPassword() {
  return (object: object, propertyName: string) => {
    registerDecorator({
      name: 'isNotCommonPassword',
      target: object.constructor,
      propertyName,
      options: { message: COMMON_PASSWORD_MESSAGE },
      validator: {
        validate(value: unknown, args: ValidationArguments) {
          if (typeof value !== 'string') return true;
          const dto = args.object as { phone?: unknown; adminPhone?: unknown };
          const phone = dto.phone ?? dto.adminPhone;
          return !isCommonPassword(
            value,
            typeof phone === 'string' ? phone : undefined,
          );
        },
      },
    });
  };
}
