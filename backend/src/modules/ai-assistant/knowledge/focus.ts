import { foldText } from '../actions/action-text.util';

/**
 * Bilim matnidan SAVOLGA tegishli joyini ajratish. Sof.
 *
 * Nega kerak (2026-12-22): `menus-pages` 41 000 belgi, promptdagi chegara esa
 * 16 000 edi — bo'lim birinchi o'rinda chiqsa qolgan hamma bilimni siqib
 * chiqarardi, birinchi bo'lmasa umuman qo'shilmasdi va «aksiya qanday
 * ochiladi?» savoliga model o'zidan to'qirdi. Rad etilgan: chegarani 60 000 ga
 * ko'tarish — har savolda bir necha baravar ko'p token va sekin javob.
 */
const STOP = new Set(
  (
    'nima nimaga nimani nimasi degani qanday qanaqa qancha qayer qayerda qayerdan qaysi qachon nega uchun bilan ' +
    'kerak mumkin boladi bolsa bolgan boladimi qilish qilsa qilaman qilinadi menga mening bizda bizga bizning ' +
    'hozir bugun haqida ayting ayt tushuntir tushuntiring kormoqchiman koraman korsam korinadi bormi yoki ' +
    'sahifa sahifasi ham bilsa faqat shunday shuni emas joriy hamma barcha yangi orqali keyin degan ' +
    'what does mean how where when which with this that from ' +
    // Ruscha so'zlar `foldText` da lotinga o'giriladi.
    'kak chto znachit gde kogda pochemu mojno nujno eto menya dlya ili'
  ).split(' '),
);

/**
 * Bilim o'zbekcha: ruscha va inglizcha savolning asosiy so'zlari o'zbekcha
 * o'zakka qo'shiladi, aks holda so'z bo'yicha hech narsa topilmasdi.
 */
const SYNONYMS: Array<[RegExp, string]> = [
  [/закры|close/, 'yopish'],
  [/касс|cash/, 'kassa'],
  [/долг|должник|debt/, 'qarz'],
  [/заказ|order/, 'buyurtma'],
  [/клиент|customer/, 'mijoz'],
  [/скидк|discount/, 'chegirma'],
  [/зарплат|salary|payroll/, 'maosh'],
  [/склад|warehouse/, 'ombor'],
  [/водител|driver/, 'haydovchi'],
  [/сотрудник|staff|employee/, 'xodim'],
  [/отмен|cancel/, 'bekor'],
  [/открыт|создат|create/, 'ochish'],
  [/расход|expense/, 'chiqim'],
  [/доход|выручк|income|revenue/, 'kirim'],
  [/оплат|плат[её]ж|payment/, 'tolov'],
  [/жалоб|complaint/, 'shikoyat'],
  [/списа|waiver|write.?off/, 'kechish'],
  [/аванс/, 'avans'],
  [/акци|promo/, 'aksiya'],
];

/** Savolning ma'noli so'zlari, qo'shimchasi qirqilgan o'zak bilan. */
export type QueryTerm = { word: string; stem: string };

const SUFFIX =
  /(larimizni|larimiz|larini|lardan|larga|larni|larda|larning|laring|lari|lar|imizni|imiz|ingiz|ning|dagi|gacha|ini|dan|ga|ni|da|si|im|i)$/;
const VERB =
  /(ilyaptimi|ilyapti|yapmiz|yapman|yapti|iladimi|iladi|inadi|amiz|aman|asiz|adimi|adi|sam|ish|gan|di)$/;

export function stemOf(word: string): string {
  let s = word;
  for (const re of [SUFFIX, VERB]) {
    const cut = s.replace(re, '');
    if (cut.length >= 3 && cut.length < s.length) s = cut;
  }
  return s;
}

export function queryTerms(message: string | null | undefined): QueryTerm[] {
  const words = foldText(message ?? '')
    .split(/[^\p{L}\p{N}]+/u)
    .filter((w) => w.length >= 3 && !STOP.has(w) && !/^\d+$/.test(w));
  const lower = (message ?? '').toLowerCase();
  for (const [re, uz] of SYNONYMS) if (re.test(lower)) words.push(uz);
  return [...new Set(words)].map((word) => ({ word, stem: stemOf(word) }));
}

