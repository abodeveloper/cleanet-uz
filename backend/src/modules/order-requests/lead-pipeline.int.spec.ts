import { join } from 'path';
import { DataSource } from 'typeorm';
import { UserRole } from '../../common/enums';
import { Company } from '../../entities/company.entity';
import { Customer } from '../../entities/customer.entity';
import { CustomerOrderRequest } from '../../entities/customer-order-request.entity';
import { InstagramMessage } from '../../entities/instagram-message.entity';
import { TelegramChatMessage } from '../../entities/telegram-chat-message.entity';
import { NotificationReminder } from '../../entities/notification-reminder.entity';
import { Order } from '../../entities/order.entity';
import { User } from '../../entities/user.entity';
import { leadStage, leadStageSql } from './lead-pipeline';
import { OrderRequestsService } from './order-requests.service';

/**
 * Murojaat holati: SQL ifodasi kod bilan BIR XIL natija beradi; «Olish» birinchisi yutadi; 3 kun harakatsiz lead yopiladi;
 * AI topgan raqam bazadagi boshqa mijozga mos kelsa tasdiq so'raladi.
 */
const DB = {
  host: process.env.DB_HOST ?? '127.0.0.1',
  port: Number(process.env.DB_PORT ?? 5433),
  username: process.env.DB_USERNAME ?? 'postgres',
  password: process.env.DB_PASSWORD ?? 'postgres',
  database: `${process.env.TEST_DB_NAME ?? 'cleanet_erp_test'}_lead_pipeline`,
};
const COMPANY = '77777777-7777-7777-7777-777777777777';

let ds: DataSource;
let service: OrderRequestsService;
const delivered = jest.fn();
let op1: User;
let op2: User;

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

const repo = () => ds.getRepository(CustomerOrderRequest);
const make = (patch: Partial<CustomerOrderRequest>) =>
  repo().save(
    repo().create({
      companyId: COMPANY,
      source: 'telegram',
      status: 'pending',
      services: [],
      preferredWhen: 'agree',
      newCustomer: false,
      ...patch,
    }),
  );
const authOf = (u: User) =>
  ({ userId: u.id, role: u.role, companyId: COMPANY }) as never;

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
  const users = ds.getRepository(User);
  op1 = await users.save(
    users.create({
      companyId: COMPANY,
      fullName: 'Operator Ali',
      phone: '+998933330101',
      passwordHash: 'x',
      role: UserRole.OPERATOR,
    }),
  );
  op2 = await users.save(
    users.create({
      companyId: COMPANY,
      fullName: 'Operator Vali',
      phone: '+998933330102',
      passwordHash: 'x',
      role: UserRole.OPERATOR,
    }),
  );
  service = new OrderRequestsService(
    repo(),
    ds.getRepository(Company),
    ds.getRepository(Order),
    ds.getRepository(Customer),
    users,
    ds.getRepository(NotificationReminder),
    { requireCompanyId: () => COMPANY } as never,
    { deliver: delivered } as never,
    {
      forLead: (_c: string, owner: string | null) =>
        Promise.resolve({ doers: owner ? [owner] : [], watchers: [] }),
    } as never,
  );
});

afterAll(async () => {
  await ds?.destroy();
});

beforeEach(async () => {
  await ds.query('DELETE FROM telegram_chat_messages');
  await ds.query('DELETE FROM instagram_messages');
  await ds.query('DELETE FROM notification_reminders');
  await ds.query('DELETE FROM customer_order_requests');
  await ds.query('DELETE FROM customers');
});

describe('murojaat holati — SQL = kod', () => {
  it('har xil holatlarda bir xil natija', async () => {
    const future = new Date(Date.now() + 3_600_000);
    const fixtures = await Promise.all([
      make({ source: 'instagram' }), // new
      make({ source: 'instagram', customerPhone: '+998901112233' }), // new
      make({ customerPhone: '+998901112234' }), // new (bot)
      make({ source: 'bot_chat', chatId: '555' }), // ai
      make({ customerPhone: '+998901112235', ownerId: op1.id }), // working
      make({ customerPhone: '+998901112236', callbackAt: future }), // later
      make({ status: 'declined' }), // closed
    ]);
    const sql: { id: string; stage: string }[] = await ds.query(
      `SELECT r.id, (${leadStageSql('r')}) AS stage FROM customer_order_requests r`,
    );
    for (const f of fixtures) {
      const row = sql.find((s) => s.id === f.id)!;
      expect(row.stage).toBe(
        leadStage({
          status: f.status,
          callbackAt: f.callbackAt ?? null,
          ownerId: f.ownerId ?? null,
          firstContactAt: f.firstContactAt ?? null,
          source: f.source,
          hasAiReply: false,
        }),
      );
    }
    expect(sql.map((r) => r.stage).sort()).toEqual(
      ['new', 'new', 'new', 'ai', 'working', 'later', 'closed'].sort(),
    );
    const counts = await service.stageCounts(COMPANY, null);
    expect(counts).toMatchObject({
      new: 3,
      ai: 1,
      working: 1,
      later: 1,
      closed: 1,
    });
  });
});

