import { OrderActivityType, UserRole } from '../../common/enums';
import type { OrderActivityEvent } from '../../common/events/order-activity.event';
import {
  OPS_STREAM_ROLES,
  OPS_TOPICS_BY_ACTIVITY,
  type OpsStreamTopic,
} from '../../common/events/ops-stream.event';
import { RealtimeStreamService } from '../../common/services/realtime-stream.service';
import { OpsStreamListener } from './ops-stream.listener';

const COMPANY = 'company-1';

function activity(
  activityType: OrderActivityType,
  companyId = COMPANY,
): OrderActivityEvent {
  return { companyId, orderId: 'order-1', activityType };
}

describe('OpsStreamListener', () => {
  let stream: { pushToCompany: jest.Mock };
  let listener: OpsStreamListener;

  beforeEach(() => {
    jest.useFakeTimers();
    stream = { pushToCompany: jest.fn() };
    listener = new OpsStreamListener(
      stream as unknown as RealtimeStreamService,
    );
  });

  afterEach(() => {
    listener.onModuleDestroy();
    jest.useRealTimers();
  });

  it('faoliyatni tegishli doska signaliga aylantiradi', () => {
    listener.handleOrderActivity(activity(OrderActivityType.WASHER_JOINED));
    jest.runOnlyPendingTimers();

    expect(stream.pushToCompany).toHaveBeenCalledWith(COMPANY, {
      kind: 'ops',
      topic: 'workshop',
    });
  });

  it('bitta faoliyat bir nechta doskani yangilashi mumkin', () => {
    listener.handleOrderActivity(
      activity(OrderActivityType.DELIVERY_COMPLETED),
    );
    jest.runOnlyPendingTimers();

    const topics = stream.pushToCompany.mock.calls.map(
      (call) => (call[1] as { topic: OpsStreamTopic }).topic,
    );
    expect(topics.sort()).toEqual(['logistics', 'queues']);
  });

  it('ketma-ket faoliyat bitta signalga yig‘iladi (throttle)', () => {
    for (let i = 0; i < 10; i += 1) {
      listener.handleOrderActivity(
        activity(OrderActivityType.ITEM_STATUS_CHANGED),
      );
    }
    jest.runOnlyPendingTimers();

    const workshopSignals = stream.pushToCompany.mock.calls.filter(
      (call) => (call[1] as { topic: OpsStreamTopic }).topic === 'workshop',
    );
    expect(workshopSignals).toHaveLength(1);
  });

  it('korxonalar bir-birining signalini olmaydi', () => {
    listener.handleOrderActivity(
      activity(OrderActivityType.WASHER_JOINED, 'company-a'),
    );
    listener.handleOrderActivity(
      activity(OrderActivityType.WASHER_JOINED, 'company-b'),
    );
    jest.runOnlyPendingTimers();

    const companies = stream.pushToCompany.mock.calls.map((call) => call[0]);
    expect(companies.sort()).toEqual(['company-a', 'company-b']);
  });

  it('doskaga aloqasi yo‘q faoliyat signal bermaydi', () => {
    listener.handleOrderActivity(activity(OrderActivityType.DEBT_REPAID));
    jest.runOnlyPendingTimers();

    expect(stream.pushToCompany).not.toHaveBeenCalled();
  });
});

describe('operatsiya signali xaritasi', () => {
  it('har bir faoliyat turi tasniflangan (drift-guard)', () => {
    const missing = Object.values(OrderActivityType).filter(
      (type) => !(type in OPS_TOPICS_BY_ACTIVITY),
    );
    expect(missing).toEqual([]);
  });

  it('faqat mavjud topiclar ishlatiladi', () => {
    const allowed: OpsStreamTopic[] = ['workshop', 'logistics', 'queues'];
    const unknown = Object.values(OPS_TOPICS_BY_ACTIVITY)
      .flat()
      .filter((topic) => !allowed.includes(topic));
    expect(unknown).toEqual([]);
  });

  it('korxona kanalini «Ish jarayoni» sahifalari bor rollar tinglaydi', () => {
    expect(OPS_STREAM_ROLES).toEqual([
      UserRole.COMPANY_ADMIN,
      UserRole.MANAGER,
      UserRole.OPERATOR,
      UserRole.PACKAGER,
    ]);
  });
});
