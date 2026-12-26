import { join } from 'path';
import { MarketingService } from '../marketing/marketing.service';
import { MarketingCampaign } from '../../entities/marketing-campaign.entity';
import { MarketingSpend } from '../../entities/marketing-spend.entity';
import { DataSource } from 'typeorm';
import { UserRole } from '../../common/enums';
import { Company } from '../../entities/company.entity';
import { CompanyInstagramAccount } from '../../entities/company-instagram-account.entity';
import { Customer } from '../../entities/customer.entity';
import { CustomerOrderRequest } from '../../entities/customer-order-request.entity';
import { InstagramMessage } from '../../entities/instagram-message.entity';
import { NotificationReminder } from '../../entities/notification-reminder.entity';
import { Order } from '../../entities/order.entity';
import { User } from '../../entities/user.entity';
import { OrderRequestsService } from '../order-requests/order-requests.service';
import { InstagramAiAgentService } from './instagram-ai-agent.service';
import { InstagramInboxService } from './instagram-inbox.service';

/**
 * Instagram Direct → murojaat: bitta odamdan bir nechta xabar — BITTA
 * murojaat, takror `mid` yozilmaydi, notanish hisob jim o'tiladi, echo
 * murojaat ochmaydi, raqam yozilganda odam bazaga qo'shiladi.
 */
const DB = {
  host: process.env.DB_HOST ?? '127.0.0.1',
  port: Number(process.env.DB_PORT ?? 5433),
  username: process.env.DB_USERNAME ?? 'postgres',
  password: process.env.DB_PASSWORD ?? 'postgres',
  database: `${process.env.TEST_DB_NAME ?? 'cleanet_erp_test'}_instagram`,
};
const COMPANY = '66666666-6666-6666-6666-666666666666';
const IG = '178414000000001';
const OWNER = '77777777-7777-7777-7777-777777777777';

let ds: DataSource;
let inbox: InstagramInboxService;
let requests: OrderRequestsService;
let agent: InstagramAiAgentService;
let aiInbox: InstagramInboxService;
const deliver = jest.fn();
const ask = jest.fn();
const hear = jest.fn();
const look = jest.fn();
const sendText = jest.fn();
const senderAction = jest.fn().mockResolvedValue(undefined);
/** Fon taymerisiz agent — inbox testlarida AI ishlamaydi. */
const idleAgent = {
  schedule: () => undefined,
  isActive: async () => false,
  handlesAlone: async () => false,
  isOwnEcho: () => false,
};
const userProfile = jest.fn();

async function ensureTestDatabase(): Promise<void> {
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
}

function webhook(
  mid: string,
  opts: {
    text?: string;
    from?: string;
    echo?: boolean;
    account?: string;
    referral?: { ad_id?: string; ref?: string };
    /** Matnsiz ilova (ovoz, rasm). */
    media?: { type: string; url: string };
    /** Xabar vaqti (ms) — standart hozir. */
    at?: number;
  } = {},
) {
  const account = opts.account ?? IG;
  const user = opts.from ?? 'igsid-1';
  return {
    object: 'instagram',
    entry: [
      {
        id: account,
        time: 1,
        messaging: [
          {
            sender: { id: opts.echo ? account : user },
            recipient: { id: opts.echo ? user : account },
            timestamp: opts.at ?? Date.now(),
            message: {
              mid,
              ...(opts.media
                ? {
                    attachments: [
                      {
                        type: opts.media.type,
                        payload: { url: opts.media.url },
                      },
                    ],
                  }
                : { text: opts.text ?? 'Salom, gilam yuvasizmi?' }),
              ...(opts.echo ? { is_echo: true } : {}),
              ...(opts.referral
                ? {
                    referral: {
                      ...opts.referral,
                      source: 'ADS',
                      type: 'OPEN_THREAD',
                    },
                  }
                : {}),
            },
          },
        ],
      },
    ],
  };
}

const allRequests = () =>
  ds
    .getRepository(CustomerOrderRequest)
    .find({ where: { companyId: COMPANY } });

