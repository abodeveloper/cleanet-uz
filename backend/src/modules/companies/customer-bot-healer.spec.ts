import { readFileSync } from 'fs';
import { join } from 'path';
import {
  customerBotProfile,
  DEV_WEBHOOK_HOST,
} from './company-telegram.util';

/**
 * Guard: deploy'dan keyin korxona boti O'ZI tuzaladi, lokal muhit esa
 * ishlayotgan serverning botini o'ziga ko'chirmaydi.
 *
 * Tarixi: lokal bazada production botining tokeni bor edi. Lokalda
 * «Botni saqlash» webhook'ni ngrok'ga ko'chirdi, serverdagi bot eski holatda
 * qoldi va faqat serverda qayta saqlash tuzatdi. Deploy esa botga faqat
 * buyruqlar menyusini yozardi — webhook'ni tekshirmasdi.
 */
const read = (f: string) => readFileSync(join(__dirname, f), 'utf8');

describe('korxona boti — o‘z-o‘zini tuzatish', () => {
  it('healer faqat production’da ishlaydi', () => {
    expect(read('customer-bot-healer.ts')).toMatch(
      /onApplicationBootstrap\(\)[\s\S]*?if \(process\.env\.NODE_ENV !== 'production'\) return;/,
    );
  });

  it('healer webhook’ni tekshiradi va farq bo‘lsa qayta ulaydi', () => {
    const src = read('companies.service.ts');
    const heal = src.slice(src.indexOf('async healCustomerBots('));
    expect(heal).toMatch(/getWebhookInfo\(token\)[\s\S]*?info\.url !== url[\s\S]*?setWebhook\(/);
    // Nom faqat farq bo'lsa yoziladi — setMyName qattiq cheklangan.
    expect(heal).toMatch(/getMyProfileText\(\s*field,\s*token,\s*lang,?\s*\)[\s\S]*?current !== expected/);
  });

  it('saqlash va tekshiruv profilni BITTA funksiyadan oladi', () => {
    const src = read('companies.service.ts');
    // Saqlash, tekshiruv va «o'zgardimi» solishtiruvi — hammasi shu funksiyadan.
    expect(src.match(/customerBotProfile\(company\)/g)?.length).toBeGreaterThanOrEqual(2);
    expect(src).not.toContain('mijozlari uchun rasmiy yordamchi bot');
  });

  it('lokal saqlash boshqa serverdagi webhook’ni ko‘chirmaydi', () => {
    const src = read('companies.service.ts');
    expect(src).toMatch(
      /else if \(await this\.webhookOwnedElsewhere\(token, url\)\)[\s\S]*?else \{\s*const webhook = await this\.telegramApi\.setWebhook/,
    );
    expect(src).toMatch(
      /webhookOwnedElsewhere[\s\S]*?if \(process\.env\.NODE_ENV === 'production'\) return false;/,
    );
  });

  it('botni uzish yozilgan tavsifni o‘chirmaydi', () => {
    const src = read('companies.service.ts');
    expect(src).not.toMatch(/telegramBotDescription = null/);
  });

  it('«Qayta ulash» va saqlash webhook’ni bitta joydan yozadi', () => {
    const src = read('companies.service.ts');
    const reconnect = src.slice(
      src.indexOf('async reconnectMyBot('),
      src.indexOf('private async linkCompanyWebhook('),
    );
    expect(reconnect).toContain('this.linkCompanyWebhook(');
    // Qayta ulash mijozlarni botdan uzmaydi.
    expect(reconnect).not.toContain('clearCustomerTelegramLinks');
  });

  it('vaqtinchalik manzillar ajratiladi', () => {
    for (const h of [
      'localhost',
      '127.0.0.1',
      'abc.ngrok-free.dev',
      'x.ngrok.io',
      'foo.trycloudflare.com',
      'api.cleanet.test',
    ]) {
      expect(DEV_WEBHOOK_HOST.test(h)).toBe(true);
    }
    for (const h of ['api.cleanet.uz', 'example.com']) {
      expect(DEV_WEBHOOK_HOST.test(h)).toBe(false);
    }
  });

  it('profil: maxsus tavsif bo‘lmasa standart matn, chegaralar ichida', () => {
    const p = customerBotProfile({
      name: 'Toza Gilam',
      phone: '+998901112233',
      customerPhone: null,
      address: 'Chilonzor',
      telegramBotDescription: null,
    });
    expect(p.name).toBe('Toza Gilam');
    expect(p.description).toContain('Tel: +998901112233');
    expect(p.description).toContain('Buyurtma berish');
    expect(p.shortDescription).toBe('Toza Gilam — mijoz boti');
    const custom = customerBotProfile({
      name: 'X',
      phone: null,
      customerPhone: null,
      address: null,
      telegramBotDescription: 'a'.repeat(600),
    });
    expect(custom.description.length).toBe(512);
    expect(custom.shortDescription.length).toBe(120);
  });
});
