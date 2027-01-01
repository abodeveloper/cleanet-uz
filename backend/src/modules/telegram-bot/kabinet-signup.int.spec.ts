import { PromotionsService } from '../promotions/promotions.service';
import { creditAdPeople, recordCampaignVisit } from '../marketing/marketing-attribution';
import { join } from 'path';
import { DataSource } from 'typeorm';
import { OrderFulfillmentMode, OrderType } from '../../common/enums';
import { Company } from '../../entities/company.entity';
import { Customer } from '../../entities/customer.entity';
import { CustomerOrderRequest } from '../../entities/customer-order-request.entity';
import { Promotion } from '../../entities/promotion.entity';
import {
  CustomerBotRequestService,
  KABINET_SIGNUP_NOTE,
  isUnusedKabinetSignup,
} from './customer-bot-request.service';

/** Kabinetda raqam ulashish — haqiqiy baza: odam saqlanadi va keyin hamon «yangi». */
const DB = {
  host: process.env.DB_HOST ?? '127.0.0.1',
  port: Number(process.env.DB_PORT ?? 5433),
  username: process.env.DB_USERNAME ?? 'postgres',
  password: process.env.DB_PASSWORD ?? 'postgres',
  database: `${process.env.TEST_DB_NAME ?? 'cleanet_erp_test'}_kabinet_signup`,
};
const COMPANY = '78787878-7878-7878-7878-787878787878';
let ds: DataSource;
let service: CustomerBotRequestService;

beforeAll(async () => {
  const admin = new DataSource({ type: 'postgres', ...DB, database: 'postgres' });
  await admin.initialize();
  const exists = await admin.query('SELECT 1 FROM pg_database WHERE datname = $1', [DB.database]);
  if (!exists.length) await admin.query(`CREATE DATABASE "${DB.database}"`);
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
  service = new CustomerBotRequestService(
    ds,
    ds.getRepository(CustomerOrderRequest),
    { deliver: jest.fn() } as never,
    { byRole: jest.fn().mockResolvedValue([]), byRoles: jest.fn().mockResolvedValue([]) } as never,
    new PromotionsService(),
    { record: jest.fn() } as never,
  );
});

afterAll(async () => {
  await ds?.destroy();
});

describe('Kabinetda ro`yxatdan o`tish', () => {
  it('yangi raqam — odam saqlanadi va chatga ulanadi', async () => {
    const c = await service.registerFromKabinet({
      companyId: COMPANY,
      chatId: '5001',
      phone: '+998901112233',
      fullName: 'Aziza Karimova',
      telegramUsername: 'aziza',
    });
    expect(c).not.toBeNull();
    expect(c!.telegramChatId).toBe('5001');
    expect(c!.sourceNote).toBe(KABINET_SIGNUP_NOTE);
    expect(c!.nameUnknown).toBe(false);
    expect(await isUnusedKabinetSignup(ds.manager, c!)).toBe(true);
  });

  it('ismsiz Telegram — ismi noma`lum, raqam ism o`rnida', async () => {
    const c = await service.registerFromKabinet({
      companyId: COMPANY,
      chatId: '5002',
      phone: '+998901112244',
      fullName: null,
      telegramUsername: null,
    });
    expect(c!.nameUnknown).toBe(true);
    expect(c!.fullName).toBe('+998901112244');
  });

  it('bazada bor (botga ulanmagan) raqam — yangi odam ochilmaydi, o`sha ulanadi', async () => {
    const repo = ds.getRepository(Customer);
    const old = await repo.save(
      repo.create({ companyId: COMPANY, fullName: 'Dilshod', phoneNumber: '+998901112255' }),
    );
    const before = await repo.count({ where: { companyId: COMPANY } });
    const c = await service.registerFromKabinet({
      companyId: COMPANY,
      chatId: '5003',
      phone: '+998 90 111 22 55',
      fullName: 'Boshqa',
      telegramUsername: null,
    });
    expect(await repo.count({ where: { companyId: COMPANY } })).toBe(before);
    expect(c!.id).toBe(old.id);
    expect(c!.fullName).toBe('Dilshod');
    expect(c!.telegramChatId).toBe('5003');
    expect(await isUnusedKabinetSignup(ds.manager, c!)).toBe(false);
  });

  it('keyingi so`rov uni YANGI mijoz deb yozadi («Soxta» o`chira olsin)', async () => {
    const c = await ds.getRepository(Customer).findOneByOrFail({ companyId: COMPANY, telegramChatId: '5001' });
    const res = await service.submit({
      companyId: COMPANY,
      chatId: '5001',
      customerId: c.id,
      via: 'app',
      phone: c.phoneNumber,
      fullName: c.fullName,
      telegramUsername: null,
      fulfillmentMode: OrderFulfillmentMode.WORKSHOP,
      orderType: OrderType.EXPRESS,
      services: [],
      location: null,
      addressText: null,
      when: 'agree',
      comment: null,
    });
    expect(res.ok).toBe(true);
    const req = await ds.getRepository(CustomerOrderRequest).findOneByOrFail({ customerId: c.id });
    expect(req.newCustomer).toBe(true);
    // Kabinetda tanlangan tezkor saqlanadi; tahrirda joyiga o'tsa — tozalanadi.
    expect(req.orderType).toBe('express');
    expect(
      await service.updateByCustomer(COMPANY, c.id, req.id, {
        fulfillmentMode: OrderFulfillmentMode.ON_SITE,
        orderType: null,
        services: [],
        location: null,
        addressText: null,
        when: 'agree',
        comment: null,
      }),
    ).toBe(true);
    expect((await ds.getRepository(CustomerOrderRequest).findOneByOrFail({ id: req.id })).orderType).toBeNull();
    // So'rovdan keyin — endi «ishlatilmagan ro'yxat» emas.
    expect(await isUnusedKabinetSignup(ds.manager, c)).toBe(false);
  });
});

