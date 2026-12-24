import type { AuthUser } from '../../../common/interfaces/auth.interface';
import { parseApproval } from './approval-rules';
import type { DecideRequestParams } from './assistant-actions';
import { AssistantApprovalActionsService } from './assistant-approval-actions.service';

const as = (role: string) =>
  ({ userId: 'u', companyId: 'c', role }) as AuthUser;
const row = {
  id: 'e1',
  amount: 85000,
  category: 'fuel',
  note: null,
  spentAt: new Date(),
  byId: 'b',
  byName: 'Bekzod Ergashev',
  fromCash: true,
};
const waiver = {
  id: 'w1',
  amount: '8000.00',
  requestedById: 'b',
  requestedByName: 'Bekzod Ergashev',
  orderNumber: 12,
  reason: null,
};

function make(list: object[] = [row]) {
  const expenses = {
    listDecidable: jest.fn().mockResolvedValue(list),
    approve: jest.fn(),
    reject: jest.fn(),
  };
  const waivers = {
    findPendingRequests: jest.fn().mockResolvedValue([waiver]),
    approveRequest: jest.fn().mockResolvedValue({ customerId: 'k' }),
    rejectRequest: jest
      .fn()
      .mockResolvedValue({ request: { customerId: 'k' } }),
  };
  const payments = { refreshCustomerDebt: jest.fn() };
  const service = new AssistantApprovalActionsService(
    expenses as never,
    waivers as never,
    payments as never,
    {
      find: () => Promise.resolve([{ id: 'b', fullName: 'Bekzod Ergashev' }]),
    } as never,
  );
  const sign = jest.fn((type: string, params: unknown) =>
    Promise.resolve({ type, params } as never),
  );
  const ask = (q: string, role = 'company_admin') =>
    service.propose(q, parseApproval(q)!, as(role), sign);
  return { service, expenses, waivers, payments, sign, ask };
}
const card = (o: Partial<DecideRequestParams> = {}): DecideRequestParams => ({
  jti: 'j',
  kind: 'expense',
  id: 'e1',
  accept: true,
  amount: 85000,
  who: null,
  category: null,
  orderNumber: null,
  note: null,
  reason: null,
  fromCash: true,
  ...o,
});

describe('AssistantApprovalActionsService', () => {
  it('kartadagi summa so‘rovdan olinadi', async () => {
    const { ask, sign } = make();
    await ask('Bekzodning benzin chiqimini tasdiqla');
    expect(sign.mock.calls[0][1]).toMatchObject({ id: 'e1', amount: 85000 });
  });

  it('«hammasini» va sababsiz rad — karta yo‘q', async () => {
    const { ask, sign } = make([row, { ...row, id: 'e2', amount: 5000 }]);
    expect((await ask('hamma chiqimlarni tasdiqla')).rejected[0]).toContain(
      'alohida',
    );
    expect(
      (await ask('85 ming benzin chiqimini rad et')).rejected[0],
    ).toContain('sababi');
    expect(sign).not.toHaveBeenCalled();
  });

  it('kechish so‘rovini menejer va operator ko‘rmaydi', async () => {
    const { ask, waivers } = make();
    for (const role of ['manager', 'operator']) {
      expect((await ask('№ 12 kechishini tasdiqla', role)).proposals).toEqual(
        [],
      );
    }
    expect(waivers.findPendingRequests).not.toHaveBeenCalled();
  });

  it('huquqi ketgan, hal qilingan yoki summasi o‘zgargan — bajarilmaydi', async () => {
    for (const list of [[], [{ ...row, amount: 99000 }]]) {
      const { service, expenses } = make(list);
      await expect(service.run(card(), as('company_admin'))).rejects.toThrow(
        'Qayta so‘rang',
      );
      expect(expenses.approve).not.toHaveBeenCalled();
    }
  });

  it('kechishdan keyin mijoz qarzi yangilanadi (ekrandagidek)', async () => {
    for (const accept of [true, false]) {
      const { service, payments, waivers } = make();
      await service.run(
        card({ kind: 'waiver', id: 'w1', amount: 8000, accept, reason: 'x' }),
        as('cashier'),
      );
      expect(payments.refreshCustomerDebt).toHaveBeenCalledWith('k');
      expect(waivers.approveRequest).toHaveBeenCalledTimes(accept ? 1 : 0);
    }
  });
});
