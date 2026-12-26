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
function harness(
  promo: {
    bonus?: Record<string, unknown> | null;
    codes?: Record<string, Record<string, unknown>>;
  } = {},
) {
  let nextId = 100;
  const live = new Set<number>();
  const log: string[] = [];
  /** Har panel matni va tugmalari (oxirgisi — hozir ko'ringani). */
  const panels: { text: string; markup: unknown }[] = [];
  let maxLive = 0;
  const track = () => (maxLive = Math.max(maxLive, live.size));
  const api = {
    inlineKeyboard: (rows: unknown[]) => ({ inline_keyboard: rows }),
    sendMessageId: jest.fn(
      async (_c: string, text: string, markup: unknown) => {
        panels.push({ text, markup });
        const id = ++nextId;
        live.add(id);
        track();
        log.push(`send#${id}`);
        return id;
      },
    ),
    editMessageTextOk: jest.fn(
      async (_c: string, id: number, text: string, markup: unknown) => {
        panels.push({ text, markup });
        log.push(`edit#${id}`);
        return live.has(id);
      },
    ),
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
  const promotions = {
    channelBonusFor: async () => promo.bonus ?? null,
    checkCodeForCustomer: async (_m: unknown, i: { code: string }) => {
      const hit = promo.codes?.[i.code];
      return hit
        ? { ok: true, promotion: hit }
        : { ok: false, reason: 'not_found' };
    },
  };
  const flow = new TelegramCustomerFlowService(
    api as never,
    sessions as never,
    requests as never,
    {} as never,
    {} as never,
    {} as never,
    {} as never,
    { named: async () => [] } as never, // saqlangan manzillar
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
    promotions as never,
    { customerChannels: async () => ({ serve: true, newWork: true }) } as never,
    { has: async () => true, withPlan: async (_c: string, s: unknown) => s, assert: async () => undefined } as never,
  );
  return { flow, api, live, log, panels, requests, maxLive: () => maxLive };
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

describe('buyurtma oqimi — promokod va kanal bonusi', () => {
  const state = async (h: ReturnType<typeof harness>) =>
    await (
      h.flow as never as {
        sessions: {
          get(
            c: string,
          ): Promise<{ state: string; payload: Record<string, unknown> }>;
        };
      }
    ).sessions.get('ch');

  /** Tasdiq kartasigacha (ixtiyoriy qadamlarsiz). */
  async function toConfirm(h: ReturnType<typeof harness>) {
    await h.flow.startOrder('ch', {
      companyId: 'co',
      customer: customer as never,
      keyboard: {},
    });
    await h.flow.handleOrderCallback('ch', 'ord:m:workshop', 101, kb);
    await h.flow.handleOrderCallback('ch', 'ord:sn', 101, kb);
    let s = await state(h);
    await h.flow.handleMessage(
      'ch',
      { location: { latitude: 41.3, longitude: 69.2 } } as never,
      s.state,
      s.payload,
    );
    s = await state(h);
    await h.flow.handleOrderCallback(
      'ch',
      'ord:w:agree',
      s.payload.panelId as number,
      kb,
    );
    s = await state(h);
    await h.flow.handleMessage(
      'ch',
      { text: 'izoh' } as never,
      s.state,
      s.payload,
    );
    return state(h);
  }
  const buttons = (markup: unknown) =>
    (
      markup as { inline_keyboard: { callback_data: string }[][] }
    ).inline_keyboard
      .flat()
      .map((b) => b.callback_data);

  it('kod majburiy emas: kartada tugma, yuborishda kod yo‘q', async () => {
    const h = harness();
    await withBotLocale('uz', async () => {
      const s = await toConfirm(h);
      expect(s.state).toBe('ord_confirm');
      expect(buttons(h.panels.at(-1)!.markup)).toContain('ord:p');
      await h.flow.handleOrderCallback(
        'ch',
        'ord:ok',
        s.payload.panelId as number,
        kb,
      );
    });
    expect(h.requests.submit).toHaveBeenCalledWith(
      expect.objectContaining({ promoCode: null }),
    );
  });

  it('yaroqsiz kod o‘sha panelda aytiladi; yaroqlisi kartaga tushadi va yuboriladi', async () => {
    const h = harness({
      bonus: { rewardType: 'amount', rewardValue: '20000', maxDiscount: null },
      codes: {
        BAHOR20: {
          rewardType: 'percent',
          rewardValue: '20',
          maxDiscount: '100000',
        },
      },
    });
    await withBotLocale('uz', async () => {
      let s = await toConfirm(h);
      expect(h.panels.at(-1)!.text).toContain('20 000 so‘m chegirma');
      await h.flow.handleOrderCallback(
        'ch',
        'ord:p',
        s.payload.panelId as number,
        kb,
      );
      s = await state(h);
      expect(s.state).toBe('ord_promo');
      await h.flow.handleMessage(
        'ch',
        { text: 'yoq' } as never,
        s.state,
        s.payload,
      );
      expect(h.panels.at(-1)!.text).toContain('Bunday promokod topilmadi');
      s = await state(h);
      await h.flow.handleMessage(
        'ch',
        { text: ' bahor20 ' } as never,
        s.state,
        s.payload,
      );
      s = await state(h);
      expect(s.state).toBe('ord_confirm');
      const card = h.panels.at(-1)!;
      expect(card.text).toContain(
        'BAHOR20 — 20% chegirma (ko‘pi bilan 100 000 so‘m)',
      );
      expect(card.text).toContain('foydalirog‘i qo‘llanadi');
      expect(buttons(card.markup)).toContain('ord:pr');
      await h.flow.handleOrderCallback(
        'ch',
        'ord:ok',
        s.payload.panelId as number,
        kb,
      );
    });
    expect(h.requests.submit).toHaveBeenCalledWith(
      expect.objectContaining({ promoCode: 'BAHOR20' }),
    );
    expect(h.maxLive()).toBe(1);
  });

  it('«Kodni olib tashlash» kodni qoralamadan oladi', async () => {
    const h = harness({
      codes: {
        K100: { rewardType: 'amount', rewardValue: '5000', maxDiscount: null },
      },
    });
    await withBotLocale('uz', async () => {
      let s = await toConfirm(h);
      await h.flow.handleOrderCallback(
        'ch',
        'ord:p',
        s.payload.panelId as number,
        kb,
      );
      s = await state(h);
      await h.flow.handleMessage(
        'ch',
        { text: 'k100' } as never,
        s.state,
        s.payload,
      );
      s = await state(h);
      await h.flow.handleOrderCallback(
        'ch',
        'ord:pr',
        s.payload.panelId as number,
        kb,
      );
      s = await state(h);
      expect(s.payload.promoCode).toBeNull();
      expect(h.panels.at(-1)!.text).not.toContain('K100');
    });
  });
});
