import type { AuthUser } from '../../../common/interfaces/auth.interface';
import { AssistantChangeActionsService } from './assistant-change-actions.service';
import type {
  ChangeOrderParams,
  CloseComplaintParams,
} from './assistant-actions';
import { parseWindow } from './action-when';

const user = { userId: 'u', companyId: 'c', role: 'operator' } as AuthUser;

function make(order: object | null, open: object | null = null) {
  const orders = { updateOrderByAdmin: jest.fn() };
  const complaints = { resolve: jest.fn() };
  const findOne = jest.fn().mockResolvedValue(order);
  const service = new AssistantChangeActionsService(
    {
      findOne,
      manager: {
        getRepository: () => ({ findOne: () => Promise.resolve(open) }),
      },
    } as never,
    orders as never,
    { rules: () => Promise.resolve({ promiseHour: 18 }) } as never,
    complaints as never,
  );
  const sign = jest.fn((type: string, params: unknown) =>
    Promise.resolve({ type, params, token: 't', expiresAt: '' } as never),
  );
  return { service, orders, complaints, sign, findOne };
}
const order = {
  id: 'o',
  orderNumber: 12,
  status: 'washing',
  fulfillmentMode: 'workshop',
  orderType: 'standard',
  promisedAt: null,
  readyAt: null,
  customer: { fullName: 'Ali' },
};
const deadline = (q = 'ertaga') => {
  const { window, past } = parseWindow(q);
  return { kind: 'deadline' as const, window, past };
};

describe('AssistantChangeActionsService', () => {
  it('faqat kun aytilsa — korxonaning tayyor bo‘lish soati (18:00)', async () => {
    const { service, sign, findOne } = make(order);
    await service.proposeChange(12, deadline(), user, sign);
    const p = sign.mock.calls[0][1] as { deadline: string };
    expect(new Date(p.deadline).toISOString()).toMatch(/T13:00:00/);
    expect(findOne.mock.calls[0][0]).toMatchObject({
      where: { orderNumber: 12, companyId: 'c' },
    });
  });

  it.each([
    [{ ...order, status: 'completed' }, 'yopilgan'],
    [{ ...order, fulfillmentMode: 'on_site' }, 'tashrif'],
    [{ ...order, readyAt: new Date() }, 'tayyor'],
    [null, 'topilmadi'],
  ])('karta chiqmaydi, sababi aytiladi (%#)', async (o, why) => {
    const { service, sign } = make(o);
    const r = await service.proposeChange(12, deadline(), user, sign);
    expect(r.proposals).toEqual([]);
    expect(r.rejected[0]).toContain(why);
  });

  it('«3 kunga uzaytir» — hozirgi muddatga qo‘shiladi; muddat yo‘q bo‘lsa so‘raladi', async () => {
    const promisedAt = new Date(Date.now() + 86_400_000);
    const req = { ...deadline(), window: null, addDays: 3 };
    const { service, sign } = make({ ...order, promisedAt });
    await service.proposeChange(12, req, user, sign);
    expect(sign.mock.calls[0][1]).toMatchObject({
      deadline: new Date(promisedAt.getTime() + 3 * 86_400_000).toISOString(),
    });
    const no = make(order);
    const r = await no.service.proposeChange(12, req, user, no.sign);
    expect(r.rejected[0]).toContain('sanani ayting');
  });

  it('allaqachon tezkor bo‘lsa — karta yo‘q', async () => {
    const { service, sign } = make({ ...order, orderType: 'express' });
    const r = await service.proposeChange(
      12,
      { kind: 'type', to: 'express' },
      user,
      sign,
    );
    expect(r.rejected[0]).toContain('allaqachon tezkor');
  });

  it('tasdiqda holat qayta tekshiriladi va ekran servisi chaqiriladi', async () => {
    const p: ChangeOrderParams = {
      orderId: 'o',
      orderNumber: 12,
      customerName: null,
      change: 'type',
      orderType: 'express',
    };
    const ok = make(order);
    await ok.service.confirmChange(p, user);
    expect(ok.orders.updateOrderByAdmin).toHaveBeenCalledWith(
      'o',
      { orderType: 'express' },
      user,
    );
    const late = make({ ...order, status: 'cancelled' });
    await expect(late.service.confirmChange(p, user)).rejects.toThrow(
      'holati o‘zgardi',
    );
    expect(late.orders.updateOrderByAdmin).not.toHaveBeenCalled();
  });

  it('shikoyat: yechim aytilmasa so‘raydi, asossizga izoh shart', async () => {
    const { service, sign } = make(order, { id: 'k' });
    const ask = (resolution: CloseComplaintParams['resolution'] | null) =>
      service.proposeClose(12, { resolution, note: null }, user, sign);
    expect((await ask(null)).rejected[0]).toContain('qanday hal bo‘lgani');
    expect((await ask('unfounded')).rejected[0]).toContain('izoh kerak');
    expect((await ask('rewash')).proposals).toHaveLength(1);
    const no = make(order, null);
    const r = await no.service.proposeClose(
      12,
      { resolution: 'rewash', note: null },
      user,
      no.sign,
    );
    expect(r.rejected[0]).toContain('ochiq shikoyat yo‘q');
  });
});
