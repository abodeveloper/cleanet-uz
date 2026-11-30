/* eslint-disable @typescript-eslint/require-await -- soxta Telegram va baza asinxron interfeysni takrorlaydi */
import { ServiceFulfillmentScope } from '../../common/enums';
import { TelegramCustomerFlowService } from './telegram-customer-flow.service';
import { withBotLocale } from './telegram-locale';

/**
 * Buyurtma oqimi — BITTA bot xabari («panel»). Ilgari har qadam yangi
 * xabar edi va chatda 7–8 ta xabar to'planardi (foydalanuvchi «premium
 * emas» degan). Endi: tugmali qadam o'sha xabarni JOYIDA tahrirlaydi,
 * mijoz yozgan/joy yuborgan qadamda eski panel o'chib pastda yangisi
 * chiqadi. Test soxta Telegram bilan butun oqimni yurgizadi va chatda bir
 * vaqtda bittadan ortiq bot paneli qolmasligini tekshiradi.
 */
function harness() {
  let nextId = 100;
  const live = new Set<number>();
  const log: string[] = [];
  let maxLive = 0;
  const track = () => (maxLive = Math.max(maxLive, live.size));
  const api = {
    inlineKeyboard: (rows: unknown[]) => ({ inline_keyboard: rows }),
    sendMessageId: jest.fn(async () => {
      const id = ++nextId;
      live.add(id);
      track();
      log.push(`send#${id}`);
      return id;
    }),
    editMessageTextOk: jest.fn(async (_c: string, id: number) => {
      log.push(`edit#${id}`);
      return live.has(id);
    }),
    deleteMessage: jest.fn(async (_c: string, id: number) => {
      live.delete(id);
      log.push(`del#${id}`);
    }),
    sendMessage: jest.fn(async () => {
      log.push('result');
      return true;
    }),
  };
  const store = new Map<string, { state: string; payload: unknown }>();
  const sessions = {
    get: async (chat: string) => store.get(chat) ?? null,
    set: async (chat: string, state: string, payload: unknown) => {
      store.set(chat, { state, payload });
    },
    clear: async (chat: string) => {
      store.delete(chat);
    },
  };
  const requests = {
    isChatBlocked: async () => false,
    pendingRequest: async () => null,
    submit: jest.fn(async () => ({
      ok: true,
      requestId: 'r1',
      customerId: 'c1',
    })),
  };
  const services = [
    {
      id: 's1',
      name: 'Gilam yuvish',
      fulfillmentScope: ServiceFulfillmentScope.WORKSHOP,
    },
    {
      id: 's2',
      name: 'Divan',
      fulfillmentScope: ServiceFulfillmentScope.ON_SITE,
    },
  ];
  const flow = new TelegramCustomerFlowService(
    api as never,
    sessions as never,
    requests as never,
    {} as never,
    {} as never,
    {} as never,
    {} as never,
    { list: async () => [] } as never, // saqlangan manzillar
    { findOne: async () => ({ id: 'co', customerBotSettings: {} }) } as never,
    {
      findOne: async () => ({
        id: 'c1',
        locationLat: '41.3',
        locationLng: '69.2',
      }),
    } as never,
    {} as never,
    { find: async () => services } as never,
    {} as never,
    { count: async () => 0 } as never,
    {} as never,
  );
  return { flow, api, live, log, requests, maxLive: () => maxLive };
}

const customer = {
  id: 'c1',
  companyId: 'co',
  phoneNumber: '+998901234567',
  fullName: 'Ali Valiyev',
  locationLat: '41.3',
  locationLng: '69.2',
};
const kb = async () => ({ keyboard: [] });

describe('buyurtma oqimi — bitta panel', () => {
  it('tugmali qadamlar tahrirlanadi, yozish qadamida eskisi o‘chadi', async () => {
    const h = harness();
    await withBotLocale('uz', async () => {
      await h.flow.startOrder('ch', {
        companyId: 'co',
        customer: customer as never,
        keyboard: {},
      });
      const modePanel = 101;
      // Tur → xizmatlar → belgilash: o'sha xabar.
      await h.flow.handleOrderCallback('ch', 'ord:m:workshop', modePanel, kb);
      await h.flow.handleOrderCallback('ch', 'ord:s:s1', modePanel, kb);
      // Joylashuv — pastki klaviatura kerak: yangi panel, eskisi o'chadi.
      await h.flow.handleOrderCallback('ch', 'ord:sn', modePanel, kb);
      await h.flow.handleMessage(
        'ch',
        { location: { latitude: 41.3, longitude: 69.2 } } as never,
        'ord_location',
        (
          await (
            h.flow as never as {
              sessions: {
                get(c: string): Promise<{ payload: Record<string, unknown> }>;
              };
            }
          ).sessions.get('ch')
        ).payload,
      );
    });
    expect(h.log.slice(0, 4)).toEqual([
      'send#101',
      'edit#101',
      'edit#101',
      'del#101',
    ]);
    expect(h.maxLive()).toBe(1);
  });

  it('butun oqim: oxirida panel yo‘q, natija bitta xabar, panel hech qachon ikkita emas', async () => {
    const h = harness();
    const payload = async () =>
      await (
        h.flow as never as {
          sessions: {
            get(
              c: string,
            ): Promise<{ state: string; payload: Record<string, unknown> }>;
          };
        }
      ).sessions.get('ch');
    await withBotLocale('uz', async () => {
      await h.flow.startOrder('ch', {
        companyId: 'co',
        customer: customer as never,
        keyboard: {},
      });
      await h.flow.handleOrderCallback('ch', 'ord:m:workshop', 101, kb);
      await h.flow.handleOrderCallback('ch', 'ord:sn', 101, kb);
      let s = await payload();
      await h.flow.handleMessage(
        'ch',
        { location: { latitude: 41.3, longitude: 69.2 } } as never,
        s.state,
        s.payload,
      );
      s = await payload();
      const whenPanel = s.payload.panelId as number;
      await h.flow.handleOrderCallback('ch', 'ord:w:tomorrow', whenPanel, kb);
      s = await payload();
      await h.flow.handleMessage(
        'ch',
        { text: '2 ta gilam' } as never,
        s.state,
        s.payload,
      );
      s = await payload();
      expect(s.state).toBe('ord_confirm');
      await h.flow.handleOrderCallback(
        'ch',
        'ord:ok',
        s.payload.panelId as number,
        kb,
      );
    });
    expect(h.requests.submit).toHaveBeenCalledTimes(1);
    expect(h.live.size).toBe(0);
    expect(h.maxLive()).toBe(1);
    expect(h.log.filter((l) => l === 'result')).toHaveLength(1);
  });

  it('«Bekor qilish» panelni o‘chiradi', async () => {
    const h = harness();
    await withBotLocale('uz', async () => {
      await h.flow.startOrder('ch', {
        companyId: 'co',
        customer: customer as never,
        keyboard: {},
      });
      await h.flow.handleOrderCallback('ch', 'ord:x', 101, kb);
    });
    expect(h.live.size).toBe(0);
  });
});
