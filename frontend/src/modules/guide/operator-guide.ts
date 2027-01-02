import type { GuideScenario } from './types';

/** Operator uchun «Qanday ishlaydi?» (rahbar matnini tasdiqlagan, 2027-01-02). */
export type OperatorGuideId =
  | 'start'
  | 'wrote'
  | 'called'
  | 'newOrder'
  | 'ready'
  | 'rating'
  | 'later'
  | 'declined'
  | 'late'
  | 'notFound'
  | 'unhappy'
  | 'cancel';

const INBOX = 'orderRequests.inbox';

export const OPERATOR_GUIDE: GuideScenario<OperatorGuideId>[] = [
  {
    id: 'start',
    group: 'day',
    steps: [
      { key: 'step1', names: { page: 'nav.dashboard' }, href: '/', hrefLabelKey: 'nav.dashboard' },
      { key: 'step2', names: { unowned: 'operatorHome.todo.unowned.title' } },
    ],
  },
  {
    id: 'wrote',
    group: 'day',
    steps: [
      { key: 'step1', names: { write: 'operatorHome.todo.write' } },
      { key: 'step2', names: { draft: 'orderRequests.aiDraft.write' } },
      { key: 'step3', names: { resume: 'orderRequests.instagram.resumeAi' } },
    ],
  },
  {
    id: 'called',
    group: 'day',
    steps: [
      { key: 'step1', names: { call: `${INBOX}.callStart.button` } },
      {
        key: 'step2',
        names: {
          order: `${INBOX}.action.order`,
          later: `${INBOX}.action.later`,
          close: `${INBOX}.action.close`,
        },
      },
    ],
  },
  {
    id: 'newOrder',
    group: 'day',
    steps: [
      { key: 'step1' },
      { key: 'step2' },
      { key: 'step3', names: { save: 'createOrder.actions.save' } },
    ],
  },
  {
    id: 'ready',
    group: 'day',
    steps: [
      {
        key: 'step1',
        names: { page: 'nav.readyOrders' },
        href: '/ready-orders',
        hrefLabelKey: 'nav.readyOrders',
      },
      { key: 'step2', names: { schedule: 'tasks.operator.scheduleDelivery' } },
    ],
  },
  {
    id: 'rating',
    group: 'day',
    steps: [
      {
        key: 'step1',
        names: { page: 'nav.callsQuality', write: 'followUps.quality.actions.recordFeedback' },
        href: '/follow-ups/quality',
        hrefLabelKey: 'nav.callsQuality',
      },
      { key: 'step2', names: { failed: 'followUps.quality.actions.unreachable' } },
    ],
  },
  {
    id: 'later',
    group: 'trouble',
    steps: [
      { key: 'step1', names: { later: `${INBOX}.action.later` } },
      { key: 'step2', names: { noAnswer: 'orderRequests.outcome.no_answer.title' } },
    ],
  },
  {
    id: 'declined',
    group: 'trouble',
    steps: [{ key: 'step1', names: { close: `${INBOX}.action.close` } }],
  },
  {
    id: 'late',
    group: 'trouble',
    steps: [
      { key: 'step1', names: { page: 'nav.dashboard', orders: 'operatorHome.orders.title' } },
      { key: 'step2', names: { newDay: 'operatorHome.orders.newDay' } },
    ],
  },
  {
    id: 'notFound',
    group: 'trouble',
    steps: [
      { key: 'step1' },
      { key: 'step2', names: { newTime: 'operations.logistics.solve.action.newTime' } },
    ],
  },
  {
    id: 'unhappy',
    group: 'trouble',
    steps: [
      { key: 'step1', names: { complaint: 'qualityComplaints.record.action' } },
      { key: 'step2' },
    ],
  },
  {
    id: 'cancel',
    group: 'trouble',
    steps: [{ key: 'step1', names: { cancel: 'orderDetail.cancel.button' } }, { key: 'step2' }],
  },
];
