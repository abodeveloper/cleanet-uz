import { readFileSync } from 'fs';
import { join } from 'path';

/**
 * Ilova domenining himoya sarlavhalari `deploy/Caddyfile` da. Kabinet Telegram
 * ichida (iframe) ochiladi: umumiy taqiq uni jimgina ishdan chiqarardi.
 */
const caddy = readFileSync(
  join(__dirname, '../../../deploy/Caddyfile'),
  'utf8',
);
const csp = (matcher: string) =>
  caddy.match(
    new RegExp(`header @${matcher} Content-Security-Policy "([^"]+)"`),
  )?.[1] ?? '';

describe('ilova sarlavhalari (Caddyfile)', () => {
  it('xodim ilovasi begona sayt ichida ochilmaydi', () => {
    expect(caddy).toContain('@staff not path /tg/* /c/*');
    expect(csp('staff')).toMatch(/^frame-ancestors 'self';/);
  });

  it('Kabinet Telegram ichida ochiladi', () => {
    expect(caddy).toContain('@kabinet path /tg/* /c/*');
    expect(csp('kabinet')).toContain('https://web.telegram.org');
    expect(caddy).not.toMatch(/^\s*X-Frame-Options/im);
  });
});
