import { ROLES_KEY } from '../../common/decorators/roles.decorator';
import { UserRole } from '../../common/enums';
import { OperationsController } from './operations.controller';

/** «Tahlil» javobida xodimning ishda bo'lmagani va ruxsat tavsiyasi bor. */
it('«Tahlil» — faqat rahbar va menejer', () => {
  const handler = Object.getOwnPropertyDescriptor(
    OperationsController.prototype,
    'getWorkshopWeek',
  )!.value as object;
  expect(Reflect.getMetadata(ROLES_KEY, handler)).toEqual([
    UserRole.COMPANY_ADMIN,
    UserRole.MANAGER,
  ]);
});
