import { describe, expect, it } from 'vitest';
import { readFileSync } from 'fs';
import { join } from 'path';
import { resolveOrderActions, resolveOrderItemActions } from './order-actions';

const roles = { canEditDetails: true, canManageFlow: true };

function actions(itemStatus: string, orderStatus = 'washing') {
  return resolveOrderItemActions(
    {
      status: orderStatus,
      fulfillmentMode: 'workshop',
      items: [{ itemStatus }, { itemStatus: 'queued' }],
    },
    { itemStatus },
    roles,
  );
}

describe('resolveOrderItemActions', () => {
  it('javon raqamini qabul/yuvishda ko‘rsatmaydi', () => {
    for (const status of [
      'pending',
      'in_transit',
      'pending_intake',
      'queued',
      'washing',
      'washed',
    ]) {
      expect(actions(status).rack, status).toBe(false);
    }
  });

  it('javon raqamini qadoqlashdan boshlab ko‘rsatadi', () => {
    for (const status of [
      'packaging',
      'packaged',
      'pending_storage',
      'in_storage',
      'ready_for_delivery',
      'out_for_delivery',
    ]) {
      expect(actions(status).rack, status).toBe(true);
    }
  });

  it('nuqson va o‘lchamni erta bosqichda ham ochadi', () => {
    const early = actions('pending_intake');
    expect(early.edit).toBe(true);
    expect(early.defect).toBe(true);
    expect(early.rack).toBe(false);
  });

  it('yopilgan / yo‘qolgan / bekor buyumda tuzatishni yopadi', () => {
    for (const status of ['completed', 'cancelled', 'lost']) {
      const a = actions(status);
      expect(a.edit, status).toBe(false);
      expect(a.defect, status).toBe(false);
      expect(a.rack, status).toBe(false);
    }
  });

  it('joyida yuvishda javon yo‘q', () => {
    const a = resolveOrderItemActions(
      {
        status: 'washing',
        fulfillmentMode: 'on_site',
        items: [{ itemStatus: 'packaging' }],
      },
      { itemStatus: 'packaging' },
      roles,
    );
    expect(a.rack).toBe(false);
  });
});

describe('resolveOrderActions — Topildi vs chiqarish', () => {
  const base = {
    status: 'washing',
    fulfillmentMode: 'workshop' as const,
    items: [{ itemStatus: 'lost' }, { itemStatus: 'queued' }],
  };

  it('«Topildi» — LOSS_RESOLVE, chiqarish huquqi emas', () => {
    const without = resolveOrderActions(base, {
      canEditDetails: true,
      canManageFlow: true,
      canClose: false,
      canRemoveItem: true,
    });
    expect(without.markItemFound).toBe(false);
    expect(without.removeItem).toBe(true);

    const withResolve = resolveOrderActions(base, {
      canEditDetails: true,
      canManageFlow: true,
      canClose: false,
      canResolveLoss: true,
      canRemoveItem: false,
    });
    expect(withResolve.markItemFound).toBe(true);
    expect(withResolve.removeItem).toBe(false);
  });
});

describe('Topildi endpoint — LOSS_RESOLVE', () => {
  it('controller decorator chiqarishdan ajratilgan', () => {
    const controller = readFileSync(
      join(
        __dirname,
        '../../../../backend/src/modules/orders/orders.controller.ts',
      ),
      'utf8',
    );
    const idx = controller.indexOf('markItemFound(');
    const block = controller.slice(
      controller.lastIndexOf('@RequiresAction', idx),
      idx,
    );
    expect(block).toContain('LOSS_RESOLVE');
    expect(block).not.toContain('ORDER_ITEM_REMOVE');
  });
});
