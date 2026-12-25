import { UserRole } from '../../../common/enums';
import type { AuthUser } from '../../../common/interfaces/auth.interface';
import { AssistantContactService } from './assistant-contact.service';

const order = (n: number, fullName: string, serviceAddress: string | null) => ({
  id: `o${n}`,
  orderNumber: n,
  serviceAddress,
  serviceAddressDetails: null,
  customer: {
    id: `c${n}`,
    fullName,
    phoneNumber: '+998901112233',
    address: 'Kartadagi manzil',
    addressDetails: '2-qavat',
  },
});
const mine = order(10, 'Otabek Yusupov', 'Chilonzor 5');
const foreign = order(6, 'Jasur Aliyev', 'Sergeli 1');
const service = new AssistantContactService(
  {
    byName: () => Promise.resolve([{ ...foreign.customer, id: 'c6' }]),
    namedIn: (text: string) =>
      Promise.resolve(
        text.includes('Gulnora Hasanova')
          ? [
              {
                id: 'c8',
                fullName: 'Gulnora Hasanova',
                phoneNumber: '+998900000008',
              },
            ]
          : [],
      ),
  } as never,
  {
    findOne: ({ where }: { where: { orderNumber: number } }) =>
      Promise.resolve(
        [mine, foreign].find((o) => o.orderNumber === where.orderNumber) ??
          null,
      ),
  } as never,
  { find: () => Promise.resolve([]) } as never,
  { ownOrders: () => Promise.resolve([mine]) } as never,
);
const ask = (role: UserRole, q: string, refs: string[] = []) =>
  service.answer(q, refs, { userId: 'u', companyId: 'c', role } as AuthUser);

describe('manzil va telefon — modelsiz', () => {
  it('haydovchi o‘z buyurtmasi manzilini va telefonini oladi', async () => {
    expect(
      (await ask(UserRole.DRIVER, '№ 10 mijozining manzili qayerda'))?.text,
    ).toBe('**№ 10**, Otabek Yusupov — Chilonzor 5');
    expect((await ask(UserRole.DRIVER, '№ 10 telefonini ber'))?.text).toMatch(
      /Otabek Yusupov.*111/,
    );
  });
  it('begona buyurtmaniki haydovchiga berilmaydi', async () => {
    for (const q of ['№ 6 manzili qayerda', '№ 6 telefonini ber']) {
      const r = await ask(UserRole.DRIVER, q);
      expect(r?.text).toMatch(/sizga tayinlanmagan/);
      expect(r?.text).not.toMatch(/998|Sergeli/);
    }
    expect(
      await ask(UserRole.DRIVER, 'Jasur Aliyevning telefonini ber'),
    ).toBeNull();
  });
  it('yuvuvchiga manzil ham, telefon ham berilmaydi', async () => {
    expect(await ask(UserRole.WASHER, '№ 6 manzili qayerda')).toBeNull();
    expect(await ask(UserRole.WASHER, '№ 6 telefonini ber')).toBeNull();
  });
  it('operator: raqam, suhbatdagi yagona buyurtma; ko‘p bo‘lsa taxmin yo‘q', async () => {
    expect((await ask(UserRole.OPERATOR, '№ 6 manzili qayerda'))?.text).toMatch(
      /Sergeli 1/,
    );
    expect(
      (await ask(UserRole.OPERATOR, 'manzili qayerda', ['№ 6']))?.text,
    ).toMatch(/Sergeli 1/);
    expect(
      await ask(UserRole.OPERATOR, 'manzili qayerda', ['№ 6', '№ 10']),
    ).toBeNull();
  });
});

describe('«telefonini ber» — suhbatdagi odam', () => {
  const operator = {
    userId: 'u',
    companyId: 'c',
    role: UserRole.OPERATOR,
  } as AuthUser;

  it('javob matnidagi mijoz havoladagidan ustun', async () => {
    const r = await service.answer(
      'telefonini ber',
      ['Jasur Aliyev'],
      operator,
      'uz-latn',
      'Eng yaxshi mijoz — **Gulnora Hasanova**, unga sovg‘a bering.',
    );
    expect(r?.text).toContain('Gulnora Hasanova');
    expect(r?.text).not.toContain('Jasur');
  });

  it('matnda ism bo‘lmasa — havoladagi', async () => {
    const r = await service.answer(
      'telefonini ber',
      ['Jasur Aliyev'],
      operator,
      'uz-latn',
      'Gilami tayyor.',
    );
    expect(r?.text).toContain('Jasur Aliyev');
  });
});
