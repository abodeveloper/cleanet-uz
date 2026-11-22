import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  KABINET_CONTACT_TTL_MS,
  consumeKabinetContactIntent,
  markKabinetContactIntent,
} from './kabinet-contact-intent';

describe('Kabinetda raqam ulashish', () => {
  it('belgi bir martalik va muddati bilan', () => {
    markKabinetContactIntent('c1', '42', 1_000);
    expect(consumeKabinetContactIntent('c2', '42', 1_001)).toBe(false);
    expect(consumeKabinetContactIntent('c1', '42', 1_001)).toBe(true);
    expect(consumeKabinetContactIntent('c1', '42', 1_002)).toBe(false);
    markKabinetContactIntent('c1', '42', 1_000);
    expect(consumeKabinetContactIntent('c1', '42', 1_000 + KABINET_CONTACT_TTL_MS)).toBe(false);
  });

  const bot = readFileSync(join(__dirname, 'telegram-customer-bot.service.ts'), 'utf8');

  it('Kabinet kontakti oqim sessiyasidan OLDIN tekshiriladi', () => {
    const intent = bot.indexOf('consumeKabinetContactIntent(this.companyId(), chatId)');
    const flow = bot.indexOf('const flowSession = await this.sessions.get(chatId);');
    expect(intent).toBeGreaterThan(0);
    expect(intent).toBeLessThan(flow);
  });

  it('faqat O`Z raqami, yangi odam so`rov servisi orqali yaratiladi', () => {
    const fn = bot.slice(bot.indexOf('private async linkForKabinet('));
    const body = fn.slice(0, fn.indexOf('private async handleContact('));
    expect(body).toMatch(/contact\.user_id !== message\.from\.id\) return false/);
    expect(body).toMatch(/this\.requests\.registerFromKabinet\(/);
    expect(body).not.toMatch(/customerRepo\.(save|create|insert)/);
  });

  it('Kabinet faqat belgi qo`yadi, bazaga yozmaydi', () => {
    const app = readFileSync(join(__dirname, '../customer-app/customer-app.service.ts'), 'utf8');
    expect(app).toMatch(/if \(opts\.expectContact\) markKabinetContactIntent\(companyId, user\.id\)/);
  });
});
