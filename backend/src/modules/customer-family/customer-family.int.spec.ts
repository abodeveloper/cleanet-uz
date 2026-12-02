import { join } from 'path';
import { DataSource } from 'typeorm';
import { NotificationChannel, UserRole } from '../../common/enums';
import { Company } from '../../entities/company.entity';
import { Customer } from '../../entities/customer.entity';
import { CustomerFamilyLink } from '../../entities/customer-family-link.entity';
import { DomainAuditLog } from '../../entities/domain-audit-log.entity';
import { CustomerFamilyService } from './customer-family.service';
import { familyChatsFor } from './family-chats';
import { FAMILY_SWITCH } from './family-rules';
import type { RoutedOutbound } from '../notifications/notification.types';

// «Yaqinlarni kuzatish» o'chiq (`FAMILY_SWITCH`) — bu specs kodni qaytarishga
// tayyor holda saqlaydi, shuning uchun bayroqni o'zi yoqadi.
beforeAll(() => {
  FAMILY_SWITCH.enabled = true;
});
afterAll(() => {
  FAMILY_SWITCH.enabled = false;
});


/**
 * «Oila a'zosi»: xodim raqam bilan qo'shadi, kuzatuvchi o'z kartasidan
 * egasining kartasini ko'radi, xabar nusxasi unga boradi; egasi, xodim yoki
 * kuzatuvchining o'zi bog'lanishni yopadi.
 */
const DB = {
  host: process.env.DB_HOST ?? '127.0.0.1',
  port: Number(process.env.DB_PORT ?? 5433),
  username: process.env.DB_USERNAME ?? 'postgres',
  password: process.env.DB_PASSWORD ?? 'postgres',
  database: `${process.env.TEST_DB_NAME ?? 'cleanet_erp_test'}_customer_family`,
};
const COMPANY = '77777777-7777-7777-7777-777777777770';
const OTHER = '77777777-7777-7777-7777-777777777771';
const ACTOR = {
  userId: null,
  role: UserRole.OPERATOR,
  companyId: COMPANY,
} as never;
let ds: DataSource;
let service: CustomerFamilyService;
let mom: Customer;
let son: Customer;
const sent: RoutedOutbound[] = [];

beforeAll(async () => {
  const admin = new DataSource({
    type: 'postgres',
    ...DB,
    database: 'postgres',
  });
  await admin.initialize();
  const exists = await admin.query(
    'SELECT 1 FROM pg_database WHERE datname = $1',
    [DB.database],
  );
  if (exists.length === 0)
    await admin.query(`CREATE DATABASE "${DB.database}"`);
  await admin.destroy();
  ds = new DataSource({
    type: 'postgres',
    ...DB,
    entities: [join(__dirname, '../../entities/*.entity.{ts,js}')],
    synchronize: true,
    dropSchema: true,
  });
  await ds.initialize();
  const companies = ds.getRepository(Company);
  await companies.save(companies.create({ id: COMPANY, name: 'Sinov' }));
  await companies.save(companies.create({ id: OTHER, name: 'Boshqa' }));
  const repo = ds.getRepository(Customer);
  // Onasining Telegrami yo'q — eng ko'p uchraydigan holat.
  mom = await repo.save(
    repo.create({
      companyId: COMPANY,
      fullName: 'Zuhra Karimova',
      phoneNumber: '+998901112233',
    }),
  );
  const auditRepo = ds.getRepository(DomainAuditLog);
  const audit = {
    record: (i: Record<string, unknown>) =>
      auditRepo.save(
        auditRepo.create({ ...i, actorId: null, actorRole: null } as never),
      ),
  };
  const notifications = {
    deliver: async (_c: string, _i: unknown, out: RoutedOutbound[]) => {
      sent.push(...out);
    },
  };
  service = new CustomerFamilyService(
    ds.getRepository(CustomerFamilyLink),
    repo,
    companies,
    audit as never,
    notifications as never,
  );
});

afterAll(async () => {
  await ds?.destroy();
});

it('qo‘shish: noto‘g‘ri raqam, egasining o‘z raqami, takror — rad', async () => {
  await expect(
    service.addByStaff(COMPANY, mom.id, { phone: '123' }, ACTOR),
  ).rejects.toThrow(/noto/);
  await expect(
    service.addByStaff(COMPANY, mom.id, { phone: '90 111 22 33' }, ACTOR),
  ).rejects.toThrow(/o‘z raqami/);
  await service.addByStaff(
    COMPANY,
    mom.id,
    { phone: '93 444 55 66', note: "o'g'li" },
    ACTOR,
  );
  await expect(
    service.addByStaff(COMPANY, mom.id, { phone: '+998934445566' }, ACTOR),
  ).rejects.toThrow(/allaqachon/);
  const list = await service.listForStaff(COMPANY, mom.id);
  expect(list).toHaveLength(1);
  expect(list[0].phone).toBe('+998934445566');
  expect(list[0].member).toBeNull(); // hali botga kirmagan
  // Egasida ham, kuzatuvchida ham Telegram yo'q — xabar yo'q.
  expect(sent).toHaveLength(0);
  expect(
    await ds
      .getRepository(DomainAuditLog)
      .count({ where: { entityId: mom.id } }),
  ).toBe(1);
});

