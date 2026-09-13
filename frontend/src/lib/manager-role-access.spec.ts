import { describe, expect, it } from 'vitest';
import {
  canAccessFinance,
  canAccessOpsReports,
  canAccessReadyOrders,
  canAccessTasks,
  canCloseOrder,
  canCollectOrderAdvance,
  canCreateOrder,
  canDoAction,
  canManageServices,
  canManageUsers,
  canAccessRoute,
  getNavItems,
  isNavGroup,
} from '@/lib/role-access';
import type { AllowedActions } from '@/modules/companies/action-permissions';

/** Brandingdan keladigan default amallar (sozlanmagan korxona). */
const DEFAULT_MANAGER_ACTIONS: AllowedActions = [
  'intake_confirm',
  'warehouse_dispatch',
  'order_mark_urgent',
  'order_item_remove',
];

/**
 * Menejer: operatsiya to‘liq, pul va sozlama yo‘q.
 * Guard — rol matritsasi ajralib ketmasin.
 */
describe('manager role access', () => {
  it('operatsiya: buyurtma, vazifa yo‘q — yuvish/qadoqlash, hisobot', () => {
    expect(canCreateOrder('manager')).toBe(true);
    expect(canAccessReadyOrders('manager')).toBe(true);
    expect(canAccessTasks('manager')).toBe(false);
    expect(canAccessOpsReports('manager')).toBe(true);
    expect(canAccessRoute('manager', '/reports/orders')).toBe(true);
    expect(canAccessRoute('manager', '/orders/items/x')).toBe(true);
    expect(canAccessRoute('manager', '/workshop/wash')).toBe(true);
    expect(canAccessRoute('manager', '/workshop/pack')).toBe(true);
    expect(canAccessRoute('manager', '/my-pay')).toBe(true);
    expect(canAccessRoute('manager', '/tasks')).toBe(true); // redirect /workshop/wash
  });

  it('pul yopiq, shaxsiy ish haqi/hisob ochiq', () => {
    expect(canCloseOrder('manager')).toBe(false);
    expect(canAccessFinance('manager')).toBe(false);
    expect(canCollectOrderAdvance('manager')).toBe(false);
    expect(canManageUsers('manager')).toBe(false);
    expect(canManageServices('manager')).toBe(false);
    expect(canAccessRoute('manager', '/reports/finance')).toBe(false);
    expect(canAccessRoute('manager', '/cash-handover')).toBe(false);
    expect(canAccessRoute('manager', '/payroll')).toBe(false);
    expect(canAccessRoute('manager', '/users')).toBe(false);
    expect(canAccessRoute('manager', '/services')).toBe(false);
    expect(canAccessRoute('manager', '/audit')).toBe(false);
    expect(canAccessRoute('manager', '/my-pay')).toBe(true);
    expect(canAccessRoute('manager', '/my-account')).toBe(true);
    expect(canAccessRoute('manager', '/my-penalties')).toBe(true);
    expect(canAccessRoute('manager', '/my-stats')).toBe(true);
  });

  it('default amallar: shoshilinch va buyum chiqarish; tovon/chiqim yo‘q', () => {
    expect(
      canDoAction(
        'manager',
        'order_mark_urgent',
        undefined,
        DEFAULT_MANAGER_ACTIONS,
      ),
    ).toBe(true);
    expect(
      canDoAction(
        'manager',
        'order_item_remove',
        undefined,
        DEFAULT_MANAGER_ACTIONS,
      ),
    ).toBe(true);
    expect(
      canDoAction('manager', 'intake_confirm', undefined, DEFAULT_MANAGER_ACTIONS),
    ).toBe(true);
    expect(
      canDoAction(
        'manager',
        'warehouse_dispatch',
        undefined,
        DEFAULT_MANAGER_ACTIONS,
      ),
    ).toBe(true);
    expect(
      canDoAction('manager', 'loss_resolve', undefined, DEFAULT_MANAGER_ACTIONS),
    ).toBe(false);
    expect(
      canDoAction(
        'manager',
        'expense_approve',
        undefined,
        DEFAULT_MANAGER_ACTIONS,
      ),
    ).toBe(false);
    expect(
      canDoAction('manager', 'rules_edit', undefined, DEFAULT_MANAGER_ACTIONS),
    ).toBe(false);
  });

  it('menyuda moliya/xodim/xizmat yo‘q, operatsiya va ops hisobot bor', () => {
    const items = getNavItems('manager', undefined, DEFAULT_MANAGER_ACTIONS);
    const paths = items.flatMap((e) =>
      isNavGroup(e) ? e.children.map((c) => c.to) : [e.to],
    );
    expect(paths).toContain('/orders/new');
    expect(paths).not.toContain('/tasks');
    expect(paths).toContain('/workshop/wash');
    expect(paths).toContain('/workshop/pack');
    expect(paths).toContain('/reports/overview');
    expect(paths).toContain('/intake');
    expect(paths).toContain('/dispatch');
    expect(paths).not.toContain('/operations/workshop');
    expect(paths).not.toContain('/reports/finance');
    expect(paths).not.toContain('/cash-handover');
    expect(paths).not.toContain('/users');
    expect(paths).not.toContain('/services');
  });
});
