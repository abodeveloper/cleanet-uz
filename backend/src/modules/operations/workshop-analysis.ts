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
  steps: { job: AnalysisJob; waitMinutes: number; workMinutes: number }[];
};

export type AnalysisAdvice =
  /** Ishga faqat `only` ruxsatli; `worker` shu bo'limda va yuki kamroq. */
  | { type: 'grant'; only: string; worker: string }
  | { type: 'only'; only: string };

export type LineAnalysis =
  | { status: 'thin' }
  | {
      status: 'ok' | 'queue';
      /** Necha kunlik tarix: yangi boshlagan korxonada 30 dan kam. */
      days: number;
      /** Korxona ish vaqtini kiritgan — tun hisobga kirmaydi. */
      workHoursOnly: boolean;
      main: KindTime;
      /** Faqat `queue` da: eng ko'p kutiladigan ish. */
      queue: { job: AnalysisJob; waitMinutes: number } | null;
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
  completedAt: Date;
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
  const completedAt = sessions.find((s) => s.row.job === 'pack')!.row
    .completedAt;
  return {
    sessions,
    completedAt,
    total: workMinutesBetween(clock, new Date(from), completedAt),
  };
}

type Kind = {
  time: KindTime;
  /** Ishlar vaqti bo'yicha, yaxlitlanmagan: qaror shundan. */
  waits: { key: PaceJob; job: AnalysisJob; wait: number }[];
  busy: number;
};

function kindTime(kindName: string, all: Trip[]): Kind | null {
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
    }));
  const total = mean(trips.map((t) => t.total));
  const known = steps.reduce((s, x) => s + x.wait + x.work, 0);
  const drying = Math.max(0, total - known);
  return {
    waits: steps,
    busy: total - drying,
    time: {
      kindName,
      count: trips.length,
      totalMinutes: roundMinutes(total),
      dryingMinutes: roundMinutes(drying),
      steps: steps.map((s) => ({
        job: s.job,
        waitMinutes: roundMinutes(s.wait),
        workMinutes: roundMinutes(s.work),
      })),
    },
  };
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
    const kind = kindTime(name, list);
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
  const main =
    worst?.kind ?? [...kinds].sort((a, b) => b.time.count - a.time.count)[0];

  const first = Math.min(...rows.map((r) => r.completedAt.getTime()));
  const span = Math.round(
    (Date.parse(today) - Date.parse(workDateOf(new Date(first)))) / 86_400_000,
  );
  return {
    status: worst ? 'queue' : 'ok',
    days: Math.min(ANALYSIS_DAYS, Math.max(1, span)),
    workHoursOnly: clock.hours !== null,
    main: main.time,
    queue: worst && {
      job: worst.job,
      waitMinutes: roundMinutes(worst.wait),
    },
    others: kinds
      .filter((k) => k !== main)
      .sort((a, b) => b.time.count - a.time.count)
      .map((k) => k.time),
    absence: worst && absenceOf(sessions, worst.kind.key, worst.key, staff),
    advice: worst && adviceFor(worst.kind.key, worst.job, staff, load),
  };
}

/** Ishni asosan qiladigan odam ishda bo'lmagan kunlari navbat uzayganmi. */
function absenceOf(
  sessions: Session[],
  kind: string,
  job: PaceJob,
  staff: AnalysisStaff,
) {
  const own = sessions.filter(
    (s) =>
      s.row.kind === kind &&
      s.row.job === job &&
      s.row.readyAt &&
      !s.row.returned,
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
    return `${title}\nXulosa uchun hali tarix kam: bitta turdan kamida ${ANALYSIS_MIN_ITEMS} ta buyum yuvilib, qadoqlangan bo‘lishi kerak. Sabab yoki o‘rtacha vaqt aytib bo‘lmaydi.`;
  }
  const job = (j: AnalysisJob) => clean(jobNameUz(j));
  const kind = (k: KindTime) =>
    `- ${clean(k.kindName)}: ${k.count} ta buyum, sexda o‘rtacha ${hoursUz(k.totalMinutes)}. ` +
    [
      ...k.steps.map(
        (s) =>
          `${job(s.job)}: navbatda ${hoursUz(s.waitMinutes)}, ishda ${hoursUz(s.workMinutes)}`,
      ),
      ...(k.dryingMinutes ? [`quritish ${hoursUz(k.dryingMinutes)}`] : []),
    ].join('; ');
  const { queue, absence, advice, main } = analysis;
  return [
    title,
    `Davr: oxirgi ${analysis.days} kun (bugun kirmagan), bitta buyumga o‘rtacha${analysis.workHoursOnly ? ', faqat ish vaqti, tun hisobga kirmagan' : ''}.`,
    ...[main, ...analysis.others].map(kind),
    queue
      ? `Asosiy navbat: ${clean(main.kindName)} — ${job(queue.job)}, o‘rtacha ${hoursUz(queue.waitMinutes)} kutadi.`
      : 'Uzoq navbat topilmadi.',
    ...(absence
      ? [
          `${clean(absence.worker)} ishda bo‘lmagan kunlari bu navbatda ${hoursUz(absence.awayMinutes)} kutilgan, boshqa kunlari ${hoursUz(absence.otherMinutes)}.`,
        ]
      : []),
    ...(advice
      ? [
          `Bu ishga faqat ${clean(advice.only)} ruxsatli.${
            advice.type === 'grant'
              ? ` Tavsiya: ${clean(advice.worker)} ga ham shu ishga ruxsat berish (shu bo‘limda ishlaydi, yuki kamroq).`
              : ' Shu bo‘limda ruxsat beradigan boshqa bo‘shroq xodim topilmadi.'
          }`,
        ]
      : []),
  ].join('\n');
}
