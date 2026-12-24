import { createHmac } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  OrderFulfillmentMode,
  OrderLifecycleStatus,
  OrderLogisticsMode,
} from '../../common/enums';
import { withBotLocale } from '../telegram-bot/telegram-locale';
import { customerFacingStatus } from '../telegram-bot/telegram-order-format';
import {
  closedOrderStatus,
  customerCourier,
  customerItemKind,
  customerStages,
  customerStageScene,
  overdueDays,
} from './customer-app-view';
import { verifyTelegramInitData } from './telegram-init-data';

const TOKEN = '123456:ABC-test-token';

/** Telegram qanday imzolasa, testda ham shunday. */
function signed(fields: Record<string, string>, token = TOKEN): string {
  const check = Object.entries(fields)
    .map(([k, v]) => `${k}=${v}`)
    .sort()
    .join('\n');
  const secret = createHmac('sha256', 'WebAppData').update(token).digest();
  const hash = createHmac('sha256', secret).update(check).digest('hex');
  return new URLSearchParams({ ...fields, hash }).toString();
}

const now = 1_800_000_000;
const user = JSON.stringify({ id: 555, language_code: 'ru' });

describe('Mini App — mijoz Telegram imzosi bilan taniladi', () => {
  it('to‘g‘ri imzo — foydalanuvchi', () => {
    const data = signed({ auth_date: String(now - 60), user });
    expect(verifyTelegramInitData(data, TOKEN, now)).toEqual({
      id: '555',
      languageCode: 'ru',
    });
  });

  it('boshqa korxona botining imzosi o‘tmaydi', () => {
    const data = signed({ auth_date: String(now), user }, '999:OTHER');
    expect(verifyTelegramInitData(data, TOKEN, now)).toBeNull();
  });

  it('o‘zgartirilgan foydalanuvchi id o‘tmaydi', () => {
    const data = signed({ auth_date: String(now), user }).replace(
      '555',
      '556',
    );
    expect(verifyTelegramInitData(data, TOKEN, now)).toBeNull();
  });

  it('eskirgan havola (24 soatdan ortiq) o‘tmaydi', () => {
    const data = signed({ auth_date: String(now - 25 * 3600), user });
    expect(verifyTelegramInitData(data, TOKEN, now)).toBeNull();
  });
});

