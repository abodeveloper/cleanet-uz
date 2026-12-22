import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';

/**
 * «A · B» ajratgichi ekranda yo'q (egasi, 2026-12-22 va 2026-12-23). O'rniga —
 * `@/modules/text/join-text` yoki alohida element. Istisno faqat ma'lumot formati.
 */
const SRC = join(__dirname, '..');

/** Nuqta MA'LUMOT bo'lgan joylar: ekranga chiqishdan oldin bo'linadi. */
const DATA = [
  'modules/text/join-text.ts', // `savedNote`
  'modules/notifications/lib/render-notification.ts', // `notif.*` qatorlari
  'modules/customers/address-details.ts', // saqlangan manzil
  'components/orders/address/OrderAddressBlock.tsx',
  'pages/CreateOrderPage.tsx',
];
/** Mijoz kabineti va boti alohida ishda ko'riladi (shu testdan ham o'sha ishda chiqadi). */
const CUSTOMER = ['pages/customer-app/', 'components/settings/CustomerBotWelcomeCard.tsx'];
const KEYS = /^(notif|customerApp)\./;

const parse = (file: string) =>
  ts.createSourceFile(file, readFileSync(join(SRC, file), 'utf8'), ts.ScriptTarget.Latest, true);

const isText = (n: ts.Node): n is ts.LiteralLikeNode =>
  ts.isStringLiteralLike(n) ||
  ts.isJsxText(n) ||
  ts.isTemplateHead(n) ||
  ts.isTemplateMiddle(n) ||
  ts.isTemplateTail(n);

describe('« · » ajratgichi', () => {
  it.each(['uz-latn', 'uz-cyrl', 'ru', 'en'])('%s matnlarida yo‘q', (locale) => {
    const hits: string[] = [];
    const walk = (n: ts.Node, path: string[]) => {
      if (ts.isPropertyAssignment(n)) {
        const name = ts.isIdentifier(n.name) || ts.isStringLiteralLike(n.name) ? n.name.text : '';
        walk(n.initializer, [...path, name]);
      } else if (ts.isStringLiteralLike(n) && n.text.includes('·') && !KEYS.test(path.join('.'))) {
        hits.push(`${path.join('.')}: ${n.text}`);
      } else ts.forEachChild(n, (c) => walk(c, path));
    };
    walk(parse(`i18n/locales/${locale}.ts`), []);
    expect(hits).toEqual([]);
  });

  it('sahifa kodida yo‘q (izohlar hisobga olinmaydi)', () => {
    const skip = [...DATA, ...CUSTOMER, 'i18n/locales/'];
    const hits = readdirSync(SRC, { recursive: true, encoding: 'utf8' })
      .filter((f) => /\.tsx?$/.test(f) && !/\.spec\.tsx?$/.test(f) && !skip.some((s) => f.startsWith(s)))
      .filter((f) => /·|&middot;|\\u00b7/i.test(readFileSync(join(SRC, f), 'utf8')))
      .flatMap((f) => {
        const found: string[] = [];
        const walk = (n: ts.Node) => {
          if (isText(n) && /·|&middot;/.test(n.text)) found.push(`${f}: ${n.text.trim()}`);
          ts.forEachChild(n, walk);
        };
        walk(parse(f));
        return found;
      });
    expect(hits).toEqual([]);
  });
});
