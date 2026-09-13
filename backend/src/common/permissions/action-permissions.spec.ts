import { UserRole } from '../enums';
import {
  COMPANY_ACTIONS,
  COMPANY_ACTION_CATALOG,
  COMPANY_ACTION_CODES,
  canRoleDoAction,
  canUserDoAction,
  normalizeActionGrant,
  resolveActionRoles,
  resolveAllActionRoles,
  resolveAllowedActions,
  sanitizeActionPermissions,
} from './action-permissions';

const INTAKE = COMPANY_ACTIONS.INTAKE_CONFIRM;
const WAREHOUSE = COMPANY_ACTIONS.WAREHOUSE_DISPATCH;

describe('korxona amal huquqlari', () => {
  it('sozlanmagan korxonada rahbar + menejer (default)', () => {
    expect(resolveActionRoles(INTAKE, null)).toEqual([
      UserRole.COMPANY_ADMIN,
      UserRole.MANAGER,
    ]);
    expect(resolveActionRoles(WAREHOUSE, null)).toEqual([
      UserRole.COMPANY_ADMIN,
      UserRole.MANAGER,
    ]);
  });

  it('sozlangan rollar defaultni almashtiradi', () => {
    expect(resolveActionRoles(INTAKE, { [INTAKE]: [UserRole.WASHER] })).toEqual([
      UserRole.COMPANY_ADMIN,
      UserRole.WASHER,
    ]);
  });

  it('rahbar har doim ichida — o‘zini qulflab qo‘ya olmaydi', () => {
    expect(resolveActionRoles(INTAKE, { [INTAKE]: [] })).toEqual([
      UserRole.COMPANY_ADMIN,
    ]);
    expect(canRoleDoAction(UserRole.COMPANY_ADMIN, INTAKE, { [INTAKE]: [] })).toBe(
      true,
    );
  });

  it('bo‘sh ro‘yxat va kalit yo‘qligi — faqat rahbar', () => {
    expect(canRoleDoAction(UserRole.PACKAGER, INTAKE, { [INTAKE]: [] })).toBe(
      false,
    );
    expect(canRoleDoAction(UserRole.PACKAGER, INTAKE, {})).toBe(false);
    // null = default: menejer ruxsatli, qadoqlovchi yo‘q
    expect(canRoleDoAction(UserRole.PACKAGER, INTAKE, null)).toBe(false);
    expect(canRoleDoAction(UserRole.MANAGER, INTAKE, null)).toBe(true);
  });

  it('katalogda ruxsat etilmagan rol e’tiborsiz qoldiriladi', () => {
    const roles = resolveActionRoles(INTAKE, {
      [INTAKE]: [UserRole.CASHIER, UserRole.WASHER],
    });
    expect(roles).not.toContain(UserRole.CASHIER);
    expect(roles).toContain(UserRole.WASHER);
  });

  it('sexga qabul, ombor va sexdan berish rollari', () => {
    expect(COMPANY_ACTION_CATALOG[INTAKE].assignableRoles).toEqual([
      UserRole.PACKAGER,
      UserRole.WASHER,
      UserRole.MANAGER,
    ]);
    expect(COMPANY_ACTION_CATALOG[WAREHOUSE].assignableRoles).toEqual([
      UserRole.PACKAGER,
      UserRole.WASHER,
      UserRole.MANAGER,
    ]);
    expect(
      COMPANY_ACTION_CATALOG[COMPANY_ACTIONS.WAREHOUSE_DISPATCH].assignableRoles,
    ).toEqual([UserRole.PACKAGER, UserRole.WASHER, UserRole.MANAGER]);
  });

  it('chiqimni tasdiqlash — default faqat rahbar, kassir sozlanadi', () => {
    const APPROVE = COMPANY_ACTIONS.EXPENSE_APPROVE;
    // Default bugungi xatti-harakat: kassirga ruxsat berilmagan.
    expect(resolveActionRoles(APPROVE, null)).toEqual([UserRole.COMPANY_ADMIN]);
    expect(canRoleDoAction(UserRole.CASHIER, APPROVE, null)).toBe(false);
    // Sozlansa — kassir ham tasdiqlaydi.
    expect(
      canRoleDoAction(UserRole.CASHIER, APPROVE, {
        [APPROVE]: [UserRole.CASHIER],
      }),
    ).toBe(true);
    // Boshqa rol katalogda yo'q — sozlansa ham o'tmaydi.
    expect(
      canRoleDoAction(UserRole.OPERATOR, APPROVE, {
        [APPROVE]: [UserRole.OPERATOR],
      }),
    ).toBe(false);
  });

  it('default rollar assignable yoki rahbar bo‘lishi kerak (katalog izchilligi)', () => {
    for (const code of COMPANY_ACTION_CODES) {
      const def = COMPANY_ACTION_CATALOG[code];
      const invalid = def.defaultRoles.filter(
        (role) =>
          role !== UserRole.COMPANY_ADMIN &&
          !def.assignableRoles.includes(role),
      );
      expect(invalid).toEqual([]);
    }
  });

  it('tanlangan xodimlar filtri ishlaydi', () => {
    const stored = {
      [INTAKE]: {
        grants: [{ role: UserRole.PACKAGER, userIds: ['u1'] }],
      },
    };
    expect(canUserDoAction('u1', UserRole.PACKAGER, INTAKE, stored)).toBe(true);
    expect(canUserDoAction('u2', UserRole.PACKAGER, INTAKE, stored)).toBe(false);
    expect(canUserDoAction('u2', UserRole.WASHER, INTAKE, stored)).toBe(false);
  });

  it('userIds bo‘sh bo‘lsa roldagi hamma ruxsatli', () => {
    const stored = {
      [WAREHOUSE]: {
        grants: [{ role: UserRole.PACKAGER }],
      },
    };
    expect(canUserDoAction('any', UserRole.PACKAGER, WAREHOUSE, stored)).toBe(
      true,
    );
  });

  it('resolveAllowedActions joriy foydalanuvchi uchun amallarni qaytaradi', () => {
    const stored = {
      [INTAKE]: { grants: [{ role: UserRole.WASHER, userIds: ['u2'] }] },
      [WAREHOUSE]: { grants: [{ role: UserRole.PACKAGER }] },
    };
    expect(resolveAllowedActions('u2', UserRole.WASHER, stored)).toEqual([
      INTAKE,
    ]);
    expect(resolveAllowedActions('u3', UserRole.PACKAGER, stored)).toEqual([
      WAREHOUSE,
    ]);
    expect(resolveAllowedActions('u1', UserRole.COMPANY_ADMIN, stored)).toEqual(
      expect.arrayContaining([INTAKE, WAREHOUSE]),
    );
  });

  it('normalizeActionGrant eski massivni o‘qiydi', () => {
    expect(normalizeActionGrant(INTAKE, [UserRole.PACKAGER])).toEqual([
      { role: UserRole.PACKAGER },
    ]);
  });
});

