import { join } from 'path';
import { DataSource } from 'typeorm';
import { Company } from '../../entities/company.entity';
import { Customer } from '../../entities/customer.entity';
import { DomainAuditLog } from '../../entities/domain-audit-log.entity';
import { CustomerProfileService } from './customer-profile.service';

/**
 * Mijoz o'z profilini o'zgartiradi: ism va qo'shimcha raqam — o'zi; asosiy
 * raqam — faqat Telegram tasdiqlagan kontakt, boshqa kartaning raqami emas.
 * Har o'zgarish nazorat jurnalida.
 */
const DB = {
  host: process.env.DB_HOST ?? '127.0.0.1',
  port: Number(process.env.DB_PORT ?? 5433),
  username: process.env.DB_USERNAME ?? 'postgres',
  password: process.env.DB_PASSWORD ?? 'postgres',
  database: `${process.env.TEST_DB_NAME ?? 'cleanet_erp_test'}_customer_profile`,
};
const COMPANY = '77777777-7777-7777-7777-777777777777';
let ds: DataSource;
let service: CustomerProfileService;
let me: Customer;

beforeAll(async () => {
  const admin = new DataSource({ type: 'postgres', ...DB, database: 'postgres' });
  await admin.initialize();
  const exists = await admin.query('SELECT 1 FROM pg_database WHERE datname = $1', [DB.database]);
  if (exists.length === 0) await admin.query(`CREATE DATABASE "${DB.database}"`);
  await admin.destroy();
  ds = new DataSource({
    type: 'postgres',
    ...DB,
    entities: [join(__dirname, '../../entities/*.entity.{ts,js}')],
    synchronize: true,
    dropSchema: true,
  });
  await ds.initialize();
  await ds.getRepository(Company).save(ds.getRepository(Company).create({ id: COMPANY, name: 'Sinov' }));
  const repo = ds.getRepository(Customer);
  me = await repo.save(
    repo.create({ companyId: COMPANY, fullName: '+998901110000', nameUnknown: true, phoneNumber: '+998901110000' }),
  );
  await repo.save(repo.create({ companyId: COMPANY, fullName: 'Boshqa', phoneNumber: '+998902220000' }));
  const auditRepo = ds.getRepository(DomainAuditLog);
  const audit = {
    record: (i: Record<string, unknown>) =>
      auditRepo.save(auditRepo.create({ ...i, actorId: null, actorRole: null } as never)),
  };
  service = new CustomerProfileService(repo, audit as never);
});

afterAll(async () => {
  await ds?.destroy();
});

it('ism — 2–60 belgi, «ismi noma‘lum» belgisi tushadi, jurnalga yoziladi', async () => {
  expect(await service.update(COMPANY, me.id, { fullName: ' A ' })).toEqual({ ok: false, error: 'name' });
  expect(await service.update(COMPANY, me.id, { fullName: '  Aziza   Karimova ' })).toEqual({ ok: true });
  const c = await ds.getRepository(Customer).findOneByOrFail({ id: me.id });
  expect(c.fullName).toBe('Aziza Karimova');
  expect(c.nameUnknown).toBe(false);
  expect(await ds.getRepository(DomainAuditLog).count({ where: { entityId: me.id } })).toBe(1);
});

it('qo‘shimcha raqam — normallashadi, asosiyga teng bo‘lmaydi, bo‘sh — olib tashlanadi', async () => {
  expect(await service.update(COMPANY, me.id, { phone2: '90 111 00 00' })).toEqual({ ok: false, error: 'phone2_same' });
  expect(await service.update(COMPANY, me.id, { phone2: '123' })).toEqual({ ok: false, error: 'phone2' });
  expect(await service.update(COMPANY, me.id, { phone2: '93 333 44 55' })).toEqual({ ok: true });
  expect((await ds.getRepository(Customer).findOneByOrFail({ id: me.id })).phoneNumber2).toBe('+998933334455');
  await service.update(COMPANY, me.id, { phone2: null });
  expect((await ds.getRepository(Customer).findOneByOrFail({ id: me.id })).phoneNumber2).toBeNull();
});

