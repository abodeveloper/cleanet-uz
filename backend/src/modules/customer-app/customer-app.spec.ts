import { createHmac } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  OrderFulfillmentMode,
  OrderLifecycleStatus,
  OrderLogisticsMode,
} from '../../common/enums';
import { withBotLocale } from '../telegram-bot/telegram-locale';
import { customerStages } from './customer-app-view';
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
    ).toEqual(['Qabul qilindi', 'Olib ketildi', 'Yuvilmoqda', 'Tayyor', 'Yo‘lda', 'Topshirildi']);
  });

  it('mijoz o‘zi olib keladi va oladi — mavjud bo‘lmagan qadam yo‘q', () => {
    expect(
      titles({
        status: OrderLifecycleStatus.PACKAGED,
        fulfillmentMode: OrderFulfillmentMode.WORKSHOP,
        pickupMode: OrderLogisticsMode.CUSTOMER,
        deliveryMode: OrderLogisticsMode.CUSTOMER,
      }),
    ).toEqual(['Qabul qilindi', 'Yuvilmoqda', 'Tayyor', 'Topshirildi']);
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

  it('session dan boshqa HAR endpoint mijoz tokenini tekshiradi', () => {
    const routes = controller.match(/@(Get|Post|Patch|Put|Delete)\(/g) ?? [];
    const resolves = controller.match(/await this\.app\.resolve\(auth\)/g) ?? [];
    expect(routes.length).toBeGreaterThan(1);
    expect(resolves.length).toBe(routes.length - 1);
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
    expect(fn).toContain('this.activeServices(ctx.companyId)');
    expect(fn).not.toMatch(/input\.services/);
  });

  it('botdan uzilgan mijozning eski tokeni ishlamaydi', () => {
    const fn = service.slice(service.indexOf('async resolve('), service.indexOf('async overview('));
    expect(fn).toMatch(/telegramChatId: p\.chat/);
  });
});
