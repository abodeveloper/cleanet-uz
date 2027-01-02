import { existsSync, readFileSync } from 'fs';
import { join, resolve } from 'path';
import { NOTIFICATION_MESSAGE_KEYS } from './notification-messages';

/**
 * Drift-guard: ilova ichidagi bildirishnoma matni TO'RTALA tilda bo'lsin.
 *
 * Nega kerak: backend `data.msg` da kalit yuboradi, frontend uni
 * `notif.<kalit>.title` dan oladi. Kalit tarjimasi bo'lmasa `t()` xatoga
 * tushmaydi — ekranda xom kalit yoki eski (faqat o'zbekcha) matn qoladi.
 * Aynan shu sababdan `onsite_order_open_urgent` uzoq vaqt tarjimasiz yurdi.
 *
 * Router tomonini TypeScript qo'riqlaydi (`NotificationMessageKey`), scheduler
 * esa oddiy obyekt literallari bilan yozadi — shuning uchun uni shu yerda
 * matn bo'yicha tekshiramiz.
 */
const LOCALES = ['uz-latn', 'uz-cyrl', 'ru', 'en'];

/** Tafsilot qatorlarining ajratgichi — backend ham shu belgini ishlatadi. */
const SEP = ' · ';

const SCHEDULER = readFileSync(
  join(__dirname, 'notification-scheduler.service.ts'),
  'utf8',
);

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

/** `notif: { ... }` blokini keyingi 2-darajali kalitgacha kesib oladi. */
function notifBlock(src: string): string {
  const start = src.indexOf('\n  notif: {');
  if (start < 0) return '';
  const rest = src.slice(start + 1);
  const end = rest.search(/\n {2}[a-zA-Z_][\w]*: \{/);
  return end < 0 ? rest : rest.slice(0, end);
}

/** Blok ichidagi `    key: { ... }` yozuvlari (sarlavhasi bor-yo'qligi bilan). */
function entries(block: string): Map<string, string> {
  const found = new Map<string, string>();
  const re = /\n {4}([a-z][\w]*): \{([\s\S]*?)\n? {4}\},?\n/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(block))) found.set(m[1], m[2]);
  // Bir qatorli yozuvlar: `    key: { title: '...' },`
  const inline = /\n {4}([a-z][\w]*): \{ (.*) \},/g;
  while ((m = inline.exec(block))) found.set(m[1], m[2]);
  return found;
}

/** Schedulerdagi `msg: 'x'` va `msg: shart ? 'a' : 'b'` qiymatlari. */
function schedulerMsgKeys(): string[] {
  const found = new Set<string>();
  for (const m of SCHEDULER.matchAll(
    /\bmsg:([\s\S]{0,160}?)(?:,\n|\n\s*\})/g,
  )) {
    // `stage === 'prior' ? ...` — solishtirish qiymati matn kaliti emas.
    const expr = m[1].replace(/[=!]==?\s*'[^']*'/g, '');
    for (const q of expr.matchAll(/'([a-z][a-z0-9_]*)'/g)) found.add(q[1]);
  }
  return [...found].sort();
}

// `fmt` va `method` — matn kaliti emas, formatlash yordamchilari.
const NON_MESSAGE_KEYS = new Set(['fmt', 'method']);

/**
 * Namuna qiymatlar — shablonni «to'ldirilgan holda» ko'rish uchun.
 * `amount`/`debt` ATAYLAB valyutasiz: valyuta so'zi shablonda turadi.
 */
