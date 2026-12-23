import { formatDurationMinutes } from '@/lib/stage-duration';
import { workshopLinePath } from '@/modules/item-works';
import { stepText, type ItemStep, type MyWorkshop, type MyWorkshopItem, type MyWorkshopLine } from '@/modules/operations';

type T = (key: string, params?: Record<string, string | number>) => string;

export type StageCard = {
  key: string;
  icon: 'wash' | 'dry' | 'work' | 'pack';
  title: string;
  count: number;
  /** «navbatda» yoki «qurimoqda». */
  unit: string;
  /** Uzoq kutib qolgani bor: son sariq. */
  late: boolean;
  oldest: string | null;
  facts: { label: string; value: string }[];
  note: string | null;
  mine: boolean;
  to: string | null;
};

const S = 'linePage.status';
const W = 'linePage.worker';

/**
 * Bo'lim bosqichlari buyum yuradigan tartibda. Har biri bitta karta: navbat,
 * ishlanayotgani va bugun tugagani birga. Ilgari bular yettita mayda katak edi
 * va qaysi son qaysi ishga tegishli ekani o'qilmasdi (egasi, 2026-12-23).
 */
export function lineStages(line: MyWorkshopLine, t: T): StageCard[] {
  const { steps, oldest, late, drying, doneToday, mine, works, waiting } = line;
  const time = (minutes: number) => formatDurationMinutes(minutes, t);
  const pieces = (count: number) => t(`${S}.pieces`, { count });
  const wait = (step: ItemStep) =>
    steps[step] && oldest[step] !== undefined ? t(`${W}.oldest`, { time: time(oldest[step]!) }) : null;
  const page = (step: string, tab: string) => `${workshopLinePath(line.id, step)}?tab=${tab}`;
  const washes = mine.includes('wash_queue');
  const packs = mine.includes('pack_queue');
  const work = (w: MyWorkshopLine['works'][number]): StageCard => ({
    key: w.stepKey,
    icon: 'work',
    title: w.name,
    count: w.waiting,
    unit: t(`${W}.inQueue`),
    late: waiting.some((x) => x.job === 'work' && x.workName === w.name),
    oldest: null,
    facts: [{ label: t(`${W}.workActive`), value: pieces(w.active) }],
    note: w.kinds.length ? t(`${W}.onlyKinds`, { kinds: w.kinds.join(', ').toLowerCase() }) : null,
    mine: w.mine,
    to: w.mine ? workshopLinePath(line.id, w.stepKey) : null,
  });
  return [
    ...works.filter((w) => w.beforeWash).map(work),
    {
      key: 'wash',
      icon: 'wash',
      title: t('washLines.job.wash'),
      count: steps.wash_queue,
      unit: t(`${W}.inQueue`),
      late: Boolean(late.wash_queue),
      oldest: wait('wash_queue'),
      facts: [
        { label: t(`${S}.washing`), value: pieces(steps.washing) },
        { label: t('linePage.doneToday'), value: pieces(doneToday.wash) },
      ],
      note: null,
      mine: washes,
      to: washes ? page('wash', 'queued') : null,
    },
    {
      key: 'dry',
      icon: 'dry',
      title: t(`${S}.dryingCol`),
      count: steps.drying,
      unit: t(`${W}.dries`),
      late: Boolean(late.drying),
      oldest: null,
      facts: [],
      note: !steps.drying
        ? t(`${W}.dryingNone`)
        : drying.soon
          ? t(`${W}.dryingSoon`, { count: drying.soon })
          : drying.nextMinutes !== null
            ? t(`${W}.dryingNext`, { time: time(drying.nextMinutes) })
            : null,
      // Qurigan buyumni qadoqlovchi oladi, shuning uchun ro'yxat unga ochiladi.
      mine: packs,
      to: packs && steps.drying ? page('pack', 'drying') : null,
    },
    ...works.filter((w) => !w.beforeWash).map(work),
    {
      key: 'pack',
      icon: 'pack',
      title: t('washLines.job.pack'),
      count: steps.pack_queue,
      unit: t(`${W}.inQueue`),
      late: Boolean(late.pack_queue),
      oldest: wait('pack_queue'),
      facts: [
        { label: t(`${S}.packaging`), value: pieces(steps.packaging) },
        { label: t(`${S}.readyCol`), value: pieces(doneToday.pack) },
      ],
      note: null,
      mine: packs,
      to: packs ? page('pack', 'queue') : null,
    },
  ];
}

/** «Sizni 4 ta yuvish, 1 ta dazmol va 1 ta qadoqlash kutyapti» — bosh sahifadagi qator. */
export function lineTodo(todo: MyWorkshopLine['todo'], t: T): string {
  const parts = todo.map(({ job, workName, count }) =>
    t('workerHome.todoPart', { count, job: (job === 'work' ? (workName ?? '') : t(`washLines.job.${job}`)).toLowerCase() }),
  );
  const last = parts.pop();
  if (!last) return t('workerHome.todoNone');
  return t('workerHome.todo', { list: parts.length ? t('linePage.about.and', { first: parts.join(', '), last }) : last });
}

