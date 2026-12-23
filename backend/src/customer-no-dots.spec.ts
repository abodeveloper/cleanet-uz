import { readdirSync, readFileSync } from 'fs';
import { join } from 'path';
import * as ts from 'typescript';

/**
 * Mijoz ko'radigan matnda «A · B» yo'q (egasi, 2026-12-22): bot, Kabinet serveri,
 * Instagram javobi. Xodim bildirishnomasi bu yerda emas — u « · » dan qatorlarga
 * bo'linadi (`NOTIFY_SEP`). Qoida: `docs/agents/ui/text.md`.
 */
const SRC = __dirname;
const FILES = [
  ...['modules/customer-app', 'modules/telegram-bot'].flatMap((dir) =>
    readdirSync(join(SRC, dir))
      .filter((f) => f.endsWith('.ts') && !f.endsWith('.spec.ts'))
      .map((f) => `${dir}/${f}`),
  ),
  'modules/notifications/customer-eta.ts',
  'modules/portfolio/portfolio-images.ts',
  'modules/meta/instagram-ai-rules.ts',
  'common/utils/service-addons.util.ts',
];

/** Nuqta MA'LUMOT yoki xodimga boradigan joylar. */
const ALLOWED = new Set([
  'modules/customer-app/customer-addresses.service.ts', // saqlangan manzil bo'luvchisi
  'modules/telegram-bot/telegram-copy.ts', // `NOTIFY_SEP`
  'modules/telegram-bot/customer-bot-request.service.ts', // operatorga bildirishnoma
  'modules/telegram-bot/telegram-chat.service.ts', // operatorga bildirishnoma
]);
/** Telefonda qolgan eski klaviatura yozuvi (`aliases`). */
const OLD_BUTTONS = ['Til · Язык'];

const isText = (n: ts.Node): n is ts.LiteralLikeNode =>
  ts.isStringLiteralLike(n) ||
  ts.isTemplateHead(n) ||
  ts.isTemplateMiddle(n) ||
  ts.isTemplateTail(n);

it('mijoz matnida « · » ajratgichi yo‘q', () => {
  const hits: string[] = [];
  for (const file of FILES.filter((f) => !ALLOWED.has(f))) {
    const source = readFileSync(join(SRC, file), 'utf8');
    if (!source.includes('·')) continue;
    const walk = (n: ts.Node) => {
      if (isText(n) && n.text.includes('·') && !OLD_BUTTONS.includes(n.text)) {
        hits.push(`${file}: ${n.text.trim()}`);
      }
      ts.forEachChild(n, walk);
    };
    walk(ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true));
  }
  expect(hits).toEqual([]);
});
