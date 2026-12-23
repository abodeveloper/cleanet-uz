import {
  workMinutesBetween,
  type PaceJob,
  type WorkClock,
} from '../../common/utils/workshop-pace.util';
import type { HistoryRow } from '../../common/utils/workshop-pace.query';
import { workDateOf } from '../../common/settings/attendance-rules';

/**
 * BO'LIM TAHLILI: buyumlar qayerda kutib qolyapti, nega va nima qilsa bo'ladi.
 * Sababni shu QOIDALAR topadi, AI faqat tushuntiradi (`WorkshopBriefService`):
 * model o'zi qidirganda har safar boshqa «sabab» aytardi. Karta, AI va chat —
 * hammasi shu natijadan.
 *
 * «E'tibor kerak» HOZIRGI holatni aytadi, bu yer — oxirgi 30 kunlik odatni.
 */

export const ANALYSIS_DAYS = 30;
/** Bitta turdan shuncha tugagan buyum bo'lmasa xulosa chiqarilmaydi. */
export const ANALYSIS_MIN_ITEMS = 5;
/** Kutish shundan qisqa yoki umumiy vaqtga nisbatan kichik bo'lsa — muammo emas. */
const QUEUE_MIN_MINUTES = 60;
const QUEUE_MIN_SHARE = 0.25;
/** «Tugatish» bosilmay unutilgan buyum o'rtachani buzmasin. */
const OUTLIER_TIMES = 4;
/** Ishni asosan bitta odam qiladi: shuncha ulush. */
const MAIN_WORKER_SHARE = 0.6;
const ABSENCE_MIN_DAYS = 2;
const ABSENCE_TIMES = 1.5;
const ABSENCE_MIN_DIFF = 30;

export type AnalysisJob = {
  type: 'wash' | 'pack' | 'work';
  workName: string | null;
};

/** Bir turdagi buyum boshidan oxirigacha; qismlar yig'indisi `total` ga teng. */
export type KindTime = {
  kindName: string;
  count: number;
  totalMinutes: number;
  dryingMinutes: number;
  /** Quritish vaqti kiritilmagan: `dryingMinutes` ichida navbat ham bor. */
  dryingUnknown: boolean;
  steps: { job: AnalysisJob; waitMinutes: number; workMinutes: number }[];
};

/**
 * O'rtacha bir nechta juda uzoq turgan buyumdan ham ko'tariladi: 155 ta gilamdan
 * 13 tasi ikki kun turib, karta «navbat uzun, yana odam kerak» derdi, gilamlarning
 * yarmi esa 40 daqiqada o'tgan edi (2026-12-23).
 */
export type FewWaited = {
  count: number;
  /** Shularning o'rtacha kutgani. */
  waitMinutes: number;
  /** Qolganlari odatda (mediana). */
  usualMinutes: number;
};

export type AnalysisAdvice =
  /** Ishga faqat `only` ruxsatli; `worker` shu bo'limda va yuki kamroq. */
  | { type: 'grant'; only: string; worker: string }
  | { type: 'only'; only: string }
  /** Turga quritish vaqti kiritilsa navbat qurishdan ajraladi. */
  | { type: 'set_drying' };

export type LineAnalysis =
  | { status: 'thin' }
  | {
      /** `unclear` — uzoq turibdi, lekin qurishmi yoki navbatmi noma'lum. */
      status: 'ok' | 'queue' | 'unclear';
      /** Necha kunlik tarix: yangi boshlagan korxonada 30 dan kam. */
      days: number;
      /** Korxona ish vaqtini kiritgan — tun hisobga kirmaydi. */
      workHoursOnly: boolean;
      main: KindTime;
      /** Faqat `queue` da: eng ko'p kutiladigan ish. */
      queue: {
        job: AnalysisJob;
        waitMinutes: number;
        /** Navbat hammada emas: shu nechtasi turib qolgan, qolgani tez o'tgan. */
        few: FewWaited | null;
      } | null;
      others: KindTime[];
      absence: {
        worker: string;
        awayMinutes: number;
        otherMinutes: number;
      } | null;
      advice: AnalysisAdvice | null;
    };