/**
 * «7 ta gilam yuvishni kutib qoldi» — rahbar doskasidagi gapning o'zi, xodim
 * ismlarisiz. Har ish bitta gap: turlar bo'yicha bo'linsa to'rt gap ketma-ket turardi.
 */
export function lineWarnings(line: MyWorkshopLine, t: T): string[] {
  const jobs = new Map<string, MyWorkshopLine['waiting']>();
  for (const w of line.waiting) {
    const key = `${w.job}|${w.workName}`;
    jobs.set(key, [...(jobs.get(key) ?? []), w]);
  }
  return [...jobs.values()].map((rows) =>
    t(`linePage.signals.waiting.${rows[0]!.job}`, {
      count: rows.reduce((n, w) => n + w.count, 0),
      kind: rows.length === 1 ? rows[0]!.kindName.toLowerCase() : t('workerHome.anyItem'),
      work: (rows[0]!.workName ?? '').toLowerCase(),
    }),
  );
}

/** Rasm ostidagi tor joyga sig'adigan nom; qolganlari doskadagidek. */
const SHORT_STEP: Partial<Record<ItemStep, string>> = { washing: 'washing', drying: 'drying', packaging: 'packaging' };

/** Buyum hozir qayerda; boshqa bo'limniki bo'lsa — qaysi bo'limda ekani ham. */
export function itemState(item: MyWorkshopItem, lineId: string, statusLabel: (status: string) => string, t: T): string {
  const state = ownState(item, statusLabel, t);
  return item.lineId !== lineId && item.lineName && !item.ready ? `${state}, ${item.lineName}` : state;
}

function ownState(item: MyWorkshopItem, statusLabel: (status: string) => string, t: T): string {
  if (item.mine === 'hand') return t('workerHome.item.hand');
  if (item.mine === 'todo') {
    if (item.step === 'wash_queue') return t('workerHome.item.wash');
    if (item.step === 'pack_queue') return t('workerHome.item.pack');
    return t('workerHome.item.work', { name: item.workName ?? '' });
  }
  if (item.ready) return t('workerHome.item.ready');
  const short = item.step ? SHORT_STEP[item.step] : null;
  if (short) return t(`workerHome.item.${short}`);
  return item.step ? stepText(item.step, item.workName, item.started, t) : statusLabel(item.status);
}

/** Telefonda bir qatorga to'rtta sig'adi. */
const SINGLE_MAX = 4;

export type ItemTile = { key: string; item: MyWorkshopItem; count: number; label: string };

/**
 * Tayyori oldinda, xodimni kutayotgani oxirida. To'rttadan ko'p bo'lsa bir xil
 * buyumlar bitta rasmga yig'iladi: o'nta gilam o'nta bir xil rasm bo'lib chiqmasin.
 */
export function orderTiles(items: MyWorkshopItem[], lineId: string, statusLabel: (status: string) => string, t: T): ItemTile[] {
  const rank = (i: MyWorkshopItem) => (i.mine ? 2 : i.ready ? 0 : 1);
  const tiles = items
    .map((item) => ({ key: item.itemId, item, count: 1, label: itemState(item, lineId, statusLabel, t) }))
    .sort((a, b) => rank(a.item) - rank(b.item));
  if (tiles.length <= SINGLE_MAX) return tiles;
  const groups = new Map<string, ItemTile>();
  for (const tile of tiles) {
    const key = `${tile.item.kindName}|${tile.label}`;
    const seen = groups.get(key);
    if (seen) seen.count += 1;
    else groups.set(key, { ...tile, key });
  }
  return [...groups.values()];
}

type Mate = MyWorkshop['team'][number];
export type LineMate = Omit<Mate, 'jobs' | 'lineIds'> & {
  doing: Mate['jobs'][number] | null;
  /** Hozir shu bo'limda emas, boshqasida ishlayapti. */
  elsewhere: boolean;
};

/** Bo'limdagi hamkasblar: shu yerda ishlayotgani, boshqa bo'limdagisi, bo'shi. */
export function lineTeam(team: MyWorkshop['team'], lineId: string): LineMate[] {
  const rank = (m: LineMate) => (!m.doing ? 2 : m.elsewhere ? 1 : 0);
  return team
    .filter((m) => m.lineIds.includes(lineId))
    .map(({ id, name, avatarUrl, jobs }) => {
      const here = jobs.find((d) => d.lineId === lineId);
      return { id, name, avatarUrl, doing: here ?? jobs[0] ?? null, elsewhere: !here && jobs.length > 0 };
    })
    .sort((a, b) => rank(a) - rank(b));
}