describe('Oila a`zosi onasining kartasidan so`rov yuboradi', () => {
  it('so`rov onaniki, o`g`lining o`z AI suhbati murojaati o`zida qoladi; bekor qilish onaning so`rovini yopadi', async () => {
    const repo = ds.getRepository(Customer);
    const mom = await repo.save(
      repo.create({ companyId: COMPANY, fullName: 'Zuhra Karimova', phoneNumber: '+998903334455' }),
    );
    const son = await repo.save(
      repo.create({ companyId: COMPANY, fullName: 'Aziz', phoneNumber: '+998933334455', telegramChatId: '6001' }),
    );
    const reqRepo = ds.getRepository(CustomerOrderRequest);
    // O'g'il botda AI bilan gaplashgan — o'z murojaati.
    const sonChat = await reqRepo.save(
      reqRepo.create({
        companyId: COMPANY,
        customerId: son.id,
        source: 'bot_chat',
        status: 'pending',
        chatId: '6001',
        customerName: son.fullName,
        customerPhone: son.phoneNumber,
        services: [],
        preferredWhen: 'agree',
      }),
    );
    const res = await service.submit({
      companyId: COMPANY,
      chatId: '6001',
      customerId: mom.id,
      phone: mom.phoneNumber,
      fullName: mom.fullName,
      telegramUsername: null,
      fulfillmentMode: null,
      services: [],
      location: null,
      addressText: null,
      when: 'agree',
      comment: null,
      via: 'app',
    });
    expect(res.ok).toBe(true);
    const created = await reqRepo.findOneByOrFail({ id: (res as { requestId: string }).requestId });
    expect(created.customerId).toBe(mom.id);
    expect(created.id).not.toBe(sonChat.id);
    expect((await reqRepo.findOneByOrFail({ id: sonChat.id })).customerId).toBe(son.id);
    // Onaning karta raqami va telegrami o'zgarmadi (o'g'ilning chati ulanmaydi).
    expect((await repo.findOneByOrFail({ id: mom.id })).telegramChatId).toBeNull();
    expect(await service.cancelByCustomer(COMPANY, mom.id, created.id)).toBeTruthy();
  });
});

describe('Reklama havolasi — bazada turgan odam', () => {
  it('ochiq murojaati bor odam havoladan kirsa — murojaati ham, o`zi ham reklamaniki', async () => {
    const repo = ds.getRepository(Customer);
    const lead = await repo.save(
      repo.create({ companyId: COMPANY, fullName: 'Nodira', phoneNumber: '+998907776699', telegramChatId: '7901' }),
    );
    await service.ensureChatRequest({ companyId: COMPANY, chatId: '7901', customer: lead });
    const [campaign] = await ds.query(
      `INSERT INTO marketing_campaigns (company_id, name, channel, code)
       VALUES ($1, 'Flayer', 'offline', 'fly777') RETURNING id`,
      [COMPANY],
    );
    await recordCampaignVisit(ds.manager, COMPANY, 'fly777', '7901');
    await service.ensureChatRequest({ companyId: COMPANY, chatId: '7901', customer: lead });
    const rows = await ds.getRepository(CustomerOrderRequest).findBy({ customerId: lead.id });
    expect(rows).toHaveLength(1);
    expect(rows[0].campaignId).toBe(campaign.id);
    await creditAdPeople(ds.manager);
    const after = await repo.findOneByOrFail({ id: lead.id });
    expect(after.campaignId).toBe(campaign.id);
    expect(after.sourceNote).toBe(lead.sourceNote);
    // «Soxta» uni o'chira olmaydi: karta qo'lda ochilgan, reklama uni yangi qilmaydi.
    expect(await isUnusedKabinetSignup(ds.manager, after)).toBe(false);
  });
});

describe('So`rovdagi promokod', () => {
  const submit = (customerId: string, chatId: string, phone: string, promoCode: string) =>
    service.submit({
      companyId: COMPANY,
      chatId,
      customerId,
      phone,
      fullName: 'Promo',
      telegramUsername: null,
      fulfillmentMode: null,
      services: [],
      location: null,
      addressText: null,
      when: 'agree',
      comment: null,
      via: 'bot',
      promoCode,
    });

  it('yaroqsiz kod bilan so`rov OCHILMAYDI, sababi qaytadi; yaroqlisi so`rovga yoziladi', async () => {
    const repo = ds.getRepository(Customer);
    const c = await repo.save(
      repo.create({ companyId: COMPANY, fullName: 'Promo', phoneNumber: '+998907778899', telegramChatId: '7001' }),
    );
    const reqRepo = ds.getRepository(CustomerOrderRequest);
    expect(await submit(c.id, '7001', c.phoneNumber, 'YOQ_KOD')).toEqual({
      ok: false,
      reason: 'promo',
      promoReason: 'not_found',
    });
    expect(await reqRepo.countBy({ customerId: c.id })).toBe(0);

    await ds.getRepository(Promotion).save(
      ds.getRepository(Promotion).create({
        companyId: COMPANY,
        name: 'Bahor',
        kind: 'code',
        code: 'BAHOR20',
        rewardType: 'percent',
        rewardValue: '20',
      }),
    );
    const res = await submit(c.id, '7001', c.phoneNumber, ' bahor20 ');
    expect(res.ok).toBe(true);
    const req = await reqRepo.findOneByOrFail({ customerId: c.id });
    expect(req.promoCode).toBe('BAHOR20');
  });
});
