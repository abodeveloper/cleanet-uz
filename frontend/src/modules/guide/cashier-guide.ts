import type { GuideScenario } from './types';

/** Kassir uchun «Qanday ishlaydi?» (rahbar tasdiqlagan, 2027-01-02). Pul qoidalari: docs/agents/money/cash-model.md. */
export type CashierGuideId =
  | 'receive'
  | 'verify'
  | 'debt'
  | 'expense'
  | 'pay'
  | 'closeDay'
  | 'short'
  | 'otherExpense'
  | 'selfPay'
  | 'shift'
  | 'correct'
  | 'refund'
  | 'waive'
  | 'ownerCash';

export const CASHIER_GUIDE: GuideScenario<CashierGuideId>[] = [
  {
    id: 'receive',
    group: 'day',
    steps: [
      {
        key: 'step1',
        names: { page: 'nav.cashHandover' },
        href: '/cash-handover',
        hrefLabelKey: 'nav.cashHandover',
      },
      { key: 'step2', names: { all: 'cashHandover.confirmAll' } },
    ],
  },
  {
    id: 'verify',
    group: 'day',
    steps: [
      { key: 'step1', names: { check: 'cashHandover.digital.title' } },
      { key: 'step2' },
    ],
  },
  {
    id: 'debt',
    group: 'day',
    steps: [
      {
        key: 'step1',
        names: { page: 'nav.debtors', repay: 'customers.debt.repay' },
        href: '/debtors',
        hrefLabelKey: 'nav.debtors',
      },
    ],
  },
  {
    id: 'expense',
    group: 'day',
    steps: [
      {
        key: 'step1',
        names: { page: 'nav.expenses', add: 'expenses.form.title' },
        href: '/finance/expenses',
        hrefLabelKey: 'nav.expenses',
      },
      { key: 'step2' },
    ],
  },
  {
    id: 'pay',
    group: 'day',
    steps: [
      {
        key: 'step1',
        names: { page: 'nav.payday', pay: 'payday.pay' },
        href: '/payroll/payday',
        hrefLabelKey: 'nav.payday',
      },
      { key: 'step2', names: { got: 'payReceipt.received', notGot: 'payReceipt.notReceived' } },
    ],
  },
  {
    id: 'closeDay',
    group: 'day',
    steps: [
      {
        key: 'step1',
        names: { page: 'nav.cashClose' },
        href: '/finance/cash-close',
        hrefLabelKey: 'nav.cashClose',
      },
      { key: 'step2', names: { close: 'finance.cashClose.closeDay' } },
      { key: 'step3', names: { send: 'finance.cashClose.sendAfterClose' } },
    ],
  },
  {
    id: 'short',
    group: 'trouble',
    steps: [
      { key: 'step1', names: { accept: 'cashHandover.acceptCash' } },
      { key: 'step2' },
    ],
  },
  {
    id: 'otherExpense',
    group: 'trouble',
    steps: [
      { key: 'step1', names: { given: 'cashAck.given', reject: 'cashAck.reject' } },
      { key: 'step2' },
    ],
  },
  {
    id: 'selfPay',
    group: 'trouble',
    steps: [
      { key: 'step1' },
    ],
  },
  {
    id: 'shift',
    group: 'trouble',
    steps: [
      {
        key: 'step1',
        names: { page: 'nav.cashClose', shift: 'cashboxes.shift.action' },
        href: '/finance/cash-close',
        hrefLabelKey: 'nav.cashClose',
      },
      { key: 'step2', names: { accept: 'cashboxes.shift.accept' } },
    ],
  },
  {
    id: 'correct',
    group: 'trouble',
    steps: [
      {
        key: 'step1',
        names: { page: 'nav.closedDays', fix: 'finance.cashClose.correction.open' },
        href: '/finance/closed-days',
        hrefLabelKey: 'nav.closedDays',
      },
      { key: 'step2' },
    ],
  },
  {
    id: 'refund',
    group: 'trouble',
    steps: [
      { key: 'step1', names: { refund: 'orderDetail.pricing.refundTitle' } },
    ],
  },
  {
    id: 'waive',
    group: 'trouble',
    steps: [
      {
        key: 'step1',
        names: { page: 'nav.waivers' },
        href: '/finance/waivers',
        hrefLabelKey: 'nav.waivers',
      },
      { key: 'step2' },
    ],
  },
  {
    id: 'ownerCash',
    group: 'trouble',
    steps: [
      { key: 'step1' },
    ],
  },
];