it('asosiy raqam: o‘sha raqam — same, boshqa kartaniki — taken, yangi — almashadi', async () => {
  expect(await service.changePhone(COMPANY, me.id, '+998901110000')).toBe('same');
  expect(await service.changePhone(COMPANY, me.id, '+998902220000')).toBe('taken');
  expect(await service.changePhone(COMPANY, me.id, '998955556677')).toBe('ok');
  expect((await ds.getRepository(Customer).findOneByOrFail({ id: me.id })).phoneNumber).toBe('+998955556677');
});

it('Telegram’ni uzish — faqat o‘sha chat, jurnalga yoziladi', async () => {
  await ds.getRepository(Customer).update({ id: me.id }, { telegramChatId: '777' });
  expect(await service.unlinkTelegram(COMPANY, me.id, '888')).toBe(false);
  expect(await service.unlinkTelegram(COMPANY, me.id, '777')).toBe(true);
  expect((await ds.getRepository(Customer).findOneByOrFail({ id: me.id })).telegramChatId).toBeNull();
});

it('aksiya SMS roziligi: Kabinetda yoqiladi, raqam almashsa tushadi, voz kechganga qo‘yilmaydi', async () => {
  const repo = ds.getRepository(Customer);
  expect(await service.setPromoSmsConsent(COMPANY, me.id, true)).toBe('ok');
  let c = await repo.findOneByOrFail({ id: me.id });
  expect(c.promoSmsConsentAt).toBeInstanceOf(Date);
  expect(c.promoSmsConsentSource).toBe('kabinet');
  expect(await service.setPromoSmsConsent(COMPANY, me.id, true)).toBe('same');

  // Rozilik raqamga tegishli — asosiy raqam almashsa tushadi.
  expect(await service.changePhone(COMPANY, me.id, '+998977778899', { via: 'sms' })).toBe('ok');
  c = await repo.findOneByOrFail({ id: me.id });
  expect(c.promoSmsConsentAt).toBeNull();
  expect(c.promoSmsConsentSource).toBeNull();

  await repo.update({ id: me.id }, { smsOptOut: true });
  expect(await service.setPromoSmsConsent(COMPANY, me.id, true)).toBe('opted_out');
  expect((await repo.findOneByOrFail({ id: me.id })).promoSmsConsentAt).toBeNull();
  await repo.update({ id: me.id }, { smsOptOut: false });
});

it('botda rozilik savoli: faqat SMS yoqilgan korxonada va BIR MARTA', async () => {
  const repo = ds.getRepository(Customer);
  const other = await repo.save(repo.create({ companyId: COMPANY, fullName: 'Savol', phoneNumber: '+998903330000' }));
  // SMS o'chiq korxonada so'ralmaydi.
  expect(await service.claimPromoSmsQuestion(COMPANY, other.id)).toBe(false);
  await ds.getRepository(Company).update({ id: COMPANY }, { customerSmsEnabled: true });
  expect(await service.claimPromoSmsQuestion(COMPANY, other.id)).toBe(true);
  // Ikkinchi marta — yo'q (javobidan qat'i nazar).
  expect(await service.claimPromoSmsQuestion(COMPANY, other.id)).toBe(false);
  expect(await service.setPromoSmsConsent(COMPANY, other.id, true, 'bot')).toBe('ok');
  expect((await repo.findOneByOrFail({ id: other.id })).promoSmsConsentSource).toBe('bot');
});

it('botda rozilik savoli: qora ro‘yxatdagidan so‘ralmaydi', async () => {
  const repo = ds.getRepository(Customer);
  await ds.getRepository(Company).update({ id: COMPANY }, { customerSmsEnabled: true });
  const bad = await repo.save(
    repo.create({ companyId: COMPANY, fullName: 'Qora', phoneNumber: '+998903330001', isBlacklisted: true }),
  );
  expect(await service.claimPromoSmsQuestion(COMPANY, bad.id)).toBe(false);
});
