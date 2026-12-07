import 'reflect-metadata';
import { REQUIRES_ACTION_KEY } from '../../common/decorators/requires-action.decorator';
import { ROLES_KEY } from '../../common/decorators/roles.decorator';
import { UserRole } from '../../common/enums';
import {
  canUserDoAction,
  COMPANY_ACTIONS,
} from '../../common/permissions/action-permissions';
import { PromoSmsController } from './promo-sms.controller';

/**
 * «SMS → Xabarnomalar» kimga ochiq (owner 2026-12-06): default faqat rahbar,
 * menejerga «Menejer huquqlari» dan; qoidalarni qabul qilish — doim faqat
 * rahbar. Menyuni yashirish himoya emas — shu sababli serverdagi belgilar
 * tekshiriladi.
 */
describe('promo SMS access', () => {
  const action = COMPANY_ACTIONS.PROMO_SMS_SEND;

  it('controller asks for the action and allows only owner and manager roles', () => {
    expect(Reflect.getMetadata(REQUIRES_ACTION_KEY, PromoSmsController)).toBe(
      action,
    );
    expect(Reflect.getMetadata(ROLES_KEY, PromoSmsController)).toEqual([
      UserRole.COMPANY_ADMIN,
      UserRole.MANAGER,
    ]);
  });

  it('accepting the rules stays owner-only', () => {
    const handler = Object.getOwnPropertyDescriptor(
      PromoSmsController.prototype,
      'acceptRules',
    )!.value as object;
    expect(Reflect.getMetadata(ROLES_KEY, handler)).toEqual([
      UserRole.COMPANY_ADMIN,
    ]);
  });

  it('manager is off by default and on only when the owner grants it', () => {
    expect(canUserDoAction('m1', UserRole.MANAGER, action, null)).toBe(false);
    expect(
      canUserDoAction('m1', UserRole.MANAGER, action, {
        [action]: [UserRole.MANAGER],
      }),
    ).toBe(true);
    expect(
      canUserDoAction('a1', UserRole.COMPANY_ADMIN, action, { [action]: [] }),
    ).toBe(true);
    // Operatorga berib bo'lmaydi — katalog `assignableRoles` da yo'q.
    expect(
      canUserDoAction('o1', UserRole.OPERATOR, action, {
        [action]: [UserRole.OPERATOR],
      }),
    ).toBe(false);
  });
});
