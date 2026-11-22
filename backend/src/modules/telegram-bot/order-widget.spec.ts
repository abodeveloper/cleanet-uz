import { deflateSync } from 'node:zlib';
import { webhookNeedsUpdate } from './telegram-api.service';
import { ORDER_WIDGET_HTML, ORDER_WIDGET_QUERY_RE } from './order-widget';

describe('buyurtma widget kartasi (Bot API 10.4 chegaralari)', () => {
  it('HTML 32 KB dan, siqilgani 4 KB dan kichik', () => {
    const raw = Buffer.from(ORDER_WIDGET_HTML, 'utf8');
    expect(raw.length).toBeLessThanOrEqual(32_768);
    expect(deflateSync(raw, { level: 9 }).length).toBeLessThanOrEqual(4_096);
    expect(ORDER_WIDGET_HTML.includes('\0')).toBe(false);
  });

  it('eng uzun ruscha ma`lumot 1024 baytga sig`adi', () => {
    const worst = {
      v: 1,
      h: '№ 123456789 · 99 шт.',
      s: 'Готов к выдаче — можно забрать',
      g: 'ddcttt',
      l: 'Водитель в пути — 30 ноября, воскресенье, 23:59',
      al: 'К оплате',
      a: '99 999 999 сум',
      r: 'Обновить',
    };
    expect(Buffer.byteLength(JSON.stringify(worst), 'utf8')).toBeLessThanOrEqual(1024);
  });

  it('widget so`rovi faqat raqam va tur, 64 baytdan kichik', () => {
    expect(ORDER_WIDGET_QUERY_RE.exec('s:151:auto')?.[1]).toBe('151');
    expect(ORDER_WIDGET_QUERY_RE.test('s:151:tap')).toBe(true);
    expect(ORDER_WIDGET_QUERY_RE.test('s:abc:tap')).toBe(false);
    expect(ORDER_WIDGET_QUERY_RE.test("s:1;DROP:tap")).toBe(false);
  });

  it('webhook widget_query siz bo`lsa qayta ulanadi', () => {
    const url = 'https://x/telegram/webhook/company/1';
    expect(webhookNeedsUpdate({ url, allowed_updates: ['message', 'callback_query'] }, url)).toBe(true);
    expect(webhookNeedsUpdate({ url }, url)).toBe(true);
    expect(
      webhookNeedsUpdate(
        { url, allowed_updates: ['message', 'edited_message', 'callback_query', 'widget_query'] },
        url,
      ),
    ).toBe(false);
    expect(webhookNeedsUpdate({ url: 'https://old' }, url)).toBe(true);
  });
});
