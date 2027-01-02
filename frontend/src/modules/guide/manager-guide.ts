import type { GuideScenario } from './types';

/** Menejer uchun «Qanday ishlaydi?» (rahbar tasdiqlagan, 2027-01-02). Yozish huquqlari sozlanadi. */
export type ManagerGuideId =
  | 'start'
  | 'leads'
  | 'workshop'
  | 'drivers'
  | 'attendance'
  | 'complaint'
  | 'missing'
  | 'noButton';

export const MANAGER_GUIDE: GuideScenario<ManagerGuideId>[] = [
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
    ],
  },
  {
    id: 'leads',
    group: 'day',
    steps: [
      {
        key: 'step1',
        names: { page: 'nav.leadOverview' },
        href: '/order-requests/overview',
        hrefLabelKey: 'nav.leadOverview',
      },
      {
        key: 'step2',
        names: { give: 'orderRequests.overview.action.assign', move: 'orderRequests.overview.action.reassign' },
      },
    ],
  },
  {
    id: 'workshop',
    group: 'day',
    steps: [
      {
        key: 'step1',
        names: { page: 'nav.workshopAll' },
        href: '/workshop/overview',
        hrefLabelKey: 'nav.workshopAll',
      },
      { key: 'step2', names: { solve: 'workshopOverview.solve.open' } },
      { key: 'step3' },
    ],
  },
  {
    id: 'drivers',
    group: 'day',
    steps: [
      {
        key: 'step1',
        names: { page: 'nav.logisticsDrivers' },
        href: '/operations/logistics',
        hrefLabelKey: 'nav.logisticsDrivers',
      },
    ],
  },
  {
    id: 'attendance',
    group: 'day',
    steps: [
      {
        key: 'step1',
        names: { page: 'nav.attendance', time: 'attendance.board.setCheckIn' },
        href: '/attendance',
        hrefLabelKey: 'nav.attendance',
      },
      { key: 'step2', names: { leave: 'attendance.leave.add' } },
    ],
  },
  {
    id: 'complaint',
    group: 'trouble',
    steps: [
      {
        key: 'step1',
        names: { page: 'nav.callsQuality', take: 'qualityComplaints.take' },
        href: '/follow-ups/complaints',
        hrefLabelKey: 'nav.callsQuality',
      },
      { key: 'step2', names: { close: 'qualityComplaints.close' } },
    ],
  },
  {
    id: 'missing',
    group: 'trouble',
    steps: [
      { key: 'step1', names: { page: 'nav.losses' }, href: '/losses', hrefLabelKey: 'nav.losses' },
      { key: 'step2', names: { found: 'losses.actions.found', close: 'losses.actions.resolve' } },
    ],
  },
  {
    id: 'noButton',
    group: 'trouble',
    steps: [
      { key: 'step1', names: { rights: 'settings.company.managerPermissions.title' } },
    ],
  },
];
