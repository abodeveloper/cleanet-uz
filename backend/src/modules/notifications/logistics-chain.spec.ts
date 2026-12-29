import { UserRole } from '../../common/enums';
import { NotificationRecipientsService } from './notification-recipients.service';

/** Ofisda muammoni hal qiladigan odam bormi — rahbar kutadimi yoki darrov biladimi. */
describe('logisticsChain', () => {
  const chain = (
    people: Partial<Record<UserRole, string[]>>,
    opts: { managerActs?: boolean; intake?: string[] } = {},
  ) => {
    const service = Object.assign(
      Object.create(NotificationRecipientsService.prototype),
      {
        byRole: (_c: string, role: UserRole) =>
          Promise.resolve(people[role] ?? []),
        admins: () => Promise.resolve(['boss']),
        intakeReceivers: () =>
          Promise.resolve(['boss', ...(opts.intake ?? [])]),
        vehicleManagers: () => Promise.resolve(['garage', 'boss']),
        companyPermissions: {
          rolesFor: () =>
            Promise.resolve([
              UserRole.COMPANY_ADMIN,
              ...(opts.managerActs ? [UserRole.MANAGER] : []),
            ]),
        },
      },
    ) as NotificationRecipientsService;
    return service.logisticsChain('c1');
  };

  it('operator bor — rahbar ofis bosqichida yo‘q', async () => {
    expect(
      await chain({ operator: ['op'], manager: ['mgr'] }, { intake: ['pack'] }),
    ).toEqual({
      workshop: ['pack'],
      office: ['op', 'mgr'],
      owner: ['boss'],
      operators: ['op'],
      vehicles: ['boss', 'garage'],
    });
  });

  it('faqat ko‘radigan menejer — rahbar ham darrov biladi; huquqi yoqilsa kutadi', async () => {
    expect((await chain({ manager: ['mgr'] })).office).toEqual(['mgr', 'boss']);
    expect(
      (await chain({ manager: ['mgr'] }, { managerActs: true })).office,
    ).toEqual(['mgr']);
  });

  it('yolg‘iz rahbar — hamma bosqichda o‘zi', async () => {
    expect(await chain({})).toEqual({
      workshop: ['boss'],
      office: ['boss'],
      owner: ['boss'],
      operators: [],
      vehicles: ['boss', 'garage'],
    });
  });
});