describe('mas’ul va avtomatik yopish', () => {
  it('«Olish» — birinchisi yutadi, operator boshqanikini ololmaydi', async () => {
    const r = await make({ customerPhone: '+998901112240' });
    await service.claimLead(r.id, authOf(op1), false);
    await expect(service.claimLead(r.id, authOf(op2), false)).rejects.toThrow();
    const fresh = await repo().findOneOrFail({ where: { id: r.id } });
    expect(fresh.ownerId).toBe(op1.id);
    const view = await service.findOne(r.id);
    expect(view.stage).toBe('working');
    expect(view.owner).toEqual({
      id: op1.id,
      fullName: 'Operator Ali',
      avatarUrl: null,
    });
  });

  describe('korxona sozlamasi: urinishlar va sabablar', () => {
    const set = (sql: string, v: unknown) =>
      ds.query(`UPDATE companies SET ${sql} = $2 WHERE id = $1`, [
        COMPANY,
        JSON.stringify(v),
      ]);
    afterEach(async () => {
      await set('timing_rules', {});
      await set('lead_decline_reasons', {});
    });

    it('«necha marta qo‘ng‘iroq» — shuncha urinishda yopiladi', async () => {
      await set('timing_rules', { lead_call_attempts: 2 });
      const r = await make({ customerPhone: '+998901112250' });
      const miss = () =>
        service.outcome(r.id, { result: 'no_answer' }, authOf(op1));
      expect(await miss()).toMatchObject({ status: 'pending', attempts: 1 });
      const view = await service.findOne(r.id);
      expect(view.maxAttempts).toBe(2);
      expect(await miss()).toMatchObject({
        status: 'unreachable',
        attempts: 2,
      });
    });

    it('son kamaytirilsa «4/2-urinish» chiqmaydi, keyingisi yopadi', async () => {
      await set('timing_rules', { lead_call_attempts: 2 });
      const r = await make({ customerPhone: '+998901112251', attempts: 3 });
      expect((await service.findOne(r.id)).maxAttempts).toBe(4);
      expect(
        await service.outcome(r.id, { result: 'no_answer' }, authOf(op1)),
      ).toMatchObject({ status: 'unreachable' });
    });

    it('o‘z sababi yoziladi, o‘chirilgani va begona kod — yo‘q', async () => {
      await set('lead_decline_reasons', {
        hidden: ['schedule'],
        own: [{ code: 'own_0000000a', name: 'Hidi yoqmadi' }],
      });
      const r = await make({ customerPhone: '+998901112252' });
      const say = (declineReason: string) =>
        service.outcome(
          r.id,
          { result: 'declined', declineReason },
          authOf(op1),
        );
      await expect(say('schedule')).rejects.toThrow(/o‘chirilgan/);
      await expect(say('own_ffffffff')).rejects.toThrow(/o‘chirilgan/);
      await expect(say('silent')).rejects.toThrow(/o‘chirilgan/);
      expect(await say('own_0000000a')).toMatchObject({ status: 'declined' });
      const row = await repo().findOneOrFail({ where: { id: r.id } });
      expect(row.declineReason).toBe('own_0000000a');
    });
  });

  describe('3 kun jimlik: kim jim qolganiga qarab', () => {
    const ago = (days: number) => new Date(Date.now() - days * 86_400_000);
    const backdate = (ids: string[], days = 5) =>
      ds.query(
        `UPDATE customer_order_requests SET created_at = now() - make_interval(days => $2),
                updated_at = now() - make_interval(days => $2) WHERE id = ANY($1)`,
        [ids, days],
      );
    const say = (
      requestId: string,
      direction: 'in' | 'out',
      days: number,
      over: Record<string, unknown> = {},
    ) =>
      ds.getRepository(TelegramChatMessage).save(
        ds.getRepository(TelegramChatMessage).create({
          companyId: COMPANY,
          chatId: `chat-${requestId}`,
          direction,
          text: 'gilam qancha',
          sentAt: ago(days),
          requestId,
          byAi: direction === 'out',
          ...over,
        }),
      );
    const chat = async (over: Partial<CustomerOrderRequest> = {}) => {
      const r = await make({ source: 'bot_chat', ...over });
      await repo().update(r.id, { chatId: `chat-${r.id}` });
      return r;
    };
    const statusOf = async (id: string) =>
      (await repo().findOneOrFail({ where: { id } })).status;

    it('mijoz jim — yopiladi, sababi alohida; bizdan kutayotgani — yo‘q', async () => {
      const silent = await chat();
      await say(silent.id, 'in', 5);
      await say(silent.id, 'out', 4.9);
      // Mijoz savol berib qolgan, hech kim javob bermagan.
      const waiting = await chat();
      await say(waiting.id, 'out', 5);
      await say(waiting.id, 'in', 4.9);
      // So'rov yuborgan, hech kim qo'ng'iroq qilmagan.
      const request = await make({ customerPhone: '+998901112241' });
      // Qo'ng'iroq qilindi, ko'tarmadi — navbat mijozda.
      const called = await make({
        customerPhone: '+998901112244',
        attempts: 1,
        handledAt: ago(4),
      });
      // Operator gaplashgan, natijasini yozmagan — bu ham «jim qoldi» emas.
      const talked = await make({
        source: 'call',
        customerPhone: '+998901112246',
        firstContactAt: ago(5),
        handledAt: ago(5),
      });
      await backdate([silent.id, waiting.id, request.id, called.id, talked.id]);

      expect(await service.autoCloseStale()).toBe(3);
      const row = await repo().findOneOrFail({ where: { id: silent.id } });
      expect(row).toMatchObject({
        status: 'unreachable',
        declineReason: 'silent',
      });
      for (const id of [called.id, talked.id])
        expect(
          (await repo().findOneOrFail({ where: { id } })).declineReason,
        ).toBeNull();
      expect(await statusOf(waiting.id)).toBe('pending');
      expect(await statusOf(request.id)).toBe('pending');
    });

    it('necha kun kutilishi — korxonaning sozlamasi', async () => {
      const wait = (v: unknown) =>
        ds.query(`UPDATE companies SET timing_rules = $2 WHERE id = $1`, [
          COMPANY,
          JSON.stringify(v == null ? {} : { lead_silent_days: v }),
        ]);
      const r = await chat();
      await say(r.id, 'in', 5);
      await say(r.id, 'out', 4.9);
      await backdate([r.id]);
      try {
        await wait(7);
        expect(await service.autoCloseStale()).toBe(0);
        // Buzuq qiymat butun yopishni to'xtatmaydi — standart 3 kun.
        await wait('besh');
        expect(await service.autoCloseStale()).toBe(1);
        const row = await repo().findOneOrFail({ where: { id: r.id } });
        expect(row.rejectReason).toBe('3 kun jim, avtomatik yopildi');
      } finally {
        await wait(null);
      }
    });

    it('bugun yozishgan mijozning eski murojaati yopilmaydi', async () => {
      const r = await chat();
      await say(r.id, 'in', 0.2);
      await say(r.id, 'out', 0.1);
      await backdate([r.id]);
      expect(await service.autoCloseStale()).toBe(0);
    });

    it('va’da qilingan qo‘ng‘iroq: kelajakda ham, o‘tib ketganda ham yopilmaydi', async () => {
      const later = await make({
        customerPhone: '+998901112242',
        callbackAt: ago(-1),
        handledAt: ago(5),
        firstContactAt: ago(5),
      });
      const missed = await make({
        customerPhone: '+998901112243',
        callbackAt: ago(4),
        handledAt: ago(5),
        firstContactAt: ago(5),
      });
      await backdate([later.id, missed.id]);
      expect(await service.autoCloseStale()).toBe(0);
    });

    it('Instagram: raqamini yozib qo‘ng‘iroq kutayotgan mijoz yopilmaydi', async () => {
      const mk = (igsid: string) =>
        make({
          source: 'instagram',
          instagramAccountId: 'acc',
          instagramSenderId: igsid,
          customerPhone: '+998901112245',
        });
      const gave = await mk('g1');
      const known = await mk('g2');
      const ig = (
        r: CustomerOrderRequest,
        dir: 'in' | 'out',
        text: string,
        d: number,
      ) =>
        ds.getRepository(InstagramMessage).save(
          ds.getRepository(InstagramMessage).create({
            companyId: COMPANY,
            mid: `${r.id}-${dir}`,
            igAccountId: 'acc',
            igsid: r.instagramSenderId!,
            direction: dir,
            text,
            attachments: [],
            sentAt: ago(d),
            requestId: r.id,
            byAi: dir === 'out',
          }),
        );
      await ig(gave, 'in', 'raqamim 90 111 22 45', 5);
      await ig(gave, 'out', 'Operator qo‘ng‘iroq qiladi', 4.9);
      await ig(known, 'in', 'gilam qancha', 5);
      await ig(known, 'out', '1 m² 15 000 so‘m', 4.9);
      await backdate([gave.id, known.id]);
      expect(await service.autoCloseStale()).toBe(1);
      expect(await statusOf(gave.id)).toBe('pending');
      expect(await statusOf(known.id)).toBe('unreachable');
    });

    it('kutayotgan mijoz eslatmasi: mas’ulga bitta xabar, 1 va 3 kunda bir martadan', async () => {
      const noon = new Date();
      noon.setUTCHours(7, 0, 0, 0); // Toshkentda 12:00
      const since = (h: number) => new Date(noon.getTime() - h * 3_600_000);
      const mk = async (hours: number, name: string) => {
        const r = await make({ customerName: name, ownerId: op1.id });
        await ds.query(
          'UPDATE customer_order_requests SET created_at = $2::timestamptz WHERE id = $1',
          [r.id, since(hours)],
        );
      };
      await mk(26, 'Ali');
      await mk(30, 'Vali');
      await mk(5, 'Yangi');
      delivered.mockClear();
      expect(await service.owedReminders(noon)).toBe(1);
      const [, [n]] = delivered.mock.calls[0] as [string, { data: object }[]];
      expect(n).toMatchObject({
        recipientId: op1.id,
        type: 'order_request_owed',
        data: { count: 2, days: 1, names: 'Vali, Ali' },
      });
      expect(await service.owedReminders(noon)).toBe(0);
      const night = new Date(noon.getTime() + 12 * 3_600_000);
      expect(await service.owedReminders(night)).toBe(0);
      const third = new Date(noon.getTime() + 48 * 3_600_000);
      expect(await service.owedReminders(third)).toBe(1);
    });
  });

  it('AI topgan raqam bazadagi mijozga mos — tasdiq so‘raladi; «yo‘q» bog‘lanishni oladi', async () => {
    const person = await ds.getRepository(Customer).save(
      ds.getRepository(Customer).create({
        companyId: COMPANY,
        fullName: 'Eski mijoz',
        phoneNumber: '+998935221776',
      }),
    );
    const r = await make({ source: 'instagram', customerName: 'Abbos' });
    await service.attachPhoneFor(COMPANY, r.id, '+998935221776', {
      checkMatch: true,
    });
    let view = await service.findOne(r.id);
    expect(view.customerMatchCheck).toBe(true);
    expect(view.customer.id).toBe(person.id);
    view = await service.confirmMatch(r.id, false, op1.id);
    expect(view.customerMatchCheck).toBe(false);
    expect(view.customer.id).toBeNull();
    // Mijoz yozgan raqam operatorda qoladi — ichki izohda.
    const notes: { text: string }[] = await ds.query(
      'SELECT text FROM order_request_notes WHERE request_id = $1',
      [r.id],
    );
    expect(notes[0].text).toContain('+998935221776');
  });

  it('raqam tuzatildi (murojaat ochgan buyurtmasiz odam) — aksiya roziligi tozalanadi', async () => {
    const r = await make({
      source: 'instagram',
      customerName: 'Raqam tuzatuvchi',
    });
    const { customerId } = await service.attachPhoneFor(
      COMPANY,
      r.id,
      '+998901234501',
    );
    await ds.getRepository(Customer).update(customerId, {
      promoSmsConsentAt: new Date(),
      promoSmsConsentSource: 'bot',
    });
    const again = await service.attachPhoneFor(COMPANY, r.id, '+998901234502');
    expect(again.customerId).toBe(customerId);
    const c = await ds
      .getRepository(Customer)
      .findOneByOrFail({ id: customerId });
    expect(c.phoneNumber).toBe('+998901234502');
    expect(c.promoSmsConsentAt).toBeNull();
    expect(c.promoSmsConsentSource).toBeNull();
  });
});
