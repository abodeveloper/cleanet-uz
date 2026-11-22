import {
  OrderFulfillmentMode,
  OrderLifecycleStatus,
  OrderLogisticsMode,
} from '../../common/enums';
import { cyrillicDeep } from '../../common/utils/uz-cyrillic.util';
import { timeWindowLabel } from '../../common/utils/time-window.util';
import {
  closedReasonText,
  operatorCallText,
  pickupLimitText,
} from '../../common/settings/customer-schedule';
import { formatCustomerEtaValue } from '../notifications/customer-eta';
import {
  customerFacingStatus,
  formatBusinessDate,
  formatBusinessDay,
  formatUnitRate,
} from '../telegram-bot/telegram-order-format';
import { withAppLocale, withBotLocale } from '../telegram-bot/telegram-locale';
import {
  closedOrderStatus,
  courierStatusHint,
  courierStatusTitle,
  customerStages,
  hoursView,
  requestWhenText,
} from './customer-app-view';
import { feedTitleEn } from './customer-app.service';

/**
 * Kabinet inglizchada YARIM tarjima bo'lmasin: server matni inglizchada
 * o'zbekcha bilan bir xil chiqsa — tarjima unutilgan (`L` ning uchinchi
 * argumenti). Bot uz/ru da qoladi.
 */
const uz = <T>(fn: () => T) => withBotLocale('uz', fn);
const en = <T>(fn: () => T) => withAppLocale('en', fn);
const differ = (fn: () => unknown) =>
  expect(JSON.stringify(en(fn))).not.toBe(JSON.stringify(uz(fn)));

describe('Kabinet tillari', () => {
  it.each(Object.values(OrderLifecycleStatus))(
    'holat «%s» inglizchada tarjima qilingan',
    (status) => {
      for (const mode of [
        OrderFulfillmentMode.WORKSHOP,
        OrderFulfillmentMode.ON_SITE,
      ]) {
        differ(() => {
          const v = customerFacingStatus(status, mode);
          return [v.title, v.hint];
        });
      }
    },
  );

  it('bosqichlar, kurer, yopilgan buyurtma, so‘rov vaqti', () => {
    for (const fulfillmentMode of [
      OrderFulfillmentMode.WORKSHOP,
      OrderFulfillmentMode.ON_SITE,
    ]) {
      differ(() =>
        customerStages({
          status: OrderLifecycleStatus.WASHING,
          fulfillmentMode,
          pickupMode: OrderLogisticsMode.DRIVER,
          deliveryMode: OrderLogisticsMode.DRIVER,
        }).map((s) => s.title),
      );
    }
    for (const c of [
      { kind: 'driver', state: 'coming' },
      { kind: 'driver', state: 'arrived' },
      { kind: 'master', state: 'coming' },
    ] as const) {
      differ(() => [
        courierStatusTitle(c as never),
        courierStatusHint(c as never),
      ]);
    }
    differ(() =>
      closedOrderStatus({
        onSite: false,
        remaining: 1000,
        due: 'X',
        overdue: 3,
      }),
    );
    differ(() =>
      closedOrderStatus({
        onSite: false,
        remaining: 0,
        due: null,
        overdue: null,
      }),
    );
    for (const w of ['today', 'tomorrow', 'agree'] as const)
      differ(() => requestWhenText(w));
  });

  it('sana, oraliq, narx birligi, ish vaqti, yo‘l taxmini', () => {
    const d = new Date('2026-10-20T09:00:00Z');
    differ(() => formatBusinessDate(d));
    differ(() => formatBusinessDay(d));
    differ(() => formatUnitRate(15000, 'sq_meter'));
    differ(() =>
      hoursView(
        { days: [1, 2, 3, 4, 5, 6], open: 540, close: 1140 },
        'uz',
        (m) => String(m),
      ),
    );
    expect(
      timeWindowLabel({ at: d, end: null, kind: 'day' } as never, 'en', null),
    ).toContain('any time');
    expect(
      formatCustomerEtaValue({ km: 3.5, minutes: 75, approx: false }, 'en'),
    ).toBe('3.5 km · 1 h 15 min');
  });

  it('jadval matnlari inglizchada', () => {
    const next = {
      offset: 1,
      weekday: 1,
      date: '2026-11-23',
      minute: 540,
    } as never;
    expect(operatorCallText(next, 'en')).toBe(
      'The operator will call tomorrow (Monday) after 09:00.',
    );
    const closed = {
      known: true,
      openNow: false,
      canToday: false,
      canTomorrow: true,
      earliestPickup: next,
      today: {
        offset: 0,
        weekday: 7,
        date: '2026-11-22',
        operatorDay: false,
        workshopDay: false,
        holiday: null,
        phase: 'before',
      },
      tomorrow: {
        offset: 1,
        weekday: 1,
        date: '2026-11-23',
        operatorDay: true,
        workshopDay: true,
        holiday: null,
      },
    } as never;
    expect(closedReasonText(closed, 'en')).toBe('Today (Sunday) is a day off');
    expect(pickupLimitText(closed, 'en')).toContain(
      'Earliest — tomorrow (Monday)',
    );
  });

  it('lenta sarlavhasi inglizchada turdan', () => {
    expect(feedTitleEn('ready', 7)).toBe('Your order № 7 is ready');
  });

  it('kirill — javob matni o‘giriladi, nomlar qoladi', () => {
    const out = cyrillicDeep({
      statusTitle: uz(() => customerFacingStatus('packaged').title),
      name: 'Gilam yuvish',
    });
    expect(out.statusTitle).toBe('Тайёр');
    expect(out.name).toBe('Gilam yuvish');
  });
});
