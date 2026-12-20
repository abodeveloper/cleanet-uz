import { OrderLifecycleStatus } from '../enums';
import { dryReadyAtOf } from './drying-ready.util';
import { itemStepOf, type StepItem } from './item-step.util';
import { nextWork, type ItemWork, type WorkRow } from './item-works.util';
import type { WorkshopLeg } from './service-addons.util';

/** Kartadagi yo'l qatorining bitta bosqichi. `name` — faqat qo'shimcha ishda. */
export type ItemPathStep = {
  kind: 'wash' | 'dry' | 'work' | 'pack';
  name: string | null;
  state: 'done' | 'now' | 'next';
};

/**
 * SHU BUYUMNING yo'li — turining yo'li emas: bitta buyurtmadagi ikki pardaning
 * biri dazmolsiz bo'lishi mumkin (egasi, 2026-12-20). Bo'sh — buyum sex ishida emas.
 *
 * O'tib ketgan bosqichda faqat HAQIQATDA qilingan ish turadi: yuvish
 * boshlangach katalogga qo'shilgan «Chang qoqish» qilingandek ko'rinmasin.
 */
export function itemPathOf(
  item: StepItem,
  required: ItemWork[],
  rows: WorkRow[],
  dryingMinutes: number | null | undefined,
  now: number = Date.now(),
): ItemPathStep[] {
  const status = item.itemStatus as OrderLifecycleStatus;
  const work = nextWork(status, required, rows);
  const at = itemStepOf(item, Boolean(work), rows, now);
  if (!at) return [];
  const washed = !['before_work', 'wash_queue', 'washing'].includes(at);

  const works = (leg: WorkshopLeg, open: boolean): ItemPathStep[] => {
    // Qilingan tartibda: baza qatorlarni tartibsiz qaytaradi.
    const done = rows
      .filter((r) => r.leg === leg && r.doneAt)
      .sort((a, b) => +new Date(a.doneAt!) - +new Date(b.doneAt!));
    const left = required.filter(
      (w) =>
        w.leg === leg &&
        w.id !== work?.id &&
        !done.some((r) => r.addonId === w.id),
    );
    const here = work?.leg === leg ? [work] : [];
    return [
      ...done.map((r) => ({ name: r.name, state: 'done' as const })),
      ...here.map((w) => ({
        name: w.name,
        // Parda hali quriyapti: navbatdagi ish — quritish, dazmol undan keyin.
        state: at === 'drying' ? ('next' as const) : ('now' as const),
      })),
      ...(open ? left : []).map((w) => ({
        name: w.name,
        state: 'next' as const,
      })),
    ].map((s) => ({ kind: 'work' as const, ...s }));
  };

  // Yuvilgach buyumning O'ZI aytadi: quruq chiqqan bo'lsa quritish bosqichi yo'q.
  const dries = washed
    ? at === 'drying' ||
      Boolean(dryReadyAtOf(item, 0) ?? item.dryingLocation?.trim())
    : Boolean(dryingMinutes);
  return [
    ...works('before_wash', status === OrderLifecycleStatus.QUEUED),
    {
      kind: 'wash',
      name: null,
      state: washed ? 'done' : at === 'before_work' ? 'next' : 'now',
    },
    ...(dries
      ? [
          {
            kind: 'dry' as const,
            name: null,
            state: !washed
              ? ('next' as const)
              : at === 'drying'
                ? ('now' as const)
                : ('done' as const),
          },
        ]
      : []),
    ...works('after_wash', at !== 'packaging'),
    {
      kind: 'pack',
      name: null,
      state: at === 'pack_queue' || at === 'packaging' ? 'now' : 'next',
    },
  ];
}

/** Hozirgi ish tugagach qaysi ish keladi. */
export type NextJob =
  { kind: 'work'; work: ItemWork } | { kind: 'pack'; work: null };

/**
 * «Tugatib, dazmolni boshlash» uchun. `currentId` — hozir bajarilayotgan
 * qo'shimcha ish, yuvishda `null`. Yuvishdan oldingi oxirgi ishdan keyin `null`:
 * yuvish o'lcham va yordamchi so'raydigan oyna bilan boshlanadi, bir bosishda emas.
 */
export function nextJobOf(
  leg: WorkshopLeg,
  required: ItemWork[],
  rows: WorkRow[],
  currentId: string | null,
): NextJob | null {
  const work = required.find(
    (w) =>
      w.leg === leg &&
      w.id !== currentId &&
      !rows.some((r) => r.addonId === w.id && r.doneAt),
  );
  if (work) return { kind: 'work', work };
  return leg === 'after_wash' ? { kind: 'pack', work: null } : null;
}