beforeAll(async () => {
  await ensureTestDatabase();
  ds = new DataSource({
    type: 'postgres',
    ...DB,
    entities: [join(__dirname, '../../entities/*.entity.{ts,js}')],
    synchronize: true,
    dropSchema: true,
  });
  await ds.initialize();
  await ds
    .getRepository(Company)
    .save(ds.getRepository(Company).create({ id: COMPANY, name: 'Sinov' }));
  await ds.getRepository(User).save(
    ds.getRepository(User).create({
      id: OWNER,
      companyId: COMPANY,
      fullName: 'Operator Ali',
      phone: '+998933330009',
      passwordHash: 'x',
      role: UserRole.OPERATOR,
    }),
  );
  await ds.getRepository(CompanyInstagramAccount).save(
    ds.getRepository(CompanyInstagramAccount).create({
      companyId: COMPANY,
      igAccountId: IG,
      username: 'demo_gilam',
      accessToken: 'token',
      subscribed: true,
    }),
  );
  const recipients = {
    forLead: jest.fn(
      async (_c: string, owner: string | null, o?: { watch?: boolean }) =>
        owner
          ? { doers: [owner], watchers: [] }
          : { doers: ['op'], watchers: o?.watch ? ['boss'] : [] },
    ),
    byRole: jest.fn().mockResolvedValue(['op']),
    byRoles: jest.fn().mockResolvedValue(['boss']),
  };
  inbox = new InstagramInboxService(
    ds,
    ds.getRepository(CompanyInstagramAccount),
    { userProfile } as never,
    { openValue: (v: string | null) => v } as never,
    { deliver } as never,
    recipients as never,
    idleAgent as never,
  );
  requests = new OrderRequestsService(
    ds.getRepository(CustomerOrderRequest),
    ds.getRepository(Company),
    ds.getRepository(Order),
    ds.getRepository(Customer),
    ds.getRepository(User),
    ds.getRepository(NotificationReminder),
    { requireCompanyId: () => COMPANY } as never,
    { deliver: jest.fn() } as never,
    {} as never,
  );
  agent = new InstagramAiAgentService(
    ds.getRepository(Company),
    ds.getRepository(CustomerOrderRequest),
    ds.getRepository(InstagramMessage),
    ds.getRepository(CompanyInstagramAccount),
    ds.getRepository(Customer),
    {
      instagramFacts: async (i: {
        customerPhoneKnown: boolean;
        operatorSaid?: string[];
      }) => ({
        locale: 'uz',
        channel: 'instagram',
        customerPhoneKnown: i.customerPhoneKnown,
        customerGiven: !!(i as { customer?: unknown }).customer,
        identityPending: (i as { identityPending?: boolean }).identityPending,
        customerPhone: (i as { customerPhone?: string | null }).customerPhone,
        operatorSaid: i.operatorSaid,
        companyName: 'Sinov',
        hours: null,
        address: null,
        hasPhone: true,
        leadDays: 3,
        services: [
          {
            id: 'svc-1',
            name: 'Gilam yuvish',
            unitType: 'sq_meter',
            price: 15000,
            onSitePrice: null,
            workshop: true,
            onSite: false,
            description: null,
          },
        ],
        customer: null,
        orderingEnabled: true,
        canPayOnline: false,
      }),
      companyPhone: async () => '+998901234567',
    } as never,
    { ask, hear, look } as never,
    requests,
    { sendText, senderAction } as never,
    { openValue: (v: string | null) => v } as never,
    { deliver } as never,
    recipients as never,
  );
  aiInbox = new InstagramInboxService(
    ds,
    ds.getRepository(CompanyInstagramAccount),
    { userProfile } as never,
    { openValue: (v: string | null) => v } as never,
    { deliver } as never,
    recipients as never,
    agent,
  );
  // Fon taymeri o'rniga test o'zi chaqiradi (`runAgent`).
  jest.spyOn(agent, 'schedule').mockImplementation(() => undefined);
});

/** Agentning bitta yurishi (taymersiz). */
const runAgent = (id: string) =>
  (agent as unknown as { run: (id: string) => Promise<void> }).run(id);

const reply = (answer: string, extra: Record<string, unknown> = {}) => ({
  answer,
  intent: 'answer',
  estimate: null,
  order: null,
  lang: 'uz-latn',
  ...extra,
});

afterAll(async () => {
  await ds?.destroy();
});

beforeEach(async () => {
  await ds.query('DELETE FROM instagram_messages');
  await ds.query('DELETE FROM customer_order_requests');
  await ds.query('DELETE FROM customers');
  deliver.mockReset();
  ask.mockReset();
  sendText.mockReset();
  senderAction.mockClear();
  await ds
    .getRepository(Company)
    .update({ id: COMPANY }, { instagramAiEnabled: true });
  userProfile.mockReset();
  userProfile.mockResolvedValue({ name: 'Dilnoza', username: 'dilnoza_uz' });
});

