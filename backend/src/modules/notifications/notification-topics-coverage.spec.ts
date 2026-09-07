import { existsSync, readFileSync } from 'fs';
import { join, resolve } from 'path';
import { OrderActivityType } from '../../common/enums';
import { NOTIFICATION_TOPICS, TOPIC_BY_TYPE } from './notification-topics';

/**
 * Drift-guard: har bir yuboriladigan bildirishnoma «Sozlamalar → Bildirishnomalar»
 * sahifasidagi biror mavzuga tegishli bo'lishi SHART.
 *
 * Nega kerak: mavzuga bog'lanmagan tur sozlanmaydi (o'chirib bo'lmaydi) va
 * `maybeSendStaffTelegram` uni Telegramga umuman yubormaydi — joyida yuvish
 * bildirishnomalari shu sababli sahifada ham, Telegramda ham yo'q edi.
 */
const DIR = __dirname;

function read(file: string): string {
  return readFileSync(join(DIR, file), 'utf8');
}

const ROUTER = read('notification-router.service.ts');
const SCHEDULER = read('notification-scheduler.service.ts');

const topicKeys = new Set<string>(NOTIFICATION_TOPICS.map((t) => t.key));

const LOCALES = ['uz-latn', 'uz-cyrl', 'ru', 'en'];

/** `  <key>: {` bloki ichidagi matnni qavslar balansi bo'yicha kesib oladi. */
function objectBlock(src: string, key: string, indent: number): string {
  const at = src.search(new RegExp(`\\n {${indent}}${key}: \\{`));
  if (at < 0) return '';
  const start = src.indexOf('{', at);
  let depth = 0;
  for (let i = start; i < src.length; i += 1) {
    if (src[i] === '{') depth += 1;
    else if (src[i] === '}') {
      depth -= 1;
      if (depth === 0) return src.slice(start, i + 1);
    }
  }
  return '';
}

function keysAt(block: string, indent: number): Set<string> {
  const out = new Set<string>();
  const re = new RegExp(`\\n {${indent}}([a-zA-Z_][\\w]*):`, 'g');
  let m: RegExpExecArray | null;
  while ((m = re.exec(block))) out.add(m[1]);
  return out;
}

/** Frontend lokal fayllarini topadi (monorepo ildizidan). */
function readLocale(locale: string): string | null {
  let dir = __dirname;
  for (let i = 0; i < 8; i += 1) {
    const candidate = resolve(dir, `frontend/src/i18n/locales/${locale}.ts`);
    if (existsSync(candidate)) return readFileSync(candidate, 'utf8');
    dir = resolve(dir, '..');
  }
  return null;
}

/** `type:` da to'g'ridan-to'g'ri yozilgan qiymatlar (ternary ham qamraladi). */
function literalTypes(src: string): string[] {
  const found = new Set<string>();
  for (const m of src.matchAll(/type: ([^,\n]+)/g)) {
    for (const q of m[1].matchAll(/'([a-z_]+)'/g)) found.add(q[1]);
  }
  return [...found].sort();
}

/**
 * Routerdagi `case OrderActivityType.X:` bloklari — faqat hodisa turini
 * bildirishnoma turi sifatida ishlatadiganlar (`type: event.activityType`).
 * Aniq nom yozadigan bloklar (masalan ITEM_STATUS_CHANGED) literalTypes() da.
 */
function inAppCaseTypes(): string[] {
  const marks = [...ROUTER.matchAll(/case OrderActivityType\.([A-Z_]+):/g)];
  const produced = new Set<string>();
  marks.forEach((mark, i) => {
    const start = mark.index! + mark[0].length;
    const end = marks[i + 1]?.index ?? ROUTER.length;
    const body = ROUTER.slice(start, end);
    // Fallthrough (`case A:\n case B:`) — kod keyingi blokda, uni o'sha yerda tekshiramiz.
    const scope = /^\s*case OrderActivityType\./.test(body)
      ? ROUTER.slice(start, marks[i + 2]?.index ?? ROUTER.length)
      : body;
    if (/type: event\.activityType/.test(scope)) {
      produced.add(OrderActivityType[mark[1] as keyof typeof OrderActivityType]);
    }
  });
  return [...produced].sort();
}