const SAMPLE: Record<string, string> = {
  until: '14.01.2027',
  returns: '15.01.2027',
  // AI yuboradigan hisobot (`assistant_report_*`).
  created: '12',
  closed: '9',
  revenueSum: '2 400 000',
  expenseSum: '350 000',
  debtSum: '1 200 000',
  cashSum: '480 000',
  balanceSum: '640 000',
  paidSum: '300 000',
  nextDay: '28.12.2026',
  pickups: '4',
  deliveries: '6',
  visits: '1',
  numbers: '№ 12, № 15',
  lateCount: '3',
  arrived: '11',
  absent: '1',
  due: '5',
  moneyCount: '4',
  otherCount: '2',
  scheduled: '7',
  // Tsex xodimiga bugungi ish (`workshop_start_today`).
  item: 'gilam 431-1, Rotor qabuli, A qator',
  line: 'Rotor',
  urgent: '1',
  overdue: '1',
  today: '3',
  drying: '24 soat',
  // Sexdagi qo'shimcha ish (`item_work_ready`).
  work: 'Dazmol',
  // Xodim mijozga sovg'a berdi (`customer_gift_given`).
  gift: 'keyingi buyurtmaga 20% chegirma',
  // Haydovchi ehtiyoji (`logistics_driver_shortage`, `logistics_drivers_called`).
  stops: '18',
  missing: '2',
  // Buzilgan mashina
  cargo: '3',
  ahead: '4',
  brokenDriver: 'Bekzod Ergashev',
  onDuty: '1',
  // Mijoz boti: buyurtma so'rovi va past baho.
  services: 'Gilam, Parda',
  botWhen: 'Ertaga',
  botVia: 'Mijoz ilovasi (Kabinet)',
  batchTitle: '3 ta buyurtmaning tayyor bo‘lish muddati o‘tdi',
  rating: '2',
  comment: 'Dog‘ qolgan',
  // Davomat: xodim ismi, vaqt, kelmaganlar ro'yxati va soni.
  employee: 'Umid Qodirov',
  time: '09:23',
  start: '09:00',
  end: '18:00',
  names: 'Umid Qodirov, Doston Mahmudov',
  // Javob muddati (`order_request_soon`, `order_request_slow_one`).
  left: '5',
  // Operatorning ertalabki xulosasi va oldingi mas'ulga xabar.
  waiting: '1',
  calls: '2',
  attention: '4',
  by: 'Nilufar Xolmatova',
  owner: 'Dilnoza Yusupova',
  minutes: '30',
  count: '2',
  from: 'Sevara kassasi',
  to: 'Rahbar kassasi',
  // Naqd topshirish: kutilgan va kassir qabul qilgan summa.
  expected: '500 000',
  accepted: '300 000',
  paidOn: '28.12.2026',
  n: '16',
  actor: 'Kassir Sevara Karimova',
  customer: 'Nodira Yusupova',
  holder: 'Yuvuvchi Sardor Aliyev',
  assignee: 'Haydovchi Sardor Aliyev',
  driver: 'Haydovchi Bekzod Ergashev',
  duration: '45 daqiqa',
  phase: 'Olib kelish',
  orders: '#12, #15',
  // Haftalik xulosa: yangi buyurtmalar soni va o'zgarish.
  newOrders: '74',
  ordersChange: '+12%',
  problems: '3',
  distance: '620 m',
  planned: '15 daqiqa',
  amount: '10 000',
  debt: '5 000',
  claimed: '50 000',
  verified: '30 000',
  method: 'Naqd',
  when: 'Bugun 15:00',
  remaining: '45 daqiqa',
  shortId: 'A-12',
  itemCount: '3',
  location: 'B-4',
  // AI yordamchi: eslatma va ichki xabar matni (xodimning o'z so'zi).
  text: 'Sardorga qo‘ng‘iroq qilish',
  // Ko'rsatkich kuzatuvi.
  metric: 'Bugungi tushum',
  // «Har kuni» kuzatuv muddati (kun).
  days: '30',
  value: '640 000',
  at: '20:00',
  note: "dog' qolgan",
  reason: "dog' qolgan",
  rejectReason: 'Asos yetarli emas',
  name: 'Nodira Yusupova',
  phone: '+998 90 123 45 67',
  breakdown: "10 000 so'm Naqd + 20 000 so'm Click",
  // Chiqim: kategoriya nomi va cho'ntagidan to'lagan xodim.
  category: 'Kimyoviy vositalar',
  payer: 'Yuvuvchi Sardor Aliyev',
  // Jarima turi — kod bo'lib keladi, nomi frontendda qo'yiladi.
  penaltyType: 'Buyum yo‘qolgan',
  // Yo'qotish ishi natijasi — kod bo'lib keladi, nomi frontendda qo'yiladi.
  outcome: 'Tovon to‘landi',
  // Oylik davri — kalendar kuni (`YYYY-MM-DD`), biznes kuni bo'yicha.
  periodFrom: '2026-08-01',
  periodTo: '2026-08-31',
  // Tarif o'zgarishi — farq qatori frontendda (`describeRateDiff`) chiziladi.
  rate: 'Gilam yuvish (yuvish): 1 500 → 1 700 so‘m/m²',
  since: '24-sentabr',
  // Qayta yuvish uchun ushlanma va qoida.
  penalty: '30 000',
  payBack: '17 400',
  ordinal: '4',
  window: '100',
  quota: '3',
  ruleAmount: '30 000',
  more: '2',
  base: 'oylik 3 000 000 so‘m → oylik 3 500 000 so‘m',
  // Rag'bat.
  rule: 'Kunlik jamoa rejasi',
  tiers: '400 m² → +200 so‘m/m²',
  day: '24 sentabr 2026',
  measure: '350',
  minimum: '120',
  nextThreshold: '600',
  nextMinimum: '72',
  reward: '200',
  threshold: '400',
  // Rag'bat: birlik (renderer `unit` kodidan tilga moslab) va davr.
  unit: 'm²',
  period: '22 — 28 sentabr',
  pot: '150 000',
  percent: '60',
  // Ertalabki biznes tahlili: jiddiy va e'tibor talab qiladigan muammolar soni.
  critical: '2',
  warning: '3',
  // Mashinalar: nom, raqam, tezlik va chegara (km/soat).
  vehicle: 'Damas, 01 A 123 BC',
  // `distance` yuqorida (tashrif / mashina so‘rovi umumiy namuna).
  speed: '96',
  limit: '80',
  // AI kuzatuvi: holat nomi kod bo'lib keladi, renderer tilga o'giradi.
  stage: 'Yuvilmoqda',
  toStage: 'Yuvildi',
};

