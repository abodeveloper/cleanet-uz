import { UserRole } from '../../../common/enums';
import { AssistantTeamToolsService } from './assistant-team-tools.service';

/** AI «Reklama» hisoboti: menejerga faqat reklama natijasi, korxona puli emas. */
const list = jest.fn((_query: unknown, companyMoney: boolean) =>
  Promise.resolve({
    campaigns: [
      {
        name: 'Kuz',
        channel: 'instagram',
        archived: false,
        requests: 4,
        converted: 2,
        revenue: 500000,
        spend: 100000,
        costPerOrder: 50000,
      },
    ],
    organic: {
      requests: 9,
      converted: 7,
      revenue: companyMoney ? 7777000 : null,
    },
  }),
);
const tools = new AssistantTeamToolsService(
  null as never,
  null as never,
  null as never,
  null as never,
  null as never,
  { list } as never,
);
const ask = async (role: UserRole) =>
  (
    await tools.run(
      { userId: 'u1', role } as never,
      { name: 'ads_report', params: {} } as never,
    )
  ).summary;

it('rahbar reklamasiz kelganlar summasini ham ko‘radi', async () => {
  expect(await ask(UserRole.COMPANY_ADMIN)).toMatch(/7[\s ]777[\s ]000/);
});

it('menejerga reklamasiz kelganlar soni aytiladi, summasi yo‘q', async () => {
  const text = await ask(UserRole.MANAGER);
  expect(text).toContain('Reklamasiz kelganlar: murojaat 9, yangi mijoz 7');
  expect(text).not.toMatch(/7[\s ]777/);
  expect(text).toContain('bitta yangi mijoz');
});