describe('Instagram Direct → murojaat', () => {
  it('ikki xabar — bitta murojaat, ism va username profildan', async () => {
    expect(await inbox.handleWebhook(webhook('m1'))).toBe(1);
    expect(
      await inbox.handleWebhook(webhook('m2', { text: '3x4 gilam' })),
    ).toBe(1);
    const rows = await allRequests();
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      source: 'instagram',
      status: 'pending',
      instagramSenderId: 'igsid-1',
      instagramUsername: 'dilnoza_uz',
      customerName: 'Dilnoza',
      customerId: null,
    });
    const msgs = await ds.getRepository(InstagramMessage).find({});
    expect(msgs.every((m) => m.requestId === rows[0].id)).toBe(true);
    // Yangi murojaat — operatorga (bajaruvchi) va rahbarga (kuzatuvchi).
    const first = deliver.mock.calls[0][1] as {
      type: string;
      watch?: boolean;
    }[];
    expect(first.map((n) => n.type)).toEqual([
      'instagram_request',
      'instagram_request',
    ]);
    expect(first[1].watch).toBe(true);
  });

  it('takror mid yozilmaydi, notanish hisob jim o‘tiladi', async () => {
    await inbox.handleWebhook(webhook('dup'));
    expect(await inbox.handleWebhook(webhook('dup'))).toBe(0);
    expect(await inbox.handleWebhook(webhook('x', { account: '999' }))).toBe(0);
    expect(await allRequests()).toHaveLength(1);
    expect(await ds.getRepository(InstagramMessage).count()).toBe(1);
  });

  it('korxonaning o‘zi yozgani (echo) murojaat ochmaydi, ochig‘ida bog‘lanish yoziladi', async () => {
    await inbox.handleWebhook(webhook('e0', { echo: true }));
    expect(await allRequests()).toHaveLength(0);
    await inbox.handleWebhook(webhook('m1'));
    await inbox.handleWebhook(
      webhook('e1', { echo: true, text: 'Assalomu alaykum!' }),
    );
    const [row] = await allRequests();
    expect(row.firstContactAt).not.toBeNull();
    const out = await ds
      .getRepository(InstagramMessage)
      .findOne({ where: { mid: 'e1' } });
    expect(out).toMatchObject({ direction: 'out', requestId: row.id });
  });

  it('raqam yozilganda odam bazaga qo‘shiladi; keyingi murojaatda o‘zi bog‘lanadi', async () => {
    await inbox.handleWebhook(webhook('m1'));
    const [row] = await allRequests();
    await requests.attachPhone(row.id, '90 111 22 33');
    const linked = await ds
      .getRepository(CustomerOrderRequest)
      .findOneOrFail({ where: { id: row.id } });
    const person = await ds
      .getRepository(Customer)
      .findOneOrFail({ where: { id: linked.customerId! } });
    expect(person).toMatchObject({
      fullName: 'Dilnoza',
      phoneNumber: '+998901112233',
      source: 'instagram',
    });
    // Murojaat yopildi, odam yana yozdi — yangi murojaat o'sha odam bilan.
    await ds
      .getRepository(CustomerOrderRequest)
      .update({ id: row.id }, { status: 'not_order' });
    await inbox.handleWebhook(webhook('m9'));
    const open = (await allRequests()).find((r) => r.status === 'pending');
    expect(open?.customerId).toBe(person.id);
  });

  it('odamning boshqa kanaldagi ochiq murojaati bo‘lsa — yozishma o‘shanga qo‘shiladi', async () => {
    await inbox.handleWebhook(webhook('m1'));
    const [row] = await allRequests();
    await requests.attachPhone(row.id, '90 111 22 44');
    const linked = await ds
      .getRepository(CustomerOrderRequest)
      .findOneOrFail({ where: { id: row.id } });
    await ds
      .getRepository(CustomerOrderRequest)
      .update({ id: row.id }, { status: 'not_order' });
    // Shu odam Telegram botda yozgan — ochiq murojaati bor.
    const telegram = await ds.getRepository(CustomerOrderRequest).save(
      ds.getRepository(CustomerOrderRequest).create({
        companyId: COMPANY,
        source: 'bot_chat',
        status: 'pending',
        chatId: '5544',
        customerId: linked.customerId,
        services: [],
        preferredWhen: 'agree',
        newCustomer: false,
      }),
    );
    await inbox.handleWebhook(webhook('m9'));
    const open = (await allRequests()).filter((r) => r.status === 'pending');
    expect(open.map((r) => r.id)).toEqual([telegram.id]);
    expect(open[0].instagramSenderId).not.toBeNull();
  });
});

