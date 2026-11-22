import {
  CustomerFollowUpStatus,
  CustomerSatisfaction,
  FollowUpKind,
  OrderActivityType,
  OrderLifecycleStatus,
} from '../../common/enums';
import { OUTBOX_CONSUMER_TRIGGERS, OutboxConsumer } from '../../common/outbox/outbox-consumer';
import { QualityFollowUpHandler } from './quality-follow-up.handler';

/**
 * Botdagi baho ↔ sifat qo'ng'irog'i — bitta ish.
 *
 * Ilgari ikkalasi mustaqil edi: mijoz botda 5 ⭐ qo'ysa ham ertasi kuni
 * operator qo'ng'iroq qilib yana so'rardi, 1 ⭐ va «gilam hidi ketmagan»
 * yozsa operator buni bilmasdan qo'ng'iroq qilardi.
 */
const tomorrow = () => new Date(Date.now() + 24 * 3600_000);

function setup(opts: { rating: number | null; followUp?: Record<string, unknown> | null }) {
  const saved: Record<string, unknown>[] = [];
  const followUp =
    opts.followUp === undefined
      ? {
          id: 'f1',
          kind: FollowUpKind.QUALITY,
          status: CustomerFollowUpStatus.PENDING,
          scheduledAt: tomorrow(),
        }
      : opts.followUp;
  const handler = new QualityFollowUpHandler(
    {
      findOne: async ({ where }: { where: Record<string, unknown> }) =>
        'scheduledAt' in where ? null : 'status' in where ? followUp : null,
      create: (v: Record<string, unknown>) => ({ ...v }),
      // Oxirgi 30 kundagi qo'ng'iroq — yo'q.
      createQueryBuilder: () => {
        const qb = {
          where: () => qb,
          andWhere: () => qb,
          getCount: async () => 0,
        };
        return qb;
      },
      save: async (v: Record<string, unknown>) => {
        saved.push(v);
        return v;
      },
    } as never,
    {
      findOne: async () => ({
        id: 'o1',
        customerId: 'c1',
        status: OrderLifecycleStatus.COMPLETED,
        deliveredAt: new Date(),
        customerRating: opts.rating,
      }),
    } as never,
    { findOne: async () => ({ id: 'co1', qualityCallEnabled: true }) } as never,
    { valueOf: async () => 10 } as never,
    { openFromBot: async () => undefined, hasOpen: async () => false } as never,
  );
  return { handler, saved, followUp };
}

const rated = {
  companyId: 'co1',
  orderId: 'o1',
  activityType: OrderActivityType.CUSTOMER_RATED,
} as never;

describe('Botdagi baho sifat qo‘ng‘irog‘ini boshqaradi', () => {
  it('navbat CUSTOMER_RATED da ham uyg‘onadi', () => {
    expect(OUTBOX_CONSUMER_TRIGGERS[OutboxConsumer.QUALITY_FOLLOW_UP]).toContain(
      OrderActivityType.CUSTOMER_RATED,
    );
  });

  it('4–5 ⭐ — qo‘ng‘iroq «Rozi» bo‘lib o‘zi yopiladi', async () => {
    const { handler, saved } = setup({ rating: 5 });
    await handler.handle(rated);
    expect(saved[0]).toMatchObject({
      status: CustomerFollowUpStatus.COMPLETED,
      satisfaction: CustomerSatisfaction.SATISFIED,
    });
  });

  it('1–3 ⭐ — qo‘ng‘iroq qoladi va DARHOL navbatga chiqadi', async () => {
    const { handler, saved } = setup({ rating: 2 });
    await handler.handle(rated);
    expect(saved[0].status).toBe(CustomerFollowUpStatus.PENDING);
    expect((saved[0].scheduledAt as Date).getTime()).toBeLessThanOrEqual(
      Date.now(),
    );
  });

  it('baho qo‘ng‘iroqdan OLDIN kelsa — yaratishda qo‘llanadi', async () => {
    const { handler, saved } = setup({ rating: 5, followUp: null });
    await handler.handle({
      companyId: 'co1',
      orderId: 'o1',
      activityType: OrderActivityType.ORDER_CLOSED,
    } as never);
    expect(saved[0]).toMatchObject({
      kind: FollowUpKind.QUALITY,
      status: CustomerFollowUpStatus.COMPLETED,
    });
  });
});
