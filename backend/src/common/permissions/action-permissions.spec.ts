import { UserRole } from '../enums';
import {
  COMPANY_ACTIONS,
  COMPANY_ACTION_CATALOG,
  COMPANY_ACTION_CODES,
  canRoleDoAction,
  canUserDoAction,
  canUserDoActionAs,
  normalizeActionGrant,
  resolveActionRoles,
  resolveAllActionRoles,
  resolveAllowedActions,
  sanitizeActionPermissions,
} from './action-permissions';

const INTAKE = COMPANY_ACTIONS.INTAKE_CONFIRM;
const WAREHOUSE = COMPANY_ACTIONS.WAREHOUSE_DISPATCH;

describe('korxona amal huquqlari', () => {
  it('sozlanmagan korxonada faqat rahbar — menejerga rahbar yoqadi', () => {
    expect(resolveActionRoles(INTAKE, null)).toEqual([UserRole.COMPANY_ADMIN]);
    expect(resolveActionRoles(WAREHOUSE, null)).toEqual([
      UserRole.COMPANY_ADMIN,
    ]);
  });

  it('sozlangan rollar defaultni almashtiradi', () => {
    expect(resolveActionRoles(INTAKE, { [INTAKE]: [UserRole.WASHER] })).toEqual(
      [UserRole.COMPANY_ADMIN, UserRole.WASHER],
    );
  });

  it('rahbar har doim ichida — o‘zini qulflab qo‘ya olmaydi', () => {
    expect(resolveActionRoles(INTAKE, { [INTAKE]: [] })).toEqual([
      UserRole.COMPANY_ADMIN,
    ]);
    expect(
      canRoleDoAction(UserRole.COMPANY_ADMIN, INTAKE, { [INTAKE]: [] }),
    ).toBe(true);
  });

  it('bo‘sh ro‘yxat va kalit yo‘qligi — faqat rahbar', () => {
    expect(canRoleDoAction(UserRole.PACKAGER, INTAKE, { [INTAKE]: [] })).toBe(
      false,
    );
    expect(canRoleDoAction(UserRole.PACKAGER, INTAKE, {})).toBe(false);
    // null = default: faqat rahbar
    expect(canRoleDoAction(UserRole.PACKAGER, INTAKE, null)).toBe(false);
    expect(canRoleDoAction(UserRole.MANAGER, INTAKE, null)).toBe(false);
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
      UserRole.MANAGER,
      UserRole.PACKAGER,
      UserRole.WASHER,
    ]);
    expect(COMPANY_ACTION_CATALOG[WAREHOUSE].assignableRoles).toEqual([
      UserRole.MANAGER,
      UserRole.PACKAGER,
      UserRole.WASHER,
    ]);
    expect(
      COMPANY_ACTION_CATALOG[COMPANY_ACTIONS.WAREHOUSE_DISPATCH]
        .assignableRoles,
    ).toEqual([UserRole.MANAGER, UserRole.PACKAGER, UserRole.WASHER]);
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
    expect(canUserDoAction('u2', UserRole.PACKAGER, INTAKE, stored)).toBe(
      false,
    );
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
    expect(all[WAREHOUSE]).toEqual([UserRole.COMPANY_ADMIN]);
  });
});

describe("tsex grant'i — ishga qarab (egasi 2026-12-21)", () => {
  const stored = {
    [WAREHOUSE]: { grants: [{ role: UserRole.PACKAGER }] },
    [INTAKE]: { grants: [{ role: UserRole.WASHER, userIds: ['u-yuv'] }] },
  };

  it("qadoqlaydigan har kim — asosiy ishi yuvish bo'lsa ham", () => {
    expect(
      canUserDoActionAs(
        'u1',
        [UserRole.WASHER, UserRole.PACKAGER],
        WAREHOUSE,
        stored,
      ),
    ).toBe(true);
    expect(canUserDoActionAs('u1', [UserRole.WASHER], WAREHOUSE, stored)).toBe(
      false,
    );
  });

  it("tanlangan xodimlar ro'yxati ham ish rolida tekshiriladi", () => {
    expect(
      canUserDoActionAs(
        'u-yuv',
        [UserRole.PACKAGER, UserRole.WASHER],
        INTAKE,
        stored,
      ),
    ).toBe(true);
    expect(
      canUserDoActionAs(
        'boshqa',
        [UserRole.PACKAGER, UserRole.WASHER],
        INTAKE,
        stored,
      ),
    ).toBe(false);
  });

  it('bitta rol bilan — avvalgidek', () => {
    expect(canUserDoAction('u1', UserRole.PACKAGER, WAREHOUSE, stored)).toBe(
      true,
    );
    expect(canUserDoActionAs('u1', [], WAREHOUSE, stored)).toBe(false);
  });

  it("sessiya ro'yxati ish rollaridan", () => {
    expect(
      resolveAllowedActions('u1', UserRole.WASHER, stored, [UserRole.PACKAGER]),
    ).toContain(WAREHOUSE);
    expect(resolveAllowedActions('u1', UserRole.WASHER, stored)).not.toContain(
      WAREHOUSE,
    );
  });
});