/** Bir ish bir marta: jamoada ishlangan buyum har xodimga alohida yozilgan. */
type Session = {
  row: HistoryRow;
  workers: string[];
  wait: number;
  work: number;
};

/**
 * O'rtacha «2 soat 47 daqiqa» aniqlikdek ko'rinadi, aslida taxmin. Yaxlitlash
 * shu yerda: karta, AI va chat bir xil son aytsin.
 */
export function roundMinutes(minutes: number): number {
  const step = minutes >= 180 ? 30 : minutes >= 60 ? 10 : 5;
  return Math.round(minutes / step) * step;
}

const mean = (values: number[]) =>
  values.reduce((s, v) => s + v, 0) / values.length;
const median = (values: number[]) => {
  const s = [...values].sort((a, b) => a - b);
  const mid = s.length >> 1;
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
};

const jobOf = (row: HistoryRow): AnalysisJob =>
  row.job === 'wash' || row.job === 'pack'
    ? { type: row.job, workName: null }
    : { type: 'work', workName: row.workName };

function sessionsOf(rows: HistoryRow[], clock: WorkClock): Session[] {
  const found = new Map<string, Session>();
  for (const row of rows) {
    const key = `${row.itemId}:${row.job}:${row.startedAt.getTime()}`;
    const known = found.get(key);
    if (known) {
      known.workers.push(row.workerId);
      continue;
    }
    found.set(key, {
      row,
      workers: [row.workerId],
      wait: row.readyAt
        ? workMinutesBetween(clock, row.readyAt, row.startedAt)
        : 0,
      work: workMinutesBetween(clock, row.startedAt, row.completedAt),
    });
  }
  return [...found.values()];
}

/** Boshidan oxirigacha yozilgan buyum: bir marta yuvilgan va qadoqlangan. */
type Trip = {
  total: number;
  sessions: Session[];
  washedAt: Date;
  dries: boolean;
  /** Yuvishdan keyingi birinchi ish. */
  next: Session;
  /** Yuvilgan zahoti «tayyor» deb yozilgan: quruq chiqqan yoki vaqti yo'q. */
  noDrying: boolean;
};

function tripOf(sessions: Session[], clock: WorkClock): Trip | null {
  const count = (job: PaceJob) =>
    sessions.filter((s) => s.row.job === job).length;
  // Qayta yuvilgan buyum ikki marta yurgan — o'rtachani buzadi.
  if (count('wash') !== 1 || count('pack') !== 1) return null;
  if (sessions.some((s) => s.row.returned)) return null;
  const from = Math.min(
    ...sessions.map((s) => (s.row.readyAt ?? s.row.startedAt).getTime()),
  );
  const { completedAt: washedAt, dries } = sessions.find(
    (s) => s.row.job === 'wash',
  )!.row;
  const pack = sessions.find((s) => s.row.job === 'pack')!;
  const next = sessions
    .filter((s) => s.row.job !== 'wash' && s.row.startedAt >= washedAt)
    .reduce((a, b) => (b.row.startedAt < a.row.startedAt ? b : a), pack);
  return {
    sessions,
    washedAt,
    dries,
    next,
    noDrying:
      (next.row.readyAt ?? next.row.startedAt).getTime() - washedAt.getTime() <
      60_000,
    total: workMinutesBetween(clock, new Date(from), pack.row.completedAt),
  };
}

/**
 * Quritish vaqti kiritilmagan turda buyum yuvilgan zahoti «tayyor» yoziladi:
 * ikki kun qurigan gilam «qadoqlash navbatida 2 kun» bo'lib chiqardi va karta
 * bekorga qadoqlovchi so'rardi. Bunday kutish navbat deb sanalmaydi — quritish
 * bilan birga qoladi. Vaqt keyin kiritilgan bo'lsa, undan oldingi buyumlar
 * tashlanadi: ertasiga ham eski son chiqmasin.
 */
