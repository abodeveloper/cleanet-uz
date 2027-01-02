import type { GuideScenario } from './types';

/** Rahbar uchun «Qanday ishlaydi?» (rahbar tasdiqlagan, 2027-01-02). Pul qoidalari: docs/agents/money/cash-model.md. */
export type OwnerGuideId =
  | 'setup'
  | 'start'
  | 'receive'
  | 'take'
  | 'review'
  | 'pay'
  | 'hire'
  | 'price'
  | 'shortage'
  | 'selfPay'
  | 'dispute'
  | 'notReceived'
  | 'online';

export const OWNER_GUIDE: GuideScenario<OwnerGuideId>[] = [
  {
    id: 'setup',
    group: 'day',
    steps: [
      { key: 'step1', names: { list: 'readiness.title' } },
      { key: 'step2', names: { open: 'readiness.actions.open' } },
    ],
  },
  {
    id: 'start',
    group: 'day',
    steps: [
      {
        key: 'step1',
        names: { page: 'nav.dashboard', todo: 'roleHome.todoTitle' },
        href: '/',
        hrefLabelKey: 'nav.dashboard',
      },
      {
        key: 'step2',
        names: { insights: 'nav.insights' },
        href: '/insights',
        hrefLabelKey: 'nav.insights',
      },
    ],
  },
  {
    id: 'receive',
    group: 'day',
    steps: [
      {
        key: 'step1',
        names: { page: 'nav.cashboxes', accept: 'cashboxes.confirm', reject: 'cashboxes.reject' },
        href: '/finance/cashboxes',
        hrefLabelKey: 'nav.cashboxes',
      },
    ],
  },
  {
    id: 'take',
    group: 'day',
    steps: [
      {
        key: 'step1',
        names: { page: 'nav.ownerAccount' },
        href: '/finance/owner',
        hrefLabelKey: 'nav.ownerAccount',
      },
      { key: 'step2', names: { draw: 'cashboxes.owner.draw', put: 'cashboxes.owner.contribute' } },
    ],
  },
  {
    id: 'review',
    group: 'day',
    steps: [
      {
        key: 'step1',
        names: { page: 'nav.expenses', check: 'expenses.check.action' },
        href: '/finance/expenses',
        hrefLabelKey: 'nav.expenses',
      },
      {
        key: 'step2',
        names: { wrong: 'expenses.check.error.label', unjustified: 'expenses.check.unjustified.label' },
      },
    ],
  },
  {
    id: 'pay',
    group: 'day',
    steps: [
      {
        key: 'step1',
        names: { page: 'nav.payday' },
        href: '/payroll/payday',
        hrefLabelKey: 'nav.payday',
      },
      { key: 'step2' },
    ],
  },
  {
    id: 'hire',
    group: 'day',
    steps: [
      {
        key: 'step1',
        names: { page: 'nav.users', add: 'users.actions.new' },
        href: '/users',
        hrefLabelKey: 'nav.users',
      },
      {
        key: 'step2',
        names: { who: 'settings.company.workRulesSections.who.title' },
        href: '/settings?tab=rules-who',
        hrefLabelKey: 'settings.company.workRulesSections.who.title',
      },
    ],
  },
  {
    id: 'price',
    group: 'day',
    steps: [
      {
        key: 'step1',
        names: { page: 'nav.services', prices: 'servicesPage.grid.prices' },
        href: '/services',
        hrefLabelKey: 'nav.services',
      },
      { key: 'step2' },
    ],
  },
  {
    id: 'shortage',
    group: 'trouble',
    steps: [
      {
        key: 'step1',
        names: { page: 'nav.closedDays' },
        href: '/finance/closed-days',
        hrefLabelKey: 'nav.closedDays',
      },
      { key: 'step2', names: { penalty: 'finance.cashClose.shortagePenalize' } },
    ],
  },
  {
    id: 'selfPay',
    group: 'trouble',
    steps: [
      { key: 'step1', names: { approve: 'selfPayout.approve', reject: 'selfPayout.reject' } },
    ],
  },
  {
    id: 'dispute',
    group: 'trouble',
    steps: [
      {
        key: 'step1',
        names: { cashier: 'cashHandover.disputes.atCashier', worker: 'cashHandover.disputes.atWorker' },
      },
    ],
  },
  {
    id: 'notReceived',
    group: 'trouble',
    steps: [
      {
        key: 'step1',
        names: { given: 'payReceipt.disputes.given', notGiven: 'payReceipt.disputes.notGiven' },
      },
    ],
  },
  {
    id: 'online',
    group: 'trouble',
    steps: [
      {
        key: 'step1',
        names: { page: 'nav.cashboxes', settle: 'cashboxes.click.action' },
        href: '/finance/cashboxes',
        hrefLabelKey: 'nav.cashboxes',
      },
    ],
  },
];