describe('bildirishnoma turlari ↔ sozlamalar mavzulari', () => {
  it('xaritadagi har bir mavzu haqiqiy (NOTIFICATION_TOPICS da bor)', () => {
    const unknown = [...new Set(Object.values(TOPIC_BY_TYPE))]
      .filter((topic) => !topicKeys.has(topic))
      .sort();
    expect(unknown).toEqual([]);
  });

  it('in-app bildirishnoma yaratadigan har bir hodisa mavzuga bog‘langan', () => {
    const unmapped = inAppCaseTypes()
      .filter((type) => !TOPIC_BY_TYPE[type])
      .sort();
    expect(unmapped).toEqual([]);
  });

  it('router/scheduler yozadigan har bir aniq `type` mavzuga bog‘langan', () => {
    const unmapped = [
      ...new Set([...literalTypes(ROUTER), ...literalTypes(SCHEDULER)]),
    ]
      .filter((type) => !TOPIC_BY_TYPE[type])
      .sort();
    expect(unmapped).toEqual([]);
  });

  it('mijozga yuboriladigan har bir mavzu sozlamalarda bor', () => {
    // `customer_` prefiksi ikki xil narsada uchraydi: MAVZU nomi
    // (`customer_ready`) va bildirishnoma TURI (`customer_dropoff_waiting` —
    // u xodimga ketadi va `intake` mavzusiga bog'langan). Prefiks bo'yicha
    // taxmin qilib bo'lmaydi, shuning uchun avval ma'lum turlarni chiqarib
    // tashlaymiz — qolgani mavzu bo'lishi kerak.
    const knownTypes = new Set(Object.keys(TOPIC_BY_TYPE));
    const used = new Set<string>();
    for (const src of [ROUTER, SCHEDULER]) {
      for (const m of src.matchAll(/'(customer_[a-z_]+)'/g)) {
        if (!knownTypes.has(m[1])) used.add(m[1]);
      }
    }
    const unknown = [...used].filter((topic) => !topicKeys.has(topic)).sort();
    expect(unknown).toEqual([]);
  });

  it('har bir mavzuda kamida bitta bildirishnoma tavsiflangan', () => {
    const empty = NOTIFICATION_TOPICS.filter((t) => t.examples.length === 0).map(
      (t) => t.key,
    );
    expect(empty).toEqual([]);
  });

  it('har bir misolda turg‘un `id` bor (tarjima shu kalitga bog‘lanadi)', () => {
    const noId = NOTIFICATION_TOPICS.flatMap((t) =>
      t.examples.filter((e) => !e.id).map((e) => `${t.key}: ${e.text}`),
    );
    expect(noId).toEqual([]);
  });

  it('id lar takrorlanmaydi (tarjima chalkashmasin)', () => {
    const ids = NOTIFICATION_TOPICS.flatMap((t) =>
      t.examples.map((e) => e.id!).filter(Boolean),
    );
    expect(ids.length).toBe(new Set(ids).size);
  });
});

/**
 * Frontend tarjimasi ham to‘liq bo‘lsin: mavzu nomi yoki misol tarjimasi
 * yetishmasa UI'da xom kalit ko‘rinadi
 * (`notificationSettings.topics.quality` shu sababli chiqib qolgan edi).
 */
describe('sozlamalar mavzulari ↔ frontend tarjimalari', () => {
  const exampleIds = NOTIFICATION_TOPICS.flatMap((t) =>
    t.examples.map((e) => e.id).filter((id): id is string => Boolean(id)),
  );

  for (const locale of LOCALES) {
    it(`${locale}: har bir mavzu va misol tarjima qilingan`, () => {
      const src = readLocale(locale);
      if (!src) {
        console.warn(`frontend/src/i18n/locales/${locale}.ts topilmadi`);
        return;
      }
      const ns = objectBlock(src, 'notificationSettings', 2);
      const topics = keysAt(objectBlock(ns, 'topics', 4), 6);
      const examples = keysAt(objectBlock(ns, 'examples', 4), 6);

      expect({
        mavzular: [...topicKeys].filter((k) => !topics.has(k)).sort(),
        misollar: exampleIds.filter((id) => !examples.has(id)).sort(),
      }).toEqual({ mavzular: [], misollar: [] });
    });
  }
});