function fillSample(template: string): string {
  return template.replace(
    /\{\{(\w+)\}\}/g,
    (_, key: string) => SAMPLE[key] ?? '',
  );
}

/** Yonma-yon takrorlangan so'z: «10 000 so'm so'm». */
function repeatedWord(text: string): string | null {
  const m = /\b([\p{L}'‘’]{2,})\s+\1\b/iu.exec(text);
  return m ? m[1] : null;
}

/** Shablondagi barcha `{{param}}` nomlari. */
function templateParams(text: string): string[] {
  return [...text.matchAll(/\{\{(\w+)\}\}/g)].map((m) => m[1]);
}

describe('bildirishnoma matn kalitlari ↔ tarjimalar', () => {
  const known = new Set<string>(NOTIFICATION_MESSAGE_KEYS);

  it('kalitlar ro‘yxatida takror yo‘q', () => {
    expect(NOTIFICATION_MESSAGE_KEYS.length).toBe(known.size);
  });

  it('scheduler yozadigan har bir `msg` ro‘yxatda bor', () => {
    const unknown = schedulerMsgKeys().filter((key) => !known.has(key));
    expect(unknown).toEqual([]);
  });

  for (const locale of LOCALES) {
    it(`${locale}: har bir kalit tarjima qilingan (sarlavha bilan)`, () => {
      const src = readLocale(locale);
      if (!src) {
        console.warn(`frontend/src/i18n/locales/${locale}.ts topilmadi`);
        return;
      }
      const found = entries(notifBlock(src));
      const missing = [...known].filter((key) => !found.has(key)).sort();
      const withoutTitle = [...known]
        .filter((key) => found.has(key) && !/\btitle:/.test(found.get(key)!))
        .sort();
      // Lokal faylda qolgan, lekin hech kim yubormaydigan kalit — o'lik matn.
      const stale = [...found.keys()]
        .filter((key) => !known.has(key) && !NON_MESSAGE_KEYS.has(key))
        .sort();

      expect({ missing, withoutTitle, stale }).toEqual({
        missing: [],
        withoutTitle: [],
        stale: [],
      });
    });

    it(`${locale}: to‘ldirilgan matnda takrorlangan so‘z yo‘q`, () => {
      const src = readLocale(locale);
      if (!src) return;
      const bad: string[] = [];
      for (const [key, entry] of entries(notifBlock(src))) {
        if (NON_MESSAGE_KEYS.has(key)) continue;
        for (const q of entry.matchAll(/'((?:[^'\\]|\\.)*)'/g)) {
          const text = fillSample(q[1].replace(/\\'/g, "'"));
          const dup = repeatedWord(text);
          if (dup) bad.push(`${key}: «${dup}» — ${text}`);
        }
      }
      expect(bad).toEqual([]);
    });

    it(`${locale}: mijoz ismi va son yorliqsiz turmaydi`, () => {
      const src = readLocale(locale);
      if (!src) return;
      // Yolg'iz `{{customer}}` yoki yorliqsiz son xabarda «bu nima?» degan
      // savol tug'diradi — ular har doim «Mijoz:», «Buyumlar soni:» kabi
      // yorliq bilan turadi.
      const bad: string[] = [];
      for (const [key, entry] of entries(notifBlock(src))) {
        if (NON_MESSAGE_KEYS.has(key)) continue;
        for (const q of entry.matchAll(/'((?:[^'\\]|\\.)*)'/g)) {
          for (const segment of q[1].split(SEP)) {
            const trimmed = segment.trim();
            // Yolg'iz ism, yoki yorliqsiz boshlanadigan son («3 ta buyum»).
            if (
              /^\{\{(customer|name)\}\}$/.test(trimmed) ||
              /^\{\{itemCount\}\}/.test(trimmed)
            ) {
              bad.push(`${key}: «${trimmed}»`);
            }
          }
        }
      }
      expect(bad).toEqual([]);
    });

    it(`${locale}: noma’lum {{parametr}} ishlatilmagan`, () => {
      const src = readLocale(locale);
      if (!src) return;
      const bad: string[] = [];
      for (const [key, entry] of entries(notifBlock(src))) {
        if (NON_MESSAGE_KEYS.has(key)) continue;
        for (const param of templateParams(entry)) {
          if (!(param in SAMPLE)) bad.push(`${key}: {{${param}}}`);
        }
      }
      expect(bad).toEqual([]);
    });
  }
});