describe('Instagram reklamasidan kelgan Direct (referral)', () => {
  it('tanilmagan reklama — ID saqlanadi; bog‘langach murojaat va yangi odam shu reklamaniki', async () => {
    await ds.query('DELETE FROM marketing_campaigns');
    await inbox.handleWebhook(
      webhook('ad1', { referral: { ad_id: '120211' } }),
    );
    const [row] = await allRequests();
    expect(row.adId).toBe('120211');
    expect(row.campaignId).toBeNull();
    await requests.attachPhone(row.id, '90 555 66 77');
    const [campaign] = await ds.query(
      `INSERT INTO marketing_campaigns (company_id, name, channel, code)
       VALUES ($1, 'Kuz aksiya', 'instagram', 'kuz1') RETURNING id`,
      [COMPANY],
    );
    const marketing = new MarketingService(
      ds.getRepository(MarketingCampaign),
      ds.getRepository(MarketingSpend),
      ds.getRepository(Company),
      { requireCompanyId: () => COMPANY } as never,
    );
    expect(await marketing.unlinkedAds()).toEqual([
      expect.objectContaining({ adId: '120211', requests: 1 }),
    ]);
    await marketing.linkAd(campaign.id, '120211');
    const linked = await ds
      .getRepository(CustomerOrderRequest)
      .findOneByOrFail({ id: row.id });
    expect(linked.campaignId).toBe(campaign.id);
    const personRow = await ds
      .getRepository(Customer)
      .findOneByOrFail({ id: linked.customerId! });
    expect(personRow.campaignId).toBe(campaign.id);
    expect(await marketing.unlinkedAds()).toEqual([]);
    // Keyingi odam shu reklamadan — o'zi tushadi.
    await inbox.handleWebhook(
      webhook('ad2', { from: 'igsid-2', referral: { ad_id: '120211' } }),
    );
    const second = (await allRequests()).find(
      (r) => r.instagramSenderId === 'igsid-2',
    );
    expect(second?.campaignId).toBe(campaign.id);
  });

  it('reklamaga ref sifatida reklama belgisi qo‘yilgan — darhol tanilinadi', async () => {
    await ds.query('DELETE FROM marketing_campaigns');
    const [campaign] = await ds.query(
      `INSERT INTO marketing_campaigns (company_id, name, channel, code)
       VALUES ($1, 'Qish', 'instagram', 'qish7') RETURNING id`,
      [COMPANY],
    );
    await inbox.handleWebhook(
      webhook('ad3', { referral: { ad_id: '999', ref: 'c_qish7' } }),
    );
    const [row] = await allRequests();
    expect(row.campaignId).toBe(campaign.id);
  });
});

