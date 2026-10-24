import { NOTIFICATION_MESSAGE_KEYS } from '../../notifications/notification-messages';
import { topicForType } from '../../notifications/notification-topics';
import { watchLevelForType } from '../../notifications/notification-levels';
import { notificationEmoji } from '../../notifications/notification-emoji';
import { parseWatchRequest, ACTION_QUESTION } from './assistant-actions';
import { AssistantWatchService } from './assistant-watch.service';

/**
 * Buyurtma kuzatuvi: «#151 30 daqiqa shu holatda tursa xabar ber» va
 * «#151 holati o'zgarsa xabar ber».
 */
describe('AI yordamchi — buyurtma kuzatuvi', () => {
  it('so‘rovdan tur va muddat; chegaradan tashqarisi aytiladi', () => {
    // Foydalanuvchining haqiqiy savoli.
    expect(
      parseWatchRequest(
        'Shu 151 buyurtma yana joyida 1 daqiqa tursa menga xabar ber',
      ),
    ).toEqual({
      kind: 'stays',
      minutes: 5,
      requested: 1,
    });
    expect(parseWatchRequest('#151 2 soat tursa xabar ber')).toEqual({
      kind: 'stays',
      minutes: 120,
    });
    expect(parseWatchRequest('#151 yarim soat tursa ogohlantir')).toEqual({
      kind: 'stays',
      minutes: 30,
    });
    expect(parseWatchRequest('#151 tursa xabar ber')).toEqual({
      kind: 'stays',
      minutes: 30,
    });
    expect(parseWatchRequest('#151 holati o‘zgarsa xabar ber').kind).toBe(
      'changes',
    );
    // «o'tsa» — vaqt haqida, holat o'zgarishi emas.
    expect(
      parseWatchRequest('#151 30 daqiqa o‘tsa ham shu holatda bo‘lsa xabar ber')
        .kind,
    ).toBe('stays');
  });

  it('kuzatuv so‘rovi amal deb tanilad', () => {
    expect(
      ACTION_QUESTION.test(
        'shu 151 buyurtma yana 1 daqiqa tursa menga xabar ber',
      ),
    ).toBe(true);
    expect(ACTION_QUESTION.test('#151 holati o‘zgarsa ogohlantir')).toBe(true);
  });

  it('bildirishnoma tizimiga ulangan; shaxsiy daraja bilan FILTRLANMAYDI (o‘z iltimosi)', () => {
    expect(topicForType('assistant_watch')).toBe('assistant_watch');
    expect(NOTIFICATION_MESSAGE_KEYS).toEqual(
      expect.arrayContaining([
        'assistant_watch_stays',
        'assistant_watch_changed',
      ]),
    );
    expect(watchLevelForType('assistant_watch')).toBeNull();
    expect(notificationEmoji({ type: 'assistant_watch' })).toBe('👀');
  });

  describe('har daqiqalik tekshiruv', () => {
    const notifications = { deliver: jest.fn() };
    const exec = jest.fn();
    const qb = {
      update: () => qb,
      set: () => qb,
      where: () => qb,
      execute: exec,
    };
    const repo = { createQueryBuilder: () => qb };
    const db = { query: jest.fn() };
    const service = new AssistantWatchService(
      db as never,
      repo as never,
      {} as never,
      notifications as never,
    );
    const row = (over: Record<string, unknown>) => ({
      id: 'w1',
      company_id: 'c1',
      user_id: 'u1',
      order_id: 'o1',
      kind: 'stays',
      status_snapshot: 'washing',
      elapsed_min: '30.4',
      order_number: 151,
      status: 'washing',
      ...over,
    });

    beforeEach(() => {
      jest.clearAllMocks();
      exec.mockResolvedValue({ affected: 1 });
    });

    it('vaqti kelib holat o‘zgarmagan — faqat so‘ragan odamga xabar', async () => {
      db.query.mockResolvedValue([row({})]);
      await service.checkDue();
      const [companyId, list] = notifications.deliver.mock.calls[0];
      expect(companyId).toBe('c1');
      expect(list).toHaveLength(1);
      expect(list[0]).toMatchObject({
        recipientId: 'u1',
        type: 'assistant_watch',
        data: {
          minutes: 30,
          msg: 'assistant_watch_stays',
          orderNumber: 151,
          stage: 'washing',
          url: '/orders/o1',
        },
      });
      expect(list[0].watch).toBeUndefined();
    });

    it('holat o‘tib ketgan bo‘lsa — xabar yo‘q', async () => {
      db.query.mockResolvedValue([row({ status: 'washed' })]);
      await service.checkDue();
      expect(notifications.deliver).not.toHaveBeenCalled();
    });

    it('«o‘zgarsa» kuzatuvi — qaysidan qaysiga', async () => {
      db.query.mockResolvedValue([row({ kind: 'changes', status: 'washed' })]);
      await service.checkDue();
      expect(notifications.deliver.mock.calls[0][1][0].data).toMatchObject({
        msg: 'assistant_watch_changed',
        stage: 'washing',
        toStage: 'washed',
      });
    });

    it('boshqa jarayon allaqachon yopgan bo‘lsa — takror xabar yo‘q', async () => {
      db.query.mockResolvedValue([row({})]);
      exec.mockResolvedValue({ affected: 0 });
      await service.checkDue();
      expect(notifications.deliver).not.toHaveBeenCalled();
    });
  });
});