/**
 * Valyuta so'zi FAQAT shablonda bo'lsin.
 *
 * `formatMoney` qiymatga «so'm» ni o'zi qo'shadi va uni HAMMA tilda o'zbekcha
 * yozadi. Shablon ham «so'm» yozgani uchun ekranda «10 000 so'm so'm» chiqib
 * qolgan edi. Renderer shu sababli faqat `formatNumber` ishlatadi.
 */
describe('bildirishnoma summasi — valyuta ikki marta yozilmasin', () => {
  it('renderer `formatMoney` ishlatmaydi (u valyutani o‘zi qo‘shadi)', () => {
    let dir = __dirname;
    let renderer: string | null = null;
    for (let i = 0; i < 8; i += 1) {
      const candidate = resolve(
        dir,
        'frontend/src/modules/notifications/lib/render-notification.ts',
      );
      if (existsSync(candidate)) {
        renderer = readFileSync(candidate, 'utf8');
        break;
      }
      dir = resolve(dir, '..');
    }
    if (!renderer) {
      console.warn('render-notification.ts topilmadi');
      return;
    }
    // Izohda eslatib o'tilgani mumkin — faqat chaqiruvni tekshiramiz.
    const calls = renderer
      .split('\n')
      .filter((line) => !line.trim().startsWith('//'))
      .filter((line) => /\bformatMoney\s*\(/.test(line));
    expect(calls).toEqual([]);
  });
});
