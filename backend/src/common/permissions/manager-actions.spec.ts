import { readFileSync } from 'fs';
import { join } from 'path';
import { UserRole } from '../enums';
import {
  COMPANY_ACTIONS,
  canUserDoAction,
  resolveAllowedActions,
} from './action-permissions';

/**
 * Menejer default amallar matritsasi — pul/sozlama amallari ochiq qolmasin.
 */
describe('manager action defaults', () => {
  const uid = 'manager-1';
  const role = UserRole.MANAGER;

  it('defaultda intake/dispatch/urgent/remove bor', () => {
    const allowed = resolveAllowedActions(uid, role, null);
    expect(allowed).toEqual(
      expect.arrayContaining([
        COMPANY_ACTIONS.INTAKE_CONFIRM,
        COMPANY_ACTIONS.WAREHOUSE_DISPATCH,
        COMPANY_ACTIONS.ORDER_MARK_URGENT,
        COMPANY_ACTIONS.ORDER_ITEM_REMOVE,
      ]),
    );
    for (const action of [
      COMPANY_ACTIONS.INTAKE_CONFIRM,
      COMPANY_ACTIONS.WAREHOUSE_DISPATCH,
      COMPANY_ACTIONS.ORDER_MARK_URGENT,
      COMPANY_ACTIONS.ORDER_ITEM_REMOVE,
    ]) {
      expect(canUserDoAction(uid, role, action, null)).toBe(true);
    }
  });

  it('defaultda tovon, chiqim tasdiqi va qoida tahriri yo‘q', () => {
    const allowed = resolveAllowedActions(uid, role, null);
    expect(allowed).not.toContain(COMPANY_ACTIONS.LOSS_RESOLVE);
    expect(allowed).not.toContain(COMPANY_ACTIONS.EXPENSE_APPROVE);
    expect(allowed).not.toContain(COMPANY_ACTIONS.RULES_EDIT);
    expect(canUserDoAction(uid, role, COMPANY_ACTIONS.LOSS_RESOLVE, null)).toBe(
      false,
    );
    expect(
      canUserDoAction(uid, role, COMPANY_ACTIONS.EXPENSE_APPROVE, null),
    ).toBe(false);
    expect(canUserDoAction(uid, role, COMPANY_ACTIONS.RULES_EDIT, null)).toBe(
      false,
    );
  });

  it('operator-ready / warehouse / buyurtmalar ro‘yxati menejerga ochiq', () => {
    // Menyu ochiq, @Roles tushib qolsa «Bu amal uchun ruxsat yo‘q».
    const code = readFileSync(
      join(__dirname, '../../modules/orders/orders.controller.ts'),
      'utf8',
    )
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/^\s*\/\/.*$/gm, '');
    const readyBlock = code.slice(
      code.indexOf("@Get('operator-ready')"),
      code.indexOf("@Get('ops-counts')"),
    );
    expect(readyBlock).toContain('UserRole.MANAGER');
    const warehouseBlock = code.slice(
      code.indexOf("@Get('warehouse')"),
      code.indexOf("@Get('my-tasks')"),
    );
    expect(warehouseBlock).toContain('UserRole.MANAGER');
    const listBlock = code.slice(
      code.indexOf('@Get()\n  @Roles('),
      code.indexOf("@Get('tasks/summary')"),
    );
    expect(listBlock).toContain('UserRole.MANAGER');
  });

  it('shaxsiy ish haqi (me/*) ochiq — korxona payroll emas', () => {
    const payroll = readFileSync(
      join(__dirname, '../../modules/payroll/payroll.controller.ts'),
      'utf8',
    );
    const meBlock = payroll.slice(
      payroll.indexOf("@Get('me/plan')"),
      payroll.indexOf("@Get('accounts')"),
    );
    expect(meBlock).toContain('UserRole.MANAGER');
    // Korxona hisoblari yopiq qolsin.
    const accountsBlock = payroll.slice(
      payroll.indexOf("@Get('accounts')"),
      payroll.indexOf("@Post('payments')"),
    );
    expect(accountsBlock).not.toContain('UserRole.MANAGER');
  });

  it('bo‘sh sozlama menejerni ham yopadi (rahbar emas)', () => {
    const stored = { [COMPANY_ACTIONS.INTAKE_CONFIRM]: [] };
    expect(
      canUserDoAction(uid, role, COMPANY_ACTIONS.INTAKE_CONFIRM, stored),
    ).toBe(false);
    expect(
      canUserDoAction(
        'admin-1',
        UserRole.COMPANY_ADMIN,
        COMPANY_ACTIONS.INTAKE_CONFIRM,
        stored,
      ),
    ).toBe(true);
  });
});