function separateDrying(all: Trip[]): { list: Trip[]; unknown: boolean } {
  const dries = all.filter((t) => t.dries);
  if (dries.length) {
    const from = Math.min(
      ...dries.filter((t) => !t.noDrying).map((t) => t.washedAt.getTime()),
    );
    return {
      list: dries.filter((t) => t.washedAt.getTime() >= from),
      unknown: false,
    };
  }
  return {
    unknown: true,
    list: all.map((t) => ({
      ...t,
      sessions: t.sessions.map((s) =>
        s === t.next ? { ...s, wait: 0, row: { ...s.row, readyAt: null } } : s,
      ),
    })),
  };
}

type Kind = {
  time: KindTime;
  /** Ishlar vaqti bo'yicha, yaxlitlanmagan: qaror shundan. */
  waits: {
    key: PaceJob;
    job: AnalysisJob;
    wait: number;
    few: FewWaited | null;
  }[];
  busy: number;
  drying: number;
  sessions: Session[];
};

/** Yarmidan ko'pi tez o'tgan bo'lsa — kimlar turib qolgani; aks holda `null`. */
function fewWaited(waits: number[]): FewWaited | null {
  if (median(waits) >= QUEUE_MIN_MINUTES) return null;
  const long = waits.filter((w) => w >= QUEUE_MIN_MINUTES);
  if (!long.length) return null;
  return {
    count: long.length,
    waitMinutes: roundMinutes(mean(long)),
    usualMinutes: roundMinutes(
      median(waits.filter((w) => w < QUEUE_MIN_MINUTES)),
    ),
  };
}

function kindTime(
  kindName: string,
  all: Trip[],
  dryingUnknown: boolean,
): Kind | null {
  if (all.length < ANALYSIS_MIN_ITEMS) return null;
  const limit = median(all.map((t) => t.total)) * OUTLIER_TIMES;
  const trips = all.filter((t) => t.total <= limit);
  if (trips.length < ANALYSIS_MIN_ITEMS) return null;

  // Yo'l tartibi: ish buyum kelganidan qancha keyin boshlanadi.
  const jobs = new Map<PaceJob, { job: AnalysisJob; offsets: number[] }>();
  for (const { sessions } of trips) {
    const start = Math.min(...sessions.map((s) => s.row.startedAt.getTime()));
    for (const { row } of sessions) {
      const known = jobs.get(row.job) ?? { job: jobOf(row), offsets: [] };
      known.offsets.push(row.startedAt.getTime() - start);
      jobs.set(row.job, known);
    }
  }
  // Ish hamma buyumda bo'lmasa (dazmol so'rovga) — bo'lmaganida 0: qismlar
  // yig'indisi umumiy vaqtdan oshib ketmasin.
  const perItem = (key: PaceJob, part: 'wait' | 'work') =>
    mean(
      trips.map((t) =>
        t.sessions
          .filter((s) => s.row.job === key)
          .reduce((sum, s) => sum + s[part], 0),
      ),
    );
  const steps = [...jobs]
    .sort((a, b) => mean(a[1].offsets) - mean(b[1].offsets))
    .map(([key, { job }]) => ({
      key,
      job,
      wait: perItem(key, 'wait'),
      work: perItem(key, 'work'),
      few: fewWaited(
        trips.flatMap((t) =>
          t.sessions.filter((s) => s.row.job === key).map((s) => s.wait),
        ),
      ),
    }));
  const total = mean(trips.map((t) => t.total));
  const known = steps.reduce((s, x) => s + x.wait + x.work, 0);
  const drying = Math.max(0, total - known);
  return {
    waits: steps,
    busy: total - drying,
    drying,
    sessions: all.flatMap((t) => t.sessions),
    time: {
      kindName,
      count: trips.length,
      totalMinutes: roundMinutes(total),
      dryingMinutes: roundMinutes(drying),
      dryingUnknown,
      steps: steps.map((s) => ({
        job: s.job,
        waitMinutes: roundMinutes(s.wait),
        workMinutes: roundMinutes(s.work),
      })),
    },
  };
}