it('kuzatuvchi botga kirgach karta o‘zi paydo bo‘ladi; boshqa korxonadagi xuddi shu raqam — yo‘q', async () => {
  const repo = ds.getRepository(Customer);
  son = await repo.save(
    repo.create({
      companyId: COMPANY,
      fullName: 'Aziz Karimov',
      phoneNumber: '998934445566',
      telegramChatId: '555',
    }),
  );
  const stranger = await repo.save(
    repo.create({
      companyId: OTHER,
      fullName: 'Boshqa Aziz',
      phoneNumber: '+998934445566',
      telegramChatId: '556',
    }),
  );
  const cards = await service.cardsFor(COMPANY, son.id);
  expect(cards.map((c) => [c.name, c.self])).toEqual([
    ['Aziz Karimov', true],
    ['Zuhra Karimova', false],
  ]);
  expect(await service.canFollow(COMPANY, son.id, mom.id)).toBe(true);
  expect(await service.cardsFor(OTHER, stranger.id)).toHaveLength(1);
  expect(await service.canFollow(OTHER, stranger.id, mom.id)).toBe(false);
  // Onasi o'g'lining kartasini ko'rmaydi — bog'lanish bir tomonlama.
  expect(await service.canFollow(COMPANY, mom.id, son.id)).toBe(false);
  expect((await service.listForStaff(COMPANY, mom.id))[0].member).toMatchObject(
    { name: 'Aziz Karimov', joined: true },
  );
});

it('xabar nusxasi — kuzatuvchining chatiga; o‘chirilsa — yo‘q', async () => {
  expect(await familyChatsFor(ds.manager, COMPANY, mom.id)).toEqual([
    { chatId: '555', ownerName: 'Zuhra Karimova', muted: false },
  ]);
  await service.setMuted(COMPANY, son.id, mom.id, true);
  expect(await familyChatsFor(ds.manager, COMPANY, mom.id)).toEqual([
    { chatId: '555', ownerName: 'Zuhra Karimova', muted: true },
  ]);
  expect((await service.cardsFor(COMPANY, son.id))[1].muted).toBe(true);
  await service.setMuted(COMPANY, son.id, mom.id, false);
});

it('qo‘shilganda botga ulangan kuzatuvchiga xabar; egasi Telegram bilan — unga ham', async () => {
  const repo = ds.getRepository(Customer);
  const dad = await repo.save(
    repo.create({
      companyId: COMPANY,
      fullName: 'Ota',
      phoneNumber: '+998977778899',
      telegramChatId: '900',
    }),
  );
  sent.length = 0;
  await service.addByStaff(COMPANY, dad.id, { phone: '934445566' }, ACTOR);
  expect(sent.map((o) => [o.channel, o.to])).toEqual([
    [NotificationChannel.TELEGRAM, '900'],
    [NotificationChannel.TELEGRAM, '555'],
  ]);
  // Ikkala xabar ham nusxasiz: egasiniki yangi a'zoga ketmasin.
  expect(sent.every((o) => o.meta?.familyNotice === true)).toBe(true);
  // Aziz endi ikki kartani kuzatadi.
  expect((await service.cardsFor(COMPANY, son.id)).map((c) => c.name)).toEqual([
    'Aziz Karimov',
    'Zuhra Karimova',
    'Ota',
  ]);
  const followers = await service.followersOf(COMPANY, dad.id);
  await service.removeByOwner(COMPANY, dad.id, followers[0].id);
  expect(await service.canFollow(COMPANY, son.id, dad.id)).toBe(false);
});

it('beshtadan ortiq qo‘shilmaydi', async () => {
  for (let i = 0; i < 4; i += 1) {
    await service.addByStaff(COMPANY, mom.id, { phone: `90000000${i}` }, ACTOR);
  }
  await expect(
    service.addByStaff(COMPANY, mom.id, { phone: '900000009' }, ACTOR),
  ).rejects.toThrow(/ko‘pi bilan/);
});

it('kuzatuvchi o‘zi to‘xtatadi — keyin ko‘ra olmaydi, xodim qayta qo‘sha oladi', async () => {
  await service.leave(COMPANY, son.id, mom.id);
  expect(await service.canFollow(COMPANY, son.id, mom.id)).toBe(false);
  const links = await service.listForStaff(COMPANY, mom.id);
  expect(links.some((l) => l.phone === '+998934445566')).toBe(false);
  await service.removeByStaff(COMPANY, mom.id, links[0].id, ACTOR);
  await service.addByStaff(COMPANY, mom.id, { phone: '934445566' }, ACTOR);
  expect(await service.canFollow(COMPANY, son.id, mom.id)).toBe(true);
});