describe('Instagram AI agenti', () => {
  it('o‘chiq bo‘lsa jim', async () => {
    await ds
      .getRepository(Company)
      .update({ id: COMPANY }, { instagramAiEnabled: false });
    await aiInbox.handleWebhook(webhook('m1'));
    const [row] = await allRequests();
    await runAgent(row.id);
    expect(ask).not.toHaveBeenCalled();
    expect(sendText).not.toHaveBeenCalled();
  });

  it('javob beradi, javob AI belgisi bilan yoziladi; echo operator emas', async () => {
    ask.mockResolvedValue(
      reply('Ha, gilam yuvamiz. Nechta va o‘lchami qanday?'),
    );
    sendText.mockResolvedValue('ai-mid-1');
    await aiInbox.handleWebhook(webhook('m1'));
    const [row] = await allRequests();
    await runAgent(row.id);
    expect(sendText).toHaveBeenCalledTimes(1);
    const out = await ds
      .getRepository(InstagramMessage)
      .findOneOrFail({ where: { mid: 'ai-mid-1' } });
    expect(out).toMatchObject({
      direction: 'out',
      byAi: true,
      requestId: row.id,
    });
    // Meta echo'ni BOSHQA mid bilan qaytarsa ham — matn bo'yicha tanildi.
    await aiInbox.handleWebhook(
      webhook('echo-x', {
        echo: true,
        text: 'Ha, gilam yuvamiz. Nechta va o‘lchami qanday?',
      }),
    );
    const echo = await ds
      .getRepository(InstagramMessage)
      .findOneOrFail({ where: { mid: 'echo-x' } });
    expect(echo.byAi).toBe(true);
    // Mijoz yana yozdi — AI davom etadi (operator yozmagan).
    ask.mockResolvedValue(reply('Rahmat! Manzilingiz qayerda?'));
    sendText.mockResolvedValue('ai-mid-2');
    await aiInbox.handleWebhook(webhook('m2', { text: '2 ta, 3x4' }));
    await runAgent(row.id);
    expect(sendText).toHaveBeenCalledTimes(2);
    // Gaplashgan operator emas — birinchi bog'lanish yozilmaydi.
    const fresh = await ds
      .getRepository(CustomerOrderRequest)
      .findOneOrFail({ where: { id: row.id } });
    expect(fresh.firstContactAt).toBeNull();
  });

  it('ovozli xabar: eshitiladi, javobda ko‘rsatiladi, murojaat saqlanadi; eshitilgan raqam biriktirilmaydi', async () => {
    hear.mockResolvedValue('3 ga 4 gilam qancha? raqamim 90 765 43 21');
    ask.mockResolvedValue(reply('1 m² — 15 000 so‘m.'));
    sendText.mockResolvedValue('v-1');
    await aiInbox.handleWebhook(
      webhook('m1', {
        media: { type: 'audio', url: 'https://lookaside.fbsbx.com/a' },
      }),
    );
    const [row] = await allRequests();
    await runAgent(row.id);
    expect(ask.mock.calls.at(-1)![0].question).toBe(
      '3 ga 4 gilam qancha? raqamim 90 765 43 21',
    );
    expect(sendText.mock.calls.at(-1)!.join(' ')).toMatch(
      /🎤 Siz aytdingiz: «3 ga 4 gilam qancha\?.*»\n\n1 m²/,
    );
    const inbound = await ds
      .getRepository(InstagramMessage)
      .findOneOrFail({ where: { mid: 'm1' } });
    expect(inbound.text).toMatch(/^🎤 3 ga 4/);
    const [fresh] = await allRequests();
    expect(fresh.customerPhone).toBeNull();
  });

  it('rasm: tavsifi yozishmaga tushadi, AI javob beradi; tavsifdagi raqam biriktirilmaydi', async () => {
    look.mockResolvedValue('Qizil gilam, 90 765 43 21 yozilgan');
    ask.mockResolvedValue(reply('Rasmni ko‘rdim. O‘lchami qancha?'));
    sendText.mockResolvedValue('ph-1');
    await aiInbox.handleWebhook(
      webhook('m1', {
        media: { type: 'image', url: 'https://lookaside.fbsbx.com/a' },
      }),
    );
    const [row] = await allRequests();
    await runAgent(row.id);
    expect(ask.mock.calls.at(-1)![0].question).toMatch(/^🖼 Rasmda: «Qizil/);
    const inbound = await ds
      .getRepository(InstagramMessage)
      .findOneOrFail({ where: { mid: 'm1' } });
    expect(inbound.text).toMatch(/^🖼 Rasmda: «Qizil/);
    const [fresh] = await allRequests();
    expect(fresh.customerPhone).toBeNull();
  });

  it.each(['audio', 'image'])(
    'suhbat o‘rtasida %s, AI tushunmadi — operatorga xabar va mijozga javob (oldin ikkalasi ham jim edi)',
    async (type) => {
      hear.mockResolvedValue(null);
      look.mockResolvedValue(null);
      ask.mockResolvedValue(reply('Nechta gilam?'));
      sendText.mockResolvedValueOnce('p-1').mockResolvedValueOnce('p-2');
      await aiInbox.handleWebhook(webhook('m1', { text: 'Narxi qancha?' }));
      const [row] = await allRequests();
      await runAgent(row.id);
      deliver.mockClear();
      ask.mockClear();
      await aiInbox.handleWebhook(
        webhook('m2', {
          media: { type, url: 'https://lookaside.fbsbx.com/a' },
          at: Date.now() + 5_000,
        }),
      );
      await runAgent(row.id);
      expect(ask).not.toHaveBeenCalled();
      expect(
        deliver.mock.calls.flatMap((c) => c[1] as { type: string }[])[0]?.type,
      ).toBe('instagram_ai_handoff');
      expect(sendText.mock.calls.at(-1)!.join(' ')).toMatch(/operatorimizga/);
    },
  );

  it('mijoz yozgan raqamni server biriktiradi', async () => {
    ask.mockResolvedValue(reply('Rahmat, operatorimiz qo‘ng‘iroq qiladi.'));
    sendText.mockResolvedValue('ai-mid-3');
    await aiInbox.handleWebhook(
      webhook('m1', { text: 'raqamim 90 765 43 21' }),
    );
    const [row] = await allRequests();
    await runAgent(row.id);
    const linked = await ds
      .getRepository(CustomerOrderRequest)
      .findOneOrFail({ where: { id: row.id } });
    expect(linked.customerPhone).toBe('+998907654321');
    expect(ask.mock.calls[0][0].facts.customerPhoneKnown).toBe(true);
  });

  it('begona raqam yozsa — tasdiqlanmaguncha AI’ga o‘sha odam berilmaydi, keyingi murojaatda ham', async () => {
    const owner = await ds.getRepository(Customer).save(
      ds.getRepository(Customer).create({
        companyId: COMPANY,
        fullName: 'Begona odam',
        phoneNumber: '+998907654321',
        debtBalance: '408000',
      }),
    );
    ask.mockResolvedValue(reply('Operatorimiz tekshirib aytadi.'));
    sendText.mockResolvedValue('ai-mid-who');
    const facts = () =>
      (
        ask.mock.calls.at(-1) as [{ customerId: string | null; facts: object }]
      )[0];
    await aiInbox.handleWebhook(
      webhook('w1', { text: 'raqamim 90 765 43 21, qarzim qancha?' }),
    );
    const [row] = await allRequests();
    await runAgent(row.id);
    const repo = ds.getRepository(CustomerOrderRequest);
    expect(await repo.findOneByOrFail({ id: row.id })).toMatchObject({
      customerId: owner.id,
      customerMatchCheck: true,
    });
    expect(facts()).toMatchObject({
      customerId: null,
      facts: {
        identityPending: true,
        customerGiven: false,
        customerPhoneKnown: true,
      },
    });
    // Savol javobsiz yopildi — yangi murojaatda ham so'raladi.
    await repo.update({ id: row.id }, { status: 'not_order' });
    await aiInbox.handleWebhook(webhook('w2', { text: 'qarzim qancha?' }));
    const next = (await allRequests()).find((r) => r.status === 'pending')!;
    expect(next.customerMatchCheck).toBe(true);
    await ds.query(
      `INSERT INTO telegram_chat_messages (company_id, chat_id, direction, text, sent_at, by_ai)
       VALUES ($1, '777', 'in', '3 ta gilam, Yunusobod 4', now() - interval '1 hour', false)`,
      [COMPANY],
    );
    await ds
      .getRepository(Customer)
      .update({ id: owner.id }, { telegramChatId: '777' });
    await runAgent(next.id);
    expect(JSON.stringify(ask.mock.calls.at(-1))).not.toContain('Yunusobod');
    await aiInbox.handleWebhook(webhook('w3', { text: 'qarzim-chi?' }));
    // «Ha, shu odam» — endi beriladi.
    await repo.update({ id: next.id }, { customerMatchCheck: false });
    await runAgent(next.id);
    expect(facts()).toMatchObject({
      customerId: owner.id,
      facts: { customerGiven: true },
    });
    // Endi Telegram'da aytgani ham ma'lum.
    expect(JSON.stringify(ask.mock.calls.at(-1))).toContain(
      '(Telegramda) 3 ta gilam, Yunusobod 4',
    );
  });

  it("qo'ng'iroqda «Keyinroq» kelishildi, mijoz yana yozdi — AI jim, xabar mas'ulga", async () => {
    await aiInbox.handleWebhook(webhook('m1'));
    const [row] = await allRequests();
    // Operator qo'ng'iroq qilib «Keyinroq» ni yozdi (chatda yozmagan).
    const now = new Date();
    await ds.getRepository(CustomerOrderRequest).update(row.id, {
      ownerId: OWNER,
      ownerAt: now,
      firstContactAt: now,
      handledAt: now,
      callbackAt: new Date(now.getTime() + 3_600_000),
    });
    ask.mockClear();
    deliver.mockClear();
    await aiInbox.handleWebhook(
      webhook('m2', {
        text: 'Hozir gaplasha olamizmi?',
        at: Date.now() + 20 * 60_000,
      }),
    );
    await runAgent(row.id);
    expect(ask).not.toHaveBeenCalled();
    expect(deliver).toHaveBeenCalledTimes(1);
    expect(
      deliver.mock.calls[0][1].map(
        (n: { recipientId: string }) => n.recipientId,
      ),
    ).toEqual([OWNER]);
  });

  it('operator yozgach AI jim', async () => {
    await aiInbox.handleWebhook(webhook('m1'));
    await aiInbox.handleWebhook(
      webhook('human-1', { echo: true, text: 'Salom, men operatorman' }),
    );
    const [row] = await allRequests();
    await aiInbox.handleWebhook(webhook('m2', { text: 'Narxi qancha?' }));
    await runAgent(row.id);
    expect(ask).not.toHaveBeenCalled();
  });

  it('murojaat faqat kerak bo‘lsa: AI hal qilgan xizmat savoli — o‘chadi, xabar yo‘q; keyingi savol — murojaat, yozishma bilan', async () => {
    // «Rahmat» — gap (AI javob beradi), murojaat va «yangi murojaat» xabari yo'q.
    ask.mockResolvedValue(reply('Arzimaydi! Yana savolingiz bo‘lsa yozing.'));
    sendText.mockResolvedValueOnce('s-1');
    await aiInbox.handleWebhook(webhook('m1', { text: 'Rahmat' }));
    const [tmp] = await allRequests();
    await runAgent(tmp.id);
    expect(await allRequests()).toHaveLength(0);
    expect(
      deliver.mock.calls.flatMap((c) => c[1] as { type: string }[]),
    ).toEqual([]);
    const loose = await ds.getRepository(InstagramMessage).find({});
    expect(loose.every((m) => m.requestId === null)).toBe(true);

    // Yangi odamning savoli — SOTUV qiziqishi: murojaat qoladi, xabar AI
    // javobidan keyin, oldingi yozishma unga biriktiriladi.
    ask.mockResolvedValue(reply('Ha, gilam yuvamiz. Nechta va o‘lchami?'));
    sendText.mockResolvedValueOnce('s-2');
    await aiInbox.handleWebhook(
      webhook('m2', { text: 'Gilam yuvasizlarmi?', at: Date.now() + 1000 }),
    );
    const [lead] = await allRequests();
    await runAgent(lead.id);
    expect(await allRequests()).toHaveLength(1);
    const types = deliver.mock.calls.flatMap((c) =>
      (c[1] as { type: string }[]).map((n) => n.type),
    );
    expect(types).toContain('instagram_request');
    const all = await ds.getRepository(InstagramMessage).find({});
    expect(all.every((m) => m.requestId === lead.id)).toBe(true);
  });

  it('«operator kerak» — belgi, AI to‘xtamaydi', async () => {
    ask.mockResolvedValue(
      reply(
        'Tushunaman, narx muhim. Chegirmani operatorimiz aniqlab beradi. Nechta gilam?',
        {
          intent: 'operator',
        },
      ),
    );
    sendText.mockResolvedValueOnce('op-1').mockResolvedValueOnce('op-2');
    await aiInbox.handleWebhook(
      webhook('m1', { text: 'Arzonroq qilolmaysizmi?' }),
    );
    const [row] = await allRequests();
    await runAgent(row.id);
    const flagged = await ds
      .getRepository(CustomerOrderRequest)
      .findOneOrFail({ where: { id: row.id } });
    expect(flagged.aiHandoffReason).toBe('operator');
    // Mijoz yana yozdi — AI javob beradi (jonli sinovdagi «jim qoldi» xatosi).
    await aiInbox.handleWebhook(
      webhook('m2', { text: 'Buyurtma bermoqchiman' }),
    );
    await runAgent(row.id);
    expect(sendText).toHaveBeenCalledTimes(2);
    // Mijoz «yozmoqda…» va «ko'rildi» ni ko'radi.
    const actions = senderAction.mock.calls.map((c) => c[3]);
    expect(actions).toEqual(expect.arrayContaining(['mark_seen', 'typing_on']));
  });

  it('AI javob bera olmasa — mijozga shablon, operatorga bir marta xabar', async () => {
    ask.mockResolvedValue(null);
    sendText.mockResolvedValue('hold-1');
    await aiInbox.handleWebhook(webhook('m1'));
    const [row] = await allRequests();
    deliver.mockReset();
    await runAgent(row.id);
    const handed = await ds
      .getRepository(CustomerOrderRequest)
      .findOneOrFail({ where: { id: row.id } });
    expect(handed.aiHandoffReason).toBe('failed');
    expect(handed.aiHandoffAt).not.toBeNull();
    const sent = deliver.mock.calls.flatMap((c) => c[1] as { type: string }[]);
    expect(sent.map((n) => n.type)).toEqual(['instagram_ai_handoff']);
    expect(sendText).toHaveBeenCalledTimes(1);
    expect(sendText.mock.calls[0][3]).toMatch(/operatorimizga yetkazdim/);
    // Keyingi xabarda AI yana urinadi, shablon esa takrorlanmaydi.
    await aiInbox.handleWebhook(webhook('m2', { text: 'Javob bering' }));
    await runAgent(row.id);
    expect(ask).toHaveBeenCalledTimes(2);
    expect(sendText).toHaveBeenCalledTimes(1);
  });

  it('«ko‘rildi» — chiquvchi xabarlar o‘qilgan bo‘ladi', async () => {
    ask.mockResolvedValue(reply('Salom! Nechta gilam?'));
    sendText.mockResolvedValue('ai-seen-1');
    await aiInbox.handleWebhook(webhook('m1'));
    const [row] = await allRequests();
    await runAgent(row.id);
    await aiInbox.handleWebhook({
      object: 'instagram',
      entry: [
        {
          id: IG,
          time: 1,
          messaging: [
            {
              sender: { id: 'igsid-1' },
              recipient: { id: IG },
              timestamp: Date.now() + 1000,
              read: { mid: 'ai-seen-1' },
            },
          ],
        },
      ],
    });
    const out = await ds
      .getRepository(InstagramMessage)
      .findOneOrFail({ where: { mid: 'ai-seen-1' } });
    expect(out.readAt).not.toBeNull();
  });

  it('operator yozdi → AI jim; «AI‘ga qaytarish» → javobsiz xabarga javob; to‘xtatish → jim', async () => {
    ask.mockResolvedValue(reply('Albatta! Nechta gilam?'));
    sendText.mockResolvedValue('resume-1');
    await aiInbox.handleWebhook(webhook('m1'));
    await aiInbox.handleWebhook(
      webhook('human-2', { echo: true, text: 'Salom, men Ali, operatorman' }),
    );
    const [row] = await allRequests();
    await aiInbox.handleWebhook(webhook('m2', { text: 'Narxi qancha?' }));
    await runAgent(row.id);
    expect(ask).not.toHaveBeenCalled();
    await agent.setMode(row, true);
    await runAgent(row.id);
    expect(ask).toHaveBeenCalledTimes(1);
    // Operator aytgani AI ma'lumotida — unga zid gapirmasin.
    expect(ask.mock.calls[0][0].facts.operatorSaid).toEqual([
      'Salom, men Ali, operatorman',
    ]);
    const fresh = await ds
      .getRepository(CustomerOrderRequest)
      .findOneOrFail({ where: { id: row.id } });
    await agent.setMode(fresh, false);
    await aiInbox.handleWebhook(webhook('m3', { text: 'Yana savol' }));
    await runAgent(row.id);
    expect(ask).toHaveBeenCalledTimes(1);
  });

  it('raqam tuzatishi — «76 emas, 77» va «oxiri 77»; operator olgan murojaatda ham (AI jim)', async () => {
    ask.mockResolvedValue(reply('Rahmat! Operatorimiz qo‘ng‘iroq qiladi.'));
    sendText.mockResolvedValue('pf-1');
    await aiInbox.handleWebhook(webhook('p1', { text: '935221776' }));
    const [row] = await allRequests();
    await runAgent(row.id);
    // Ikkala raqam bitta xabarda — rad etilgani emas, to'g'risi.
    await aiInbox.handleWebhook(
      webhook('p2', {
        text: '935221776 emas, 935221777',
        at: Date.now() + 1000,
      }),
    );
    let fresh = await ds
      .getRepository(CustomerOrderRequest)
      .findOneOrFail({ where: { id: row.id } });
    expect(fresh.customerPhone).toBe('+998935221777');
    // Operator qo'ng'iroq qildi — AI jim; mijoz yana tuzatdi (qisman).
    await ds
      .getRepository(CustomerOrderRequest)
      .update({ id: row.id }, { firstContactAt: new Date() });
    ask.mockClear();
    await aiInbox.handleWebhook(
      webhook('p3', {
        text: 'uzr adashibman, oxiri 78',
        at: Date.now() + 2000,
      }),
    );
    await runAgent(row.id);
    expect(ask).not.toHaveBeenCalled();
    fresh = await ds
      .getRepository(CustomerOrderRequest)
      .findOneOrFail({ where: { id: row.id } });
    expect(fresh.customerPhone).toBe('+998935221778');
    expect(await ds.getRepository(Customer).count()).toBe(1);
  });

  it('mijoz raqamni tuzatsa — almashtiriladi, ikkinchi odam ochilmaydi', async () => {
    ask.mockResolvedValue(reply('Rahmat! Operatorimiz qo‘ng‘iroq qiladi.'));
    sendText.mockResolvedValueOnce('fix-1').mockResolvedValueOnce('fix-2');
    await aiInbox.handleWebhook(webhook('m1', { text: '+998935221776' }));
    const [row] = await allRequests();
    await runAgent(row.id);
    await aiInbox.handleWebhook(
      webhook('m2', { text: 'Uzur, raqamni xato yozibman: +998935221777' }),
    );
    await runAgent(row.id);
    const fresh = await ds
      .getRepository(CustomerOrderRequest)
      .findOneOrFail({ where: { id: row.id } });
    expect(fresh.customerPhone).toBe('+998935221777');
    expect(await ds.getRepository(Customer).count()).toBe(1);
    // AI'ga haqiqiy raqam beriladi.
    expect(ask.mock.calls[1][0].facts.customerPhone).toBe('+998935221777');
  });

  it('AI suhbatni eslaydi: tarix yozishmadan, qayta salomlashmaydi', async () => {
    ask.mockResolvedValue(reply('Nechta gilam?'));
    sendText.mockResolvedValueOnce('mem-1').mockResolvedValueOnce('mem-2');
    await aiInbox.handleWebhook(
      webhook('m1', { text: 'Gilam yuvdirmoqchiman, 3x4' }),
    );
    const [row] = await allRequests();
    await runAgent(row.id);
    expect(ask.mock.calls[0][0].facts.continuing).toBe(false);
    // AI javobidan ANIQ keyin: bir millisekundga tushsa tartib tasodifiy
    // bo'lib, ikki mijoz xabari bitta bo'lib ko'rinardi (test beqaror edi).
    await aiInbox.handleWebhook(
      webhook('m2', { text: 'Assalom alaykum', at: Date.now() + 1000 }),
    );
    await runAgent(row.id);
    const second = ask.mock.calls[1][0];
    expect(second.facts.continuing).toBe(true);
    expect(second.history).toEqual([
      { role: 'user', text: 'Gilam yuvdirmoqchiman, 3x4' },
      { role: 'assistant', text: 'Nechta gilam?' },
    ]);
    expect(second.customerText).toContain('3x4');
  });
});