describe('Mini App — mijoz bosqichlari', () => {
  const titles = (o: Parameters<typeof customerStages>[0]) =>
    withBotLocale('uz', () => customerStages(o)).map((s) => s.title);

  it('haydovchi olib ketadi va yetkazadi — olti qadam', () => {
    expect(
      titles({
        status: OrderLifecycleStatus.WASHING,
        fulfillmentMode: OrderFulfillmentMode.WORKSHOP,
        pickupMode: OrderLogisticsMode.DRIVER,
        deliveryMode: OrderLogisticsMode.DRIVER,
      }),
    ).toEqual(['Buyurtma ochildi', 'Olib ketildi', 'Yuvilmoqda', 'Tayyor', 'Yo‘lda', 'Topshirildi']);
  });

  it('mijoz o‘zi olib keladi va oladi — mavjud bo‘lmagan qadam yo‘q', () => {
    expect(
      titles({
        status: OrderLifecycleStatus.PACKAGED,
        fulfillmentMode: OrderFulfillmentMode.WORKSHOP,
        pickupMode: OrderLogisticsMode.CUSTOMER,
        deliveryMode: OrderLogisticsMode.CUSTOMER,
      }),
    ).toEqual(['Buyurtma ochildi', 'Yuvishga topshirildi', 'Yuvilmoqda', 'Tayyor', 'Topshirildi']);
  });

  it('gilam hali mijozda — joriy qadam KUTISH, «Buyurtma ochildi» o‘tgan', () => {
    const created = new Date('2026-11-23T01:55:00Z');
    const st = withBotLocale('uz', () =>
      customerStages({ status: 'pending', fulfillmentMode: 'workshop', pickupMode: 'driver', createdAt: created }),
    );
    expect(st[0]).toMatchObject({ title: 'Buyurtma ochildi', state: 'done', at: created });
    expect(st[1]).toMatchObject({ title: 'Olib ketish kutilmoqda', state: 'current', at: null });
    const own = withBotLocale('uz', () =>
      customerStages({ status: 'pending', fulfillmentMode: 'workshop', pickupMode: 'customer' }),
    );
    expect(own[1]).toMatchObject({ title: 'Bizga olib kelishingiz kutilmoqda', state: 'current' });
  });

  it('joyida yuvish — «Buyurtma ochildi» o‘tgan, keyin usta, ish, yakun', () => {
    const t = (status: string) =>
      withBotLocale('uz', () => customerStages({ status, fulfillmentMode: 'on_site' }));
    expect(t('pending').map((s) => s.title)).toEqual([
      'Buyurtma ochildi', 'Yuvuvchi kelishi kutilmoqda', 'Ish bajarilmoqda', 'Yakunlandi',
    ]);
    expect(t('pending')[1].state).toBe('current');
    expect(t('in_transit')[1]).toMatchObject({ title: 'Yuvuvchi yo‘lda', state: 'current' });
    expect(t('washing')[1]).toMatchObject({ title: 'Yuvuvchi keldi', state: 'done' });
    const wash = withBotLocale('uz', () => customerFacingStatus('washing', 'on_site'));
    expect(wash.hint).not.toContain('tsexda');
    const road = withBotLocale('uz', () => customerFacingStatus('in_transit', 'on_site'));
    expect(road.hint).not.toContain('Haydovchi');
  });

  it('bosqich rasmi — holat, olib ketish turi va gilam mashinadami', () => {
    const w = (status: string, extra: Record<string, unknown> = {}) =>
      customerStageScene({ status, fulfillmentMode: 'workshop', pickupMode: 'driver', ...extra });
    expect(w('pending')).toBe('pickupWait');
    expect(w('pending', { pickupMode: 'customer' })).toBe('dropOffWait');
    expect(w('in_transit')).toBe('driverComing');
    expect(w('in_transit', { pickupInVanAt: new Date() })).toBe('pickedUp');
    expect(w('pending_intake')).toBe('washing');
    expect(w('washing')).toBe('washing');
    expect(w('packaged')).toBe('ready');
    expect(w('in_storage')).toBe('ready');
    expect(w('out_for_delivery')).toBe('delivering');
    expect(w('completed')).toBe('delivered');
    expect(w('cancelled')).toBeNull();
    const o = (status: string) => customerStageScene({ status, fulfillmentMode: 'on_site' });
    expect(o('pending')).toBe('visitWait');
    expect(o('in_transit')).toBe('washerComing');
    expect(o('washing')).toBe('onSiteWorking');
    expect(o('completed')).toBe('onSiteDone');
  });

  it('kutish holati matni — haydovchi olib ketadimi yoki mijoz o‘zi olib keladimi', () => {
    const drv = withBotLocale('uz', () => customerFacingStatus('pending', 'workshop', 'driver'));
    expect(drv.title).toBe('Olib ketish kutilmoqda');
    const own = withBotLocale('uz', () => customerFacingStatus('pending', 'workshop', 'customer'));
    expect(own.hint).toContain('bizga olib keling');
    expect(own.hint).not.toContain('olib ketishadi');
  });

  it('joriy qadam belgilanadi, yopilganda hammasi bajarilgan', () => {
    const open = customerStages({ status: OrderLifecycleStatus.IN_STORAGE });
    expect(open.map((s) => s.state)).toEqual([
      'done', 'done', 'done', 'current', 'todo', 'todo',
    ]);
    const done = customerStages({ status: OrderLifecycleStatus.COMPLETED });
    expect(done.every((s) => s.state === 'done')).toBe(true);
    expect(customerStages({ status: OrderLifecycleStatus.CANCELLED })).toEqual([]);
  });
});