describe('sanitizeActionPermissions', () => {
  it('noma’lum amal va rolni tashlaydi', () => {
    expect(
      sanitizeActionPermissions({
        drop_all_tables: [UserRole.WASHER],
        [INTAKE]: [UserRole.WASHER, UserRole.CASHIER, 'yo‘q-rol'],
      }),
    ).toEqual({ [INTAKE]: [UserRole.WASHER] });
  });

  it('rahbarni saqlamaydi — u baribir qo‘shiladi', () => {
    expect(
      sanitizeActionPermissions({
        [INTAKE]: [UserRole.COMPANY_ADMIN, UserRole.PACKAGER],
      }),
    ).toEqual({ [INTAKE]: [UserRole.PACKAGER] });
  });

  it('dublikatni olib tashlaydi', () => {
    expect(
      sanitizeActionPermissions({
        [INTAKE]: [UserRole.PACKAGER, UserRole.PACKAGER],
      }),
    ).toEqual({ [INTAKE]: [UserRole.PACKAGER] });
  });

  it('grant obyektini tozalaydi', () => {
    expect(
      sanitizeActionPermissions({
        [WAREHOUSE]: {
          grants: [
            { role: UserRole.PACKAGER, userIds: ['u1', 'u1', ''] },
            { role: UserRole.CASHIER },
          ],
        },
      }),
    ).toEqual({
      [WAREHOUSE]: {
        grants: [{ role: UserRole.PACKAGER, userIds: ['u1'] }],
      },
    });
  });

  it('massiv bo‘lmagan qiymatni e’tiborsiz qoldiradi', () => {
    expect(sanitizeActionPermissions({ [INTAKE]: 'packager' })).toEqual({});
    expect(sanitizeActionPermissions(null)).toEqual({});
  });
});

describe('resolveAllActionRoles', () => {
  it('barcha amallarni hisoblab beradi (mijozga shu ketadi)', () => {
    const all = resolveAllActionRoles({ [INTAKE]: [UserRole.WASHER] });
    expect(Object.keys(all).sort()).toEqual([...COMPANY_ACTION_CODES].sort());
    expect(all[INTAKE]).toEqual([UserRole.COMPANY_ADMIN, UserRole.WASHER]);
    expect(all[WAREHOUSE]).toEqual([UserRole.COMPANY_ADMIN, UserRole.MANAGER]);
  });
});
