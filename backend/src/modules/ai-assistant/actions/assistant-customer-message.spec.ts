import { UserRole } from '../../../common/enums';
import type { AuthUser } from '../../../common/interfaces/auth.interface';
import { AssistantCustomerMessageService } from './assistant-customer-message.service';
import { parseCustomerMessage } from './customer-message-rules';

const order = (n: number, id: string, fullName: string) => ({
  id: `o${n}`,
  orderNumber: n,
  customerId: id,
  customer: { id, fullName },
});
function setup(
  own: ReturnType<typeof order>[],
  found: { id: string; fullName: string; phoneNumber: string }[] = [],
  blocked: string | null = null,
) {
  const send = jest.fn(() => Promise.resolve('Kamola'));
  const service = new AssistantCustomerMessageService(
    {
      ownOrders: () => Promise.resolve(own),
      blockReason: () => Promise.resolve(blocked),
      send,
    } as never,
    {
      byName: () => Promise.resolve(found),
      byPhone: () => Promise.resolve(found),
    } as never,
    {} as never,
    {
      findOne: ({ where }: { where: { orderNumber: number } }) =>
        Promise.resolve(
          where.orderNumber === 6 ? order(6, 'c6', 'Kamola') : null,
        ),
    } as never,
  );
  return (role: UserRole, said: string) =>
    service.propose(
      parseCustomerMessage(said)!,
      { userId: 'u', companyId: 'c', role } as AuthUser,
      (params) => Promise.resolve({ params } as never),
    );
}

describe('mijozga xabar — kimga', () => {
  it('haydovchida bitta mijoz bo‘lsa — o‘sha', async () => {
    const r = await setup([order(5, 'c5', 'Aziza')])(
      UserRole.DRIVER,
      'mijozga ayt 10 daqiqada boraman',
    );
    expect(r?.proposals[0].params).toMatchObject({
      customerId: 'c5',
      orderNumber: 5,
      text: '10 daqiqada boraman',
    });
  });
  it('bir nechta bo‘lsa taxmin qilinmaydi — ro‘yxat bilan so‘raladi', async () => {
    const r = await setup([order(5, 'c5', 'Aziza'), order(7, 'c7', 'Umida')])(
      UserRole.DRIVER,
      'mijozga ayt 10 daqiqada boraman',
    );
    expect(r?.proposals).toEqual([]);
    expect(r?.rejected[0]).toMatch(/№ 5 Aziza, № 7 Umida/);
  });
  it('bir nechta bo‘lsa — hozir yo‘lda bo‘lgani', async () => {
    const r = await setup([
      order(5, 'c5', 'Aziza'),
      { ...order(7, 'c7', 'Umida'), status: 'in_transit' },
    ] as never)(UserRole.DRIVER, 'mijozga ayt 10 daqiqada boraman');
    expect(r?.proposals[0].params).toMatchObject({ customerId: 'c7' });
  });
  it('haydovchi begona buyurtma mijoziga yoza olmaydi', async () => {
    const r = await setup([order(5, 'c5', 'Aziza')])(
      UserRole.DRIVER,
      '№ 6 mijoziga ayt boraman hozir',
    );
    expect(r?.rejected[0]).toMatch(/sizga tayinlanmagan/);
  });
  it('operator: raqam bo‘yicha; botga ulanmagan bo‘lsa sababi', async () => {
    const said = '№ 6 mijoziga yoz: gilam tayyor';
    const ok = await setup([])(UserRole.OPERATOR, said);
    expect(ok?.proposals[0].params).toMatchObject({ customerId: 'c6' });
    const no = await setup([], [], 'botga ulanmagan')(UserRole.OPERATOR, said);
    expect(no).toEqual({ proposals: [], rejected: ['botga ulanmagan'] });
  });
  it('bir ismli ikki mijoz — so‘raladi, topilmasa — boshqa yo‘l', async () => {
    const two = [
      { id: '1', fullName: 'Kamola A', phoneNumber: '+998901111111' },
      { id: '2', fullName: 'Kamola B', phoneNumber: '+998902222222' },
    ];
    const said = 'Kamolaga yoz gilami tayyor';
    expect(
      (await setup([], two)(UserRole.OPERATOR, said))?.rejected[0],
    ).toMatch(/Bir nechta mijoz/);
    expect(await setup([], [])(UserRole.OPERATOR, said)).toBeNull();
  });
});