/**
 * Shu bo'lim odamiga yana shu ishni berish mumkinmi. Bo'limda faqat dazmollaydigan
 * odam ham bor (egasi, 2026-12-20): u ham shu yerda ishlaydi, qadoqlashga
 * nomzod. «Ajratilgan» yuvish va qadoqlashga tegishli, dazmolga emas.
 */
export function canTakeJob(
  own: { sides: ('wash' | 'pack')[]; works: boolean; hasJob: boolean },
  type: AnalysisJob['type'],
  separate: boolean,
): boolean {
  if (own.hasJob || (!own.sides.length && !own.works)) return false;
  return type === 'work' || !separate || !own.sides.length;
}

/** Kim shu ishga ruxsatli va bo'limda yana kim bor — so'rov qatlamidan. */
export type AnalysisStaff = {
  nameOf(workerId: string): string | null;
  /** Shu kuni ishda bo'lmagan; `null` — davomat yuritilmagan, bilmaymiz. */
  wasAway(workerId: string, date: string): boolean | null;
  allowed(kind: string, job: AnalysisJob): string[];
  /** Ruxsat berish mumkin bo'lganlar: shu bo'limda ishlaydi, bu ishga ruxsati yo'q. */
  candidates(kind: string, job: AnalysisJob): string[];
};

export function analyzeLine(
  rows: HistoryRow[],
  clock: WorkClock,
  staff: AnalysisStaff,
  today: string,
  /** Butun korxona bo'yicha ishlagan daqiqalari: kimning yuki kam. */
  load: Map<string, number>,
): LineAnalysis {
  const sessions = sessionsOf(rows, clock);
  const byItem = new Map<string, Session[]>();
  for (const s of sessions) {
    byItem.set(s.row.itemId, [...(byItem.get(s.row.itemId) ?? []), s]);
  }
  const trips = new Map<string, { name: string; list: Trip[] }>();
  for (const own of byItem.values()) {
    const trip = tripOf(own, clock);
    if (!trip) continue;
    const { kind, kindName } = own[0].row;
    const known = trips.get(kind) ?? { name: kindName, list: [] };
    known.list.push(trip);
    trips.set(kind, known);
  }
  const kinds = [...trips].flatMap(([key, { name, list }]) => {
    const known = separateDrying(list);
    const kind = kindTime(name, known.list, known.unknown);
    return kind ? [{ key, ...kind }] : [];
  });
  if (!kinds.length) return { status: 'thin' };

  // Qaysi navbat bo'limdan eng ko'p vaqt olyapti: bitta buyum uzoq kutgani emas,
  // hamma buyumning birga yo'qotgani.
  const queues = kinds
    .flatMap((k) =>
      k.waits
        .filter(
          (w) =>
            w.wait >= QUEUE_MIN_MINUTES && w.wait >= k.busy * QUEUE_MIN_SHARE,
        )
        .map((w) => ({ kind: k, ...w, lost: w.wait * k.time.count })),
    )
    .sort((a, b) => b.lost - a.lost);
  const worst = queues[0] ?? null;
  // Aniq navbat topilmadi, lekin buyum yuvilgandan keyin uzoq turibdi: «navbat
  // yo'q» deyish ham, navbat deyish ham yolg'on bo'lardi.
  const unclear = worst
    ? null
    : (kinds
        .filter(
          (k) =>
            k.time.dryingUnknown &&
            k.drying >= QUEUE_MIN_MINUTES &&
            k.drying >= (k.busy + k.drying) * QUEUE_MIN_SHARE,
        )
        .sort((a, b) => b.drying * b.time.count - a.drying * a.time.count)[0] ??
      null);
  const main =
    worst?.kind ??
    unclear ??
    [...kinds].sort((a, b) => b.time.count - a.time.count)[0];

  const first = Math.min(...rows.map((r) => r.completedAt.getTime()));
  const span = Math.round(
    (Date.parse(today) - Date.parse(workDateOf(new Date(first)))) / 86_400_000,
  );
  return {
    status: worst ? 'queue' : unclear ? 'unclear' : 'ok',
    days: Math.min(ANALYSIS_DAYS, Math.max(1, span)),
    workHoursOnly: clock.hours !== null,
    main: main.time,
    queue: worst && {
      job: worst.job,
      waitMinutes: roundMinutes(worst.wait),
      few: worst.few,
    },
    others: kinds
      .filter((k) => k !== main)
      .sort((a, b) => b.time.count - a.time.count)
      .map((k) => k.time),
    absence: worst && absenceOf(worst.kind.sessions, worst.key, staff),
    // Ko'pchiligi tez o'tgan bo'lsa odam yetadi: ruxsat maslahati noto'g'ri bo'lardi.
    advice: worst
      ? worst.few
        ? null
        : adviceFor(worst.kind.key, worst.job, staff, load)
      : unclear && { type: 'set_drying' },
  };
}

