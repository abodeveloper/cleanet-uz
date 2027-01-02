import type { GuideNeed, GuideScenario } from './types';

/**
 * Tsex xodimi uchun «Qanday ishlaydi?» (rahbar matnini tasdiqlagan, 2027-01-02).
 * Bir odam faqat yuvadi, boshqasi yuvadi ham, qadoqlaydi ham: kimga nima
 * ko'rinishi `needs` da, lavozim nomida emas.
 */
export type WorkerGuideId =
  | 'first'
  | 'washStart'
  | 'washDone'
  | 'pack'
  | 'extraWork'
  | 'intake'
  | 'dispatch'
  | 'together'
  | 'notClean'
  | 'undo'
  | 'label'
  | 'pay';

const A = 'tasks.actions';

export const WORKER_GUIDE: GuideScenario<WorkerGuideId>[] = [
  { id: 'first', group: 'day', steps: [{ key: 'step1' }, { key: 'step2' }] },
  {
    id: 'washStart',
    group: 'day',
    needs: ['wash'],
    steps: [{ key: 'step1', names: { start: `${A}.startWash` } }, { key: 'step2' }, { key: 'step3' }],
  },
  {
    id: 'washDone',
    group: 'day',
    needs: ['wash'],
    steps: [
      { key: 'step1', names: { done: `${A}.completeWash` } },
      { key: 'step2', names: { wet: 'tasks.dryness.wet', dry: 'tasks.dryness.dry' } },
    ],
  },
  {
    id: 'pack',
    group: 'day',
    needs: ['pack'],
    steps: [
      { key: 'step1', names: { start: `${A}.startPackaging`, wait: 'tasks.drying.wait' } },
      { key: 'step2', names: { done: `${A}.completePackaging` } },
      { key: 'step3', names: { label: 'itemLabels.finalAgain' } },
    ],
  },
  { id: 'extraWork', group: 'day', needs: ['work'], steps: [{ key: 'step1' }, { key: 'step2' }] },
  {
    id: 'intake',
    group: 'day',
    needs: ['intake'],
    steps: [
      {
        key: 'step1',
        names: {
          page: 'nav.intake',
          yes: 'itemLabels.review.confirm',
          no: 'itemLabels.review.mismatch',
        },
        href: '/intake',
        hrefLabelKey: 'nav.intake',
      },
      { key: 'step2', names: { missing: 'tasks.intake.notArrived' } },
      { key: 'step3', names: { accept: 'tasks.intake.acceptAction' } },
    ],
  },
  {
    id: 'dispatch',
    group: 'day',
    needs: ['dispatch'],
    steps: [
      {
        key: 'step1',
        names: { page: 'nav.dispatch', given: 'tasks.operator.releaseAction' },
        href: '/dispatch',
        hrefLabelKey: 'nav.dispatch',
      },
      { key: 'step2', names: { missing: 'tasks.dispatchMissing.action' } },
      { key: 'step3', names: { undo: 'tasks.operator.undoStaffDispatch' } },
    ],
  },
  {
    id: 'together',
    group: 'trouble',
    needs: ['wash', 'pack'],
    steps: [
      { key: 'joinWash', names: { join: `${A}.joinWash` }, needs: ['wash'] },
      { key: 'joinPack', names: { join: `${A}.joinPackaging` }, needs: ['pack'] },
      { key: 'share', names: { approve: 'tasks.washers.approve', team: 'tasks.washers.edit' } },
    ],
  },
  {
    id: 'notClean',
    group: 'trouble',
    needs: ['pack'],
    steps: [{ key: 'step1', names: { rewash: `${A}.rewash` } }, { key: 'step2' }],
  },
  {
    id: 'undo',
    group: 'trouble',
    needs: ['wash', 'pack'],
    steps: [
      { key: 'washStart', names: { undo: `${A}.undoWashStart` }, needs: ['wash'] },
      { key: 'washDone', names: { undo: `${A}.undoWashComplete` }, needs: ['wash'] },
      {
        key: 'pack',
        names: { start: `${A}.undoPackagingStart`, done: `${A}.undoPackagingComplete` },
        needs: ['pack'],
      },
    ],
  },
  { id: 'label', group: 'trouble', steps: [{ key: 'step1' }, { key: 'step2' }] },
  {
    id: 'pay',
    group: 'trouble',
    steps: [
      { key: 'step1' },
      {
        key: 'step2',
        names: { account: 'nav.myAccount', about: 'linePage.about.title' },
        href: '/my-account',
        hrefLabelKey: 'nav.myAccount',
      },
    ],
  },
];

const fits = (needs: GuideNeed[] | undefined, can: ReadonlySet<GuideNeed>) =>
  !needs || needs.some((n) => can.has(n));

/** Xodimning ishi va ruxsatiga mos holatlar; ichida ham faqat unga tegishli qadamlar. */
export function guideForNeeds<Id extends string>(
  guide: GuideScenario<Id>[],
  can: ReadonlySet<GuideNeed>,
): GuideScenario<Id>[] {
  return guide
    .filter((s) => fits(s.needs, can))
    .map((s) => ({ ...s, steps: s.steps.filter((step) => fits(step.needs, can)) }));
}