describe('Mini App — faqat o‘z ma’lumoti', () => {
  const service = readFileSync(join(__dirname, 'customer-app.service.ts'), 'utf8');
  const controller = readFileSync(join(__dirname, 'customer-app.controller.ts'), 'utf8');

  it('kirish yo‘llaridan boshqa HAR endpoint tokenni tekshiradi; mehmonga faqat OCHIQ beshtasi', () => {
    const routes = controller.match(/@(Get|Post|Patch|Put|Delete)\(/g) ?? [];
    const resolves = controller.match(/await this\.app\.resolve\(auth(, \{ consentFree: true \})?\)/g) ?? [];
    const viewers = controller.match(/await this\.app\.resolveViewer\(auth\)/g) ?? [];
    // Tokensiz — faqat KIRISH: Telegram `session`, brauzer `web` (mehmon
    // tokeni), SMS kod so'rash va tekshirish.
    const open = [...controller.matchAll(/@Post\('(:companyId\/[^']+)'\)/g)].map((m) => m[1]).sort();
    expect(open).toEqual([
      ':companyId/login/code',
      ':companyId/login/telegram',
      ':companyId/login/telegram/poll',
      ':companyId/login/verify',
      ':companyId/session',
      ':companyId/web',
    ]);
    expect(routes.length).toBeGreaterThan(1);
    expect(resolves.length + viewers.length).toBe(routes.length - open.length);
    // Mehmon (raqamsiz) — bosh ekran, narxlar, til, xarita qidiruvi va nomi.
    // Buyurtma, to'lov, manzil, profil — hech qachon.
    const guestRoutes = [...controller.matchAll(/@(?:Get|Post|Put|Delete)\('([^']*)'\)[\s\S]*?(?=@(?:Get|Post|Put|Delete)\(|$)/g)]
      .filter((m) => m[0].includes('resolveViewer(auth)'))
      .map((m) => m[1])
      .sort();
    // `telegram/link/*` — Telegram'dagi mehmonning boshqa raqam bilan KIRISHI
    // (SMS kod; chat Telegram imzosidan, `telegramGuestOf`).
    // E'lonlar — korxonaning ochiq matni (mehmonning «ko'rdi» si sanalmaydi).
    expect(guestRoutes).toEqual([
      'announcements',
      'announcements/:id',
      'announcements/:id/seen',
      // Maqolalar — ham ochiq matn.
      'articles',
      'articles/:id',
      'articles/:id/seen',
      'catalog',
      'geo/reverse',
      'geo/search',
      'locale',
      'me',
      // «Maxfiylik siyosati» — kirishdan OLDIN o'qiladi (korxona nomi bilan).
      'privacy',
      'telegram/link/code',
      'telegram/link/verify',
    ]);
    expect(service).toContain("GUEST_AUDIENCE = 'customer-app-guest'");
  });

  it('shaxsiy ma’lumot roziligisiz faqat chiqish va rozilik yo‘li ochiq (`consentFree`)', () => {
    const free = [...controller.matchAll(/@(?:Get|Post|Put|Delete)\('([^']*)'\)[\s\S]*?(?=@(?:Get|Post|Put|Delete)\(|$)/g)]
      .filter((m) => m[0].includes('consentFree: true'))
      .map((m) => m[1])
      .sort();
    expect(free).toEqual(['logout', 'profile/privacy', 'telegram/unlink']);
  });

  it('buyurtma so‘rovlari korxona VA mijoz bilan chegaralangan', () => {
    const finds = service.match(/this\.orderRepo\.find(One)?\(\{[\s\S]*?\}\)/g) ?? [];
    expect(finds.length).toBeGreaterThan(0);
    for (const f of finds) {
      expect(f).toContain('companyId: ctx.companyId');
      expect(f).toContain('customerId: ctx.customerId');
    }
  });

  it('ilova bazaga O‘ZI yozmaydi — faqat bot qoidalari orqali', () => {
    // So'rov, to'lov va baho botdagi servislardan o'tadi: ikkinchi qoida
    // paydo bo'lsa bot va ilova bitta amalni ikki xil hal qilardi.
    expect(service).not.toMatch(/Repo\.(save|update|insert|delete|remove)\(/);
    expect(service).toContain('this.requests.submit(');
    expect(service).toContain('this.flow.resolvePayLink(');
    expect(service).toContain('this.rating.rate(');
  });

  it('so‘rovdagi xizmatlar serverdan — mijoz yuborgan nom ishlatilmaydi', () => {
    const fn = service.slice(service.indexOf('async submitRequest('), service.indexOf('async cancelRequest('));
    // Xizmatlar `requestServices` da (so'rov va tahrir uchun BITTA joy) — korxonaning faol xizmatlaridan.
    expect(fn).toContain('this.activeServices(companyId)');
    expect(fn).toContain('this.requestServices(ctx.companyId, input)');
    expect(fn).not.toMatch(/input\.services/);
  });

  it('botdan uzilgan mijozning eski tokeni ishlamaydi', () => {
    const fn = service.slice(service.indexOf('async resolve('), service.indexOf('async overview('));
    expect(fn).toMatch(/telegramChatId: p\.chat/);
  });
});

describe('Mini App — tizim bilan bir xil gapiradi', () => {
  const w = (lang: 'uz' | 'ru', fn: () => unknown) => withBotLocale(lang, fn);
  const driver = { fullName: 'Bekzod Ergashev', phone: '+998901112233' };

  it('haydovchi yo‘lga chiqdi — «Olib ketildi» emas, «Haydovchi yo‘lda»', () => {
    const stages = w('uz', () =>
      customerStages({ status: 'in_transit', fulfillmentMode: 'workshop', pickupInVanAt: null }),
    ) as { title: string; state: string }[];
    expect(stages.find((s) => s.state === 'current')?.title).toBe('Haydovchi yo‘lda');
    const loaded = w('uz', () =>
      customerStages({ status: 'in_transit', fulfillmentMode: 'workshop', pickupInVanAt: new Date() }),
    ) as { title: string; state: string }[];
    expect(loaded.find((s) => s.state === 'current')?.title).toBe('Olib ketildi');
  });

  it('kelayotgan haydovchi ismi va raqami bilan, yetib kelgani ham', () => {
    const base = { status: 'in_transit', fulfillmentMode: 'workshop', driver };
    expect(customerCourier(base)).toEqual({
      kind: 'driver', name: 'Bekzod Ergashev', phone: '+998901112233', state: 'coming',
    });
    expect(customerCourier(base, new Set(['pickup']))?.state).toBe('arrived');
    // Gilam mashinaga olingan — mijozga endi hech kim kelmaydi.
    expect(customerCourier({ ...base, pickupInVanAt: new Date() })).toBeNull();
  });

  it('yetkazishda faqat yo‘lga chiqqanda, tayinlanganda emas', () => {
    const o = { status: 'out_for_delivery', fulfillmentMode: 'workshop', deliveryDriver: driver };
    expect(customerCourier(o)).toBeNull();
    expect(customerCourier({ ...o, deliveryEnRouteAt: new Date() })?.kind).toBe('driver');
    expect(customerCourier({ status: 'pending', fulfillmentMode: 'workshop', driver })).toBeNull();
  });

  it('joyida yuvishda usta', () => {
    expect(
      customerCourier({ status: 'in_transit', fulfillmentMode: 'on_site', onSiteWasher: driver })?.kind,
    ).toBe('master');
  });

  it('ish vaqti bayramni biladi, bugun/ertaga tsex kalendaridan, baho sababi botdagidek', () => {
    const service = readFileSync(join(__dirname, 'customer-app.service.ts'), 'utf8');
    expect(service).not.toContain('isWithinCustomerHours');
    expect(service).toContain('this.flow.scheduleFor(');
    expect(service).toContain('canToday: schedule.canToday');
    expect(service).toContain('this.rating.setReason(');
  });

  it('shikoyat va «qaysi buyumda» — botdagi yo‘l, buyum faqat shu buyurtmaniki', () => {
    const service = readFileSync(join(__dirname, 'customer-app.service.ts'), 'utf8');
    const complain = service.slice(service.indexOf('async complain('));
    expect(complain).toContain('this.rating.startComplaint(');
    expect(complain).toContain('ownItemIds(order, itemIds)');
    expect(service).toContain('this.rating.setItems(');
    // Bo'sh shikoyat bahoni bekorga 1 ga tushirmasin.
    expect(complain).toContain("if (!reason && !text) throw new BadRequestException");
    // Buyum tanlovi uchun id faqat detail javobida.
    expect(service).toContain('id: i.id, ...customerItemView(order, i)');
  });
});

describe('Mini App — kabinet ko‘rinishi va xavfsizlik', () => {
  it('sozlama: rang faqat qat‘iy hex, logotip turi ro‘yxatdan, matn chegaralangan', () => {
    const { sanitizeCustomerBotSettings } = jest.requireActual('../../common/settings/customer-bot');
    const c = sanitizeCustomerBotSettings({
      cabinet: { logo: 'x', color: 'red; background:url(x)', slogan: { uz: 'a'.repeat(200) } },
    }).cabinet;
    expect(c.logo).toBe('auto');
    expect(c.color).toBeNull();
    expect(c.slogan.uz).toHaveLength(80);
    expect(sanitizeCustomerBotSettings({ cabinet: { color: '#0B72B9' } }).cabinet.color).toBe('#0b72b9');
  });

  it('«Biz haqimizda»: qatorlar saqlanadi, bo‘shi tashlanadi, chegaralangan', () => {
    const { sanitizeCustomerBotSettings } = jest.requireActual('../../common/settings/customer-bot');
    const about = (uz: unknown) => sanitizeCustomerBotSettings({ cabinet: { about: { uz } } }).cabinet.about;
    expect(about('  2015 yildan   beri \r\n\n\nGilam va parda ')).toEqual({ uz: '2015 yildan beri\nGilam va parda', ru: null });
    expect(about('   ').uz).toBeNull();
    expect(about(42).uz).toBeNull();
    expect(about(Array.from({ length: 20 }, (_, i) => `q${i}`).join('\n')).uz?.split('\n')).toHaveLength(8);
    expect(about('a'.repeat(2000)).uz).toHaveLength(700);
    expect(sanitizeCustomerBotSettings({}).cabinet.about).toEqual({ uz: null, ru: null });
  });

  it('«Biz haqimizda»: buyurtmalar soni mehmonga aniq ketmaydi — pastga yaxlitlanadi', () => {
    const { roundDownOrders } = jest.requireActual('./customer-app.service');
    expect(roundDownOrders(145)).toBe(140);
    expect(roundDownOrders(1287)).toBe(1200);
    expect(roundDownOrders(12_870)).toBe(12_000);
  });

  it('kabinetni bilmaydigan eski forma saqlasa — o‘chib ketmaydi', () => {
    const { keepStoredCabinet } = jest.requireActual('../companies/companies.service');
    const stored = { cabinet: { color: '#9b2c3a' } };
    expect(keepStoredCabinet({ ordering: true }, stored)).toEqual({ ordering: true, cabinet: { color: '#9b2c3a' } });
    expect(keepStoredCabinet({ cabinet: { color: null } }, stored)).toEqual({ cabinet: { color: null } });
  });

  it('manzillar: taxminiy nuqta yuborilmaydi, boshqa mijoz ismi va izohi chiqmaydi', () => {
    const service = readFileSync(join(__dirname, 'customer-app.service.ts'), 'utf8');
    expect(service).toContain("pinQuality(customer.locationSource) === 'exact'");
    expect(service).toMatch(/kind: 'previous', address: text, location: null/);
    const summary = service.slice(service.indexOf('private async ratingSummary'));
    expect(summary.slice(0, summary.indexOf('\n  }\n'))).not.toMatch(/comment|fullName|customer_name/);
  });

  it('to‘lovlar va til — korxona + mijoz bilan chegaralangan, til bot yo‘lidan', () => {
    const service = readFileSync(join(__dirname, 'customer-app.service.ts'), 'utf8');
    const pay = service.slice(service.indexOf('async payments('), service.indexOf('async setLocale('));
    expect(pay).toContain("o.customer_id = :cust");
    expect(pay).toContain("p.company_id = :cid");
    expect(service).toContain('this.flow.saveLocale(ctx.chatId, baseLocaleOf(locale), locale)');
  });
});

describe('Mini App — rasm va vaqt rost bo‘lsin', () => {
  it('ko‘rpa buyurtmasiga gilam chizilmaydi, gilam bo‘lsa — gilam', () => {
    expect(customerItemKind([{ serviceName: 'Ko‘rpa yuvish' }])).toBe('quilt');
    expect(customerItemKind([{ serviceName: 'Parda yuvish' }, { serviceName: 'Parda yuvish' }])).toBe('curtain');
    expect(customerItemKind([{ serviceName: 'Ko‘rpa yuvish' }, { serviceName: 'Gilam yuvish' }])).toBe('carpet');
    expect(customerItemKind([{ serviceName: 'Gilam yuvish', terminal: true }, { serviceName: 'Ko‘rpa' }])).toBe('quilt');
    expect(customerItemKind([])).toBeNull();
  });

  it('bosqich vaqti faqat o‘tgan/joriy qadamda va faqat yozilgan bo‘lsa', () => {
    const created = new Date('2026-11-19T04:05:00Z');
    const ready = new Date('2026-11-20T09:00:00Z');
    const st = withBotLocale('uz', () =>
      customerStages({ status: 'washing', fulfillmentMode: 'workshop', createdAt: created, readyAt: ready }),
    ) as { title: string; state: string; at?: Date | null }[];
    expect(st[0].at).toEqual(created);
    // «Tayyor» hali kelmagan — eski (qayta yuvishdan oldingi) vaqt ko‘rsatilmaydi.
    expect(st.find((x) => x.title === 'Tayyor')?.at).toBeNull();
    expect(st.find((x) => x.title === 'Yuvilmoqda')?.at).toBeNull();
  });

  it('yo‘l taxmini — botdagi hisob bilan bitta servis', () => {
    const service = readFileSync(join(__dirname, 'customer-app.service.ts'), 'utf8');
    expect(service).toContain('this.eta.forOrder(');
    expect(service).toContain('formatCustomerEtaValue(');
  });
});

describe('Kabinet: yakunlangan buyurtma va qarz muddati', () => {
  it('muddat Toshkent kuni bo\'yicha: o\'tgan kun soni, bugun/kelajak — null', () => {
    const now = new Date('2026-11-22T10:00:00Z');
    expect(overdueDays(new Date('2026-10-20T00:00:00Z'), now)).toBe(33);
    expect(overdueDays(new Date('2026-11-22T00:00:00Z'), now)).toBeNull();
    expect(overdueDays(new Date('2026-11-25T00:00:00Z'), now)).toBeNull();
    expect(overdueDays(null, now)).toBeNull();
  });

  it('qarz qolsa sarlavha shuni aytadi, «Rahmat» hech qachon yo\'q', () => {
    const owes = withBotLocale('uz', () =>
      closedOrderStatus({ onSite: false, remaining: 260000, due: '20-oktabr', overdue: 33 }),
    );
    expect(owes.title).toBe('Topshirildi — qarz qoldi');
    expect(owes.hint).toContain('muddati o‘tgan');
    expect(owes.hint).toContain('33 kun');
    const paid = withBotLocale('uz', () =>
      closedOrderStatus({ onSite: true, remaining: 0, due: null, overdue: null }),
    );
    expect(paid.title).toBe('Ish yakunlandi');
    for (const t of [owes, paid]) expect(`${t.title} ${t.hint}`).not.toMatch(/Rahmat/);
  });
});