/** Ishni asosan qiladigan odam ishda bo'lmagan kunlari navbat uzayganmi. */
function absenceOf(sessions: Session[], job: PaceJob, staff: AnalysisStaff) {
  const own = sessions.filter(
    (s) => s.row.job === job && s.row.readyAt && !s.row.returned,
  );
  const done = new Map<string, number>();
  for (const s of own) {
    for (const w of s.workers) done.set(w, (done.get(w) ?? 0) + 1);
  }
  const [main] = [...done].sort((a, b) => b[1] - a[1]);
  const name = main && staff.nameOf(main[0]);
  if (!name || main[1] < own.length * MAIN_WORKER_SHARE) return null;

  const away: number[] = [];
  const other: number[] = [];
  const awayDays = new Set<string>();
  for (const s of own) {
    const date = workDateOf(s.row.readyAt!);
    const missing = staff.wasAway(main[0], date);
    if (missing === null) continue;
    if (missing) awayDays.add(date);
    (missing ? away : other).push(s.wait);
  }
  if (
    awayDays.size < ABSENCE_MIN_DAYS ||
    away.length < ANALYSIS_MIN_ITEMS ||
    other.length < ANALYSIS_MIN_ITEMS
  ) {
    return null;
  }
  const a = median(away);
  const b = median(other);
  if (a < b * ABSENCE_TIMES || a - b < ABSENCE_MIN_DIFF) return null;
  return {
    worker: name,
    awayMinutes: roundMinutes(a),
    otherMinutes: roundMinutes(b),
  };
}

/** Ishga bitta odam ruxsatli: yana kimga berish mumkin — yuki undan kamroq odam. */
function adviceFor(
  kind: string,
  job: AnalysisJob,
  staff: AnalysisStaff,
  load: Map<string, number>,
): AnalysisAdvice | null {
  const allowed = staff.allowed(kind, job);
  const only = allowed.length === 1 ? staff.nameOf(allowed[0]) : null;
  if (!only) return null;
  const loadOf = (id: string) => load.get(id) ?? 0;
  const [pick] = staff
    .candidates(kind, job)
    // Oxirgi kunlarda umuman ishlamagan odamni tavsiya qilmaymiz.
    .filter((id) => loadOf(id) > 0 && loadOf(id) < loadOf(allowed[0]))
    .sort((a, b) => loadOf(a) - loadOf(b));
  const worker = pick ? staff.nameOf(pick) : null;
  return worker ? { type: 'grant', only, worker } : { type: 'only', only };
}

const JOB_UZ = { wash: 'yuvish', pack: 'qadoqlash' } as const;
export const jobNameUz = (job: AnalysisJob): string =>
  job.type === 'work'
    ? (job.workName ?? '').toLowerCase() || 'qo‘shimcha ish'
    : JOB_UZ[job.type];