/** So'z BOSHIDAN mos keladi: «sms» «smssiz» da bor, «ish» «kechish» da emas. */
function hits(folded: string, term: QueryTerm): number {
  if (folded.includes(` ${term.word}`)) return 1;
  return folded.includes(` ${term.stem}`) ? 0.7 : 0;
}

const foldForMatch = (text: string) =>
  ` ${foldText(text).replace(/[^\p{L}\p{N}]+/gu, ' ')}`;

type Unit = { line: number; order: number; text: string; folded: string };

/** Uzun satr — gaplarga; har bo'lak o'z satrining boshini biladi. */
const PIECE = 420;
const HEAD = 110;

function unitsOf(content: string): Array<{ head: string; units: Unit[] }> {
  let order = 0;
  return content.split('\n').map((line, i) => {
    const unit = (text: string): Unit => ({
      line: i,
      order: order++,
      text,
      folded: foldForMatch(text),
    });
    if (line.length <= PIECE * 1.5) return { head: '', units: [unit(line)] };
    const pieces: string[] = [];
    for (const s of line.split(/(?<=[.;:])\s+/)) {
      const last = pieces[pieces.length - 1];
      if (last !== undefined && last.length + s.length < PIECE) {
        pieces[pieces.length - 1] = `${last} ${s}`;
      } else {
        pieces.push(s);
      }
    }
    return { head: line.slice(0, HEAD), units: pieces.map(unit) };
  });
}

/** Noyob so'z qimmatroq: «kechish» «buyurtma» dan ko'p narsani aytadi. */
export function termWeights(
  terms: QueryTerm[],
  corpus: string[],
): Map<string, number> {
  return new Map(
    terms.map((t) => {
      const df = corpus.filter((c) => hits(c, t) > 0).length;
      return [t.word, df ? Math.log(1 + corpus.length / df) : 0];
    }),
  );
}

export function scoreText(
  folded: string,
  terms: QueryTerm[],
  weights: Map<string, number>,
): number {
  return terms.reduce(
    (sum, t) => sum + hits(folded, t) * (weights.get(t.word) ?? 0),
    0,
  );
}

export { foldForMatch };

/**
 * `max` belgidan uzun matnning savolga eng mos gaplari, asl tartibda.
 * Sahifa yo'li mos satr (`/promotions` ochiq turganda) ham ustun. Hech narsa
 * mos kelmasa — matnning boshi.
 */
export function focusContent(
  content: string,
  terms: QueryTerm[],
  pagePath: string | null | undefined,
  max: number,
): string {
  const text = content.trim();
  if (text.length <= max) return text;
  const lines = unitsOf(text);
  const all = lines.flatMap((l) => l.units);
  const weights = termWeights(
    terms,
    all.map((u) => u.folded),
  );
  const path = (pagePath ?? '').split('?')[0];
  const onPage = (head: string) =>
    path.length > 1 && head.startsWith(`- ${path} `);

  const ranked = all
    .map((u) => {
      const line = lines[u.line];
      const head = line.head || u.text.slice(0, HEAD);
      const first = line.units[0] === u;
      // Satr boshi — mavzuning o'zi («- Kechish (write-off): …»).
      const subject = scoreText(foldForMatch(head), terms, weights);
      return {
        u,
        score:
          scoreText(u.folded, terms, weights) +
          subject * (first ? 1.5 : 0.5) +
          (onPage(head) ? (first ? 6 : 2) : 0),
      };
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score || a.u.order - b.u.order);
  if (ranked.length === 0) return `${text.slice(0, max)}…`;

  const best = ranked[0].score;
  const picked = new Set<Unit>();
  let size = 0;
  for (const { u, score } of ranked) {
    if (picked.size > 0 && (score < best * 0.25 || size + u.text.length > max))
      continue;
    picked.add(u);
    size += u.text.length;
  }
  return lines
    .map(({ head, units }) => {
      const chosen = units.filter((u) => picked.has(u));
      if (chosen.length === 0) return null;
      const lead = head && !picked.has(units[0]) ? `${head}… ` : '';
      return lead + chosen.map((u) => u.text).join(' ');
    })
    .filter((l): l is string => l !== null)
    .join('\n');
}
