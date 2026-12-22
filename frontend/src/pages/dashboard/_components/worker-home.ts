import { formatDurationMinutes } from '@/lib/stage-duration';
import { workshopLinePath } from '@/modules/item-works';
import { stepText, type ItemStep, type MyWorkshopItem, type MyWorkshopLine } from '@/modules/operations';

type T = (key: string, params?: Record<string, string | number>) => string;

export type LineTile = {
  key: 'washQueue' | 'washing' | 'drying' | 'extra' | 'packQueue' | 'packaging' | 'ready';
  count: number;
  label: string;
  sub: string | null;
  /** Shu xodimning ishi — ko'k ramka va navbatga havola. */
  mine: boolean;
  late: boolean;
  to: string | null;
};

const S = 'linePage.status';

/** Bo'lim kataklari — nomlari rahbar doskasidagi (`ItemStatusBoard`) bilan bir xil. */
export function lineTiles(line: MyWorkshopLine, t: T): LineTile[] {
  const { steps, oldest, late, drying, doneToday, mine, works, waiting } = line;
  const time = (minutes: number) => formatDurationMinutes(minutes, t);
  const wait = (step: ItemStep) =>
    steps[step] && oldest[step] !== undefined ? t(`${S}.oldest`, { time: time(oldest[step]!) }) : null;
  const page = (step: string, tab: string) => `${workshopLinePath(line.id, step)}?tab=${tab}`;
  const washes = mine.includes('wash_queue');
  const packs = mine.includes('pack_queue');
  const worksMine = mine.includes('before_work') || mine.includes('after_work');
  const extra = steps.before_work + steps.after_work;
  return [
    { key: 'washQueue', count: steps.wash_queue, label: t(`${S}.washQueue`), sub: wait('wash_queue'), mine: washes, late: Boolean(late.wash_queue), to: washes ? page('wash', 'queued') : null },
    { key: 'washing', count: steps.washing, label: t(`${S}.washing`), sub: t(`${S}.doneToday`, { count: doneToday.wash }), mine: false, late: false, to: null },
    {
      key: 'drying',
      count: steps.drying,
      label: t(`${S}.drying`),
      sub: drying.soon
        ? t(`${S}.dryingSoon`, { count: drying.soon })
        : drying.nextMinutes !== null
          ? t(`${S}.dryingNext`, { time: time(drying.nextMinutes) })
          : null,
      mine: false,
      late: Boolean(late.drying),
      to: packs ? page('pack', 'drying') : null,
    },
    ...(line.hasWork || extra
      ? [
          {
            key: 'extra' as const,
            count: extra,
            label: works.length === 1 ? works[0]!.name : t(`${S}.extra`),
            sub: works.length > 1 ? works.map((w) => w.name).join(', ') : null,
            mine: worksMine,
            late: waiting.some((w) => w.job === 'work'),
            to: worksMine && works.length === 1 ? workshopLinePath(line.id, works[0]!.stepKey) : null,
          },
        ]
      : []),
    { key: 'packQueue', count: steps.pack_queue, label: t(`${S}.packQueue`), sub: wait('pack_queue'), mine: packs, late: Boolean(late.pack_queue), to: packs ? page('pack', 'queue') : null },
    { key: 'packaging', count: steps.packaging, label: t(`${S}.packaging`), sub: null, mine: false, late: false, to: null },
    { key: 'ready', count: doneToday.pack, label: t(`${S}.readyCol`), sub: null, mine: false, late: false, to: null },
  ];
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

export function itemState(item: MyWorkshopItem, statusLabel: (status: string) => string, t: T): string {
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
export function orderTiles(items: MyWorkshopItem[], statusLabel: (status: string) => string, t: T): ItemTile[] {
  const rank = (i: MyWorkshopItem) => (i.mine ? 2 : i.ready ? 0 : 1);
  const tiles = items
    .map((item) => ({ key: item.itemId, item, count: 1, label: itemState(item, statusLabel, t) }))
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
