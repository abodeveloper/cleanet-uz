import { NotificationChannel } from '../../common/enums';
import { NotificationsService } from '../notifications/notifications.service';
import type { RoutedOutbound } from '../notifications/notification.types';
import { familyChatsFor } from './family-chats';
import { FAMILY_SWITCH, familyAddBlock, familyHeading } from './family-rules';

// «Yaqinlarni kuzatish» o'chiq (`FAMILY_SWITCH`) — bu specs kodni qaytarishga
// tayyor holda saqlaydi, shuning uchun bayroqni o'zi yoqadi.
beforeAll(() => {
  FAMILY_SWITCH.enabled = true;
});
afterAll(() => {
  FAMILY_SWITCH.enabled = false;
});


/** Mijoz xabari oila a'zosiga ham boradi — kimning kartasi ekani bilan, tugmasiz. */
type Row = { chat_id: string; owner_name: string; muted?: boolean };
type Copies = { messages: RoutedOutbound[] };

function service(rows: Row[]) {
  const svc = Object.create(NotificationsService.prototype) as Record<string, unknown>;
  svc.repo = { manager: { query: () => Promise.resolve(rows) } };
  svc.logger = { warn: () => undefined };
  return svc as unknown as {
    withFamilyCopies(companyId: string, m: RoutedOutbound): Promise<Copies>;
  };
}
const copiesOf = async (rows: Row[], m: RoutedOutbound) =>
  (await service(rows).withFamilyCopies('co', m)).messages;

const feed = { customerId: 'mom', kind: 'ready', title: { uz: 'Tayyor', ru: 'Готов' } };
const tg = (to: string, meta: Record<string, unknown>): RoutedOutbound => ({
  channel: NotificationChannel.TELEGRAM,
  topic: 'customer_ready',
  to,
  text: 'Matn',
  meta,
});

it('egasida Telegram bor — egasiga va kuzatuvchiga; nusxada tugma va lenta yo‘q', async () => {
  const out = await copiesOf(
    [{ chat_id: '555', owner_name: 'Zuhra Karimova' }],
    tg('111', { audience: 'customer', textRu: 'Текст', replyMarkup: { a: 1 }, feed }),
  );
  expect(out.map((o) => o.to)).toEqual(['111', '555']);
  expect(out[1].text).toBe(`${familyHeading('Zuhra Karimova', 'uz')}\n\nMatn`);
  expect(out[1].meta?.textRu).toBe(`${familyHeading('Zuhra Karimova', 'ru')}\n\nТекст`);
  expect(out[1].meta?.replyMarkup).toBeUndefined();
  expect(out[1].meta?.feed).toBeUndefined();
  expect(out[0].meta?.feed).toBe(feed);
});

it('egasida Telegram yo‘q (`to` bo‘sh) — faqat kuzatuvchilarga, lenta yozuvi birinchisida', async () => {
  const out = await copiesOf(
    [
      { chat_id: '555', owner_name: 'Zuhra' },
      { chat_id: '556', owner_name: 'Zuhra' },
    ],
    tg('', { audience: 'customer', feed }),
  );
  expect(out.map((o) => o.to)).toEqual(['555', '556']);
  expect(out[0].meta?.feed).toBe(feed);
  expect(out[1].meta?.feed).toBeUndefined();
});

it('xabarni o‘chirgan kuzatuvchiga nusxa yo‘q', async () => {
  const r = await service([{ chat_id: '555', owner_name: 'Zuhra', muted: true }]).withFamilyCopies(
    'co',
    tg('', { audience: 'customer', feed }),
  );
  expect(r.messages).toHaveLength(0);
});

it('xodim xabari, SMS, kuzatuvchining o‘z chati va egasiga «kuzatadi» xabari — nusxa yo‘q', async () => {
  const rows = [{ chat_id: '555', owner_name: 'Zuhra' }];
  expect(await copiesOf(rows, tg('1', { feed }))).toHaveLength(1);
  const sms = { ...tg('+998', { audience: 'customer', feed }), channel: NotificationChannel.SMS };
  expect(await copiesOf(rows, sms)).toHaveLength(1);
  expect((await copiesOf(rows, tg('555', { audience: 'customer', feed }))).map((o) => o.to)).toEqual(['555']);
  const notice = tg('111', { audience: 'customer', familyNotice: true, customerId: 'mom' });
  expect((await copiesOf(rows, notice)).map((o) => o.to)).toEqual(['111']);
});

async function deliverWith(rows: Row[]) {
  const recorded: unknown[] = [];
  const dispatched: unknown[] = [];
  const svc = Object.create(NotificationsService.prototype) as Record<string, unknown>;
  Object.assign(svc, {
    repo: { manager: { query: () => Promise.resolve(rows) } },
    logger: { warn: () => undefined },
    preferences: { forRecipients: () => Promise.resolve(new Map()) },
    settings: { isEnabled: () => Promise.resolve(true) },
    dispatcher: { dispatch: (m: unknown) => Promise.resolve(void dispatched.push(m)) },
    feed: { record: (_c: string, d: unknown) => Promise.resolve(void recorded.push(d)) },
  });
  await (svc as unknown as NotificationsService).deliver(
    'co',
    [],
    [tg('', { audience: 'customer', feed })],
    null,
    'act1',
  );
  return { recorded, dispatched };
}

it('egasida Telegram yo‘q, kuzatuvchi xabarni o‘chirgan — botga yo‘q, «Xabarlar» ga yoziladi', async () => {
  const { recorded, dispatched } = await deliverWith([{ chat_id: '555', owner_name: 'Zuhra', muted: true }]);
  expect(dispatched).toHaveLength(0);
  expect(recorded).toEqual([{ ...feed, dedupeKey: 'act1:card:ready' }]);
});

it('kuzatuvchisiz SMS / brauzer mijozi — botga yo‘q, lekin «Xabarlar» ga yoziladi (2026-12-02)', async () => {
  const { recorded, dispatched } = await deliverWith([]);
  expect(dispatched).toHaveLength(0);
  expect(recorded).toEqual([{ ...feed, dedupeKey: 'act1:card:ready' }]);
});

it('qo‘shish qoidasi', () => {
  expect(familyAddBlock({ memberPhone: null, ownerPhone: '+998901112233', active: [] })).toBe('phone');
  expect(familyAddBlock({ memberPhone: '+998901112233', ownerPhone: '901112233', active: [] })).toBe('own_phone');
  expect(familyAddBlock({ memberPhone: '+998934445566', ownerPhone: null, active: ['934445566'] })).toBe('duplicate');
  expect(familyAddBlock({ memberPhone: '+998934445566', ownerPhone: null, active: ['1', '2', '3', '4', '5'] })).toBe(
    'limit',
  );
  expect(familyAddBlock({ memberPhone: '+998934445566', ownerPhone: null, active: [] })).toBeNull();
});

it('kuzatish o‘chiq — nusxa yo‘q, xabar faqat egasiga (egasi 2026-12-02)', async () => {
  FAMILY_SWITCH.enabled = false;
  try {
    const query = jest.fn();
    expect(await familyChatsFor({ query } as never, 'co', 'mom')).toEqual([]);
    expect(query).not.toHaveBeenCalled();
  } finally {
    FAMILY_SWITCH.enabled = true;
  }
});