export function hoursUz(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return (
    [h ? `${h} soat` : '', m ? `${m} daqiqa` : ''].filter(Boolean).join(' ') ||
    '0 daqiqa'
  );
}

/** AI va chat uchun matn. `clean` — nomlar promptga tozalab kiritiladi. */
export function formatLineAnalysis(
  line: string,
  analysis: LineAnalysis,
  clean: (text: string) => string = (s) => s,
): string {
  const title = `Bo‘lim: ${clean(line)}`;
  if (analysis.status === 'thin') {
    return `${title}\nXulosa uchun ma’lumot hali kam: bitta turdan kamida ${ANALYSIS_MIN_ITEMS} ta buyum yuvilib, qadoqlangan bo‘lishi kerak. Sabab yoki o‘rtacha vaqt aytib bo‘lmaydi.`;
  }
  const job = (j: AnalysisJob) => clean(jobNameUz(j));
  const kind = (k: KindTime) =>
    `- ${clean(k.kindName)}: ${k.count} ta buyum, tsexda o‘rtacha ${hoursUz(k.totalMinutes)}. ` +
    [
      ...k.steps.map(
        (s) =>
          `${job(s.job)}: navbatda ${hoursUz(s.waitMinutes)}, ishda ${hoursUz(s.workMinutes)}`,
      ),
      ...(k.dryingMinutes
        ? [
            k.dryingUnknown
              ? `yuvilgandan keyin ${hoursUz(k.dryingMinutes)} turgan (quritish vaqti kiritilmagan, qanchasi qurish, qanchasi navbat — noma’lum)`
              : `quritish ${hoursUz(k.dryingMinutes)}`,
          ]
        : []),
    ].join('; ');
  const { queue, absence, advice, main } = analysis;
  return [
    title,
    `Davr: oxirgi ${analysis.days} kun (bugun kirmagan), bitta buyumga o‘rtacha${analysis.workHoursOnly ? ', faqat ish vaqti, tun hisobga kirmagan' : ''}.`,
    ...[main, ...analysis.others].map(kind),
    queue?.few
      ? `${clean(main.kindName)} ${job(queue.job)} navbatida odatda uzoq kutmaydi: ${main.count} tadan ${queue.few.count} tasi turib qolgan (o‘rtacha ${hoursUz(queue.few.waitMinutes)}), qolganlari odatda ${hoursUz(queue.few.usualMinutes)} kutgan. Bu doimiy navbat emas, odam yetishmasligi demang.`
      : queue
        ? `Asosiy navbat: ${clean(main.kindName)} — ${job(queue.job)}, o‘rtacha ${hoursUz(queue.waitMinutes)} kutadi.`
        : analysis.status === 'unclear'
          ? `${clean(main.kindName)} yuvilgandan keyin uzoq turadi, sababi noma’lum: shu turga quritish vaqti kiritilmagan. Tavsiya: vaqtini kiritish, shunda navbat qurishdan ajraladi.`
          : 'Uzoq navbat topilmadi.',
    ...(absence
      ? [
          `${clean(absence.worker)} ishda bo‘lmagan kunlari bu navbatda ${hoursUz(absence.awayMinutes)} kutilgan, boshqa kunlari ${hoursUz(absence.otherMinutes)}.`,
        ]
      : []),
    ...(advice && advice.type !== 'set_drying'
      ? [
          `Bu ishga faqat ${clean(advice.only)} ruxsatli.${
            advice.type === 'grant'
              ? ` Tavsiya: ${clean(advice.worker)} ga ham shu ishga ruxsat berish (shu bo‘limda ishlaydi, yuki kamroq).`
              : ' Tavsiya: yana bir kishiga ruxsat berish. Kimga berishni tizim aytolmaydi.'
          }`,
        ]
      : []),
  ].join('\n');
}
