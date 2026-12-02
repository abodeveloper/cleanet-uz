import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { isFeedDraft, plainText } from './customer-feed.service';

const read = (f: string) => readFileSync(join(__dirname, f), 'utf8');

describe('Kabinet «Xabarlar» lentasi', () => {
  it('Telegram HTML belgilari lentaga tushmaydi', () => {
    expect(plainText('<b>260 000 so‘m</b> &amp; <i>muddat</i>')).toBe(
      '260 000 so‘m & muddat',
    );
  });

  it('lenta yozuvi faqat to‘liq qoralamadan', () => {
    expect(
      isFeedDraft({
        customerId: 'c',
        kind: 'done',
        title: { uz: 'a', ru: 'b' },
      }),
    ).toBe(true);
    expect(isFeedDraft({ kind: 'done' })).toBe(false);
    expect(isFeedDraft(null)).toBe(false);
  });

  it('Telegram rad etsa ham (bot bloklangan) yoziladi — Kabinet o‘z kanali (2026-12-02)', () => {
    const src = read('channels/telegram.channel.ts');
    // Yozuv try/catch'dan KEYIN, `res.ok` shoxida emas.
    expect(src).toMatch(
      /Telegram yuborishda xatolik[\s\S]*?\n    \}\n[\s\S]*?if \(message\.companyId && isFeedDraft\(message\.meta\?\.feed\)\)/,
    );
    expect(src).not.toMatch(/else if \(message\.companyId && isFeedDraft/);
  });

  it('mijozning har Telegram xabarida lenta qoralamasi va turi bor', () => {
    const router = read('notification-router.service.ts');
    expect(router).toContain('feed: {\n            customerId: customer.id,');
    const calls = router.match(/await this\.notifyCustomer\(/g) ?? [];
    const kinds =
      router.match(
        /^\s+kind: '(on_way|arrived|ready|schedule|done|cancelled|refund|paid)',$/gm,
      ) ?? [];
    expect(kinds.length).toBe(calls.length);
  });

  it('navbat qayta ursa ikkinchi qator yozilmaydi (dedupe kalit)', () => {
    expect(read('notifications.service.ts')).toContain(
      'dedupeKey: `${sourceActivityId}:${message.to}:${feed.kind}`',
    );
    expect(read('customer-feed.service.ts')).toContain('.orIgnore()');
  });
});
