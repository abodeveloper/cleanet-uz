import type { LlmToolSpec } from '../llm/llm-tools.types';
import {
  DIGIT_WORDS,
  foldText,
  matchesAny,
  stripPhones,
} from './action-text.util';
import type { AssistantActionType } from './assistant-actions';
import { allPhones, grounded } from './order-intake-rules';

/**
 * Xodim gapi qoidalarga tushmadi (yuzlab usulda aytiladi) — MODEL uni faqat
 * bo'laklarga ajratadi: qanday ish, qaysi buyurtma, kim, qachon, nima deb.
 * Server bo'laklardan bitta QOLIP buyruq yozadi va u odatdagi modelsiz yo'ldan
 * o'tadi: huquq, holat, vaqt, summa — o'sha tekshiruv, o'sha karta.
 *
 * Ilgari amal faqat oldindan yozilgan iboraga ishlardi, qolganini amalsiz
 * model olib «qila olmayman» derdi (2026-12-29: oddiy 67 buyruqdan 30 tasi).
 * Rad etilgan: yana ibora qo'shish (besh marta qo'shildi, yetmadi); modelga
 * id, summa yoki sana berish — bo'lak xodimning O'Z so'zi bo'lishi shart.
 * Sof.
 */
export const PREPARE_ACTION = 'prepare_action';

type Slot = 'order' | 'person' | 'when' | 'text';

type KindRule = {
  /** Qaysi amal kartasi chiqishi mumkin — boshqasi chiqsa, rad. */
  type: AssistantActionType;
  /** Modelga: qachon ishlatiladi. */
  about: string;
  need: Slot[];
  command: (f: Record<Slot, string>) => string;
};

/** Izoh bo'lsa ergashtiriladi. */
const tail = (t: string) => (t ? `, ${t}` : '');
const ORDER = (n: string) => `№ ${n}`;
/** Model qo'shimchasi bilan beradi: «Javohirni», «Kamolaga». «Olga» — ism. */
const bare = (name: string) =>
  name.replace(/(?<=\p{L}{3})(?:ning|ni|dan|ga)$/iu, '');
const to = (name: string) => `${bare(name)}ga`;

const RULES = {
  urgent: {
    type: 'mark_urgent',
    about: 'buyurtmani shoshilinch qilish; text — sababi',
    need: ['order'],
    command: (f) => `${ORDER(f.order)} ni shoshilinch qil${tail(f.text)}`,
  },
  urgent_off: {
    type: 'mark_urgent',
    about: 'shoshilinchlikni olib tashlash',
    need: ['order'],
    command: (f) => `${ORDER(f.order)} ni shoshilinchdan olib tashla`,
  },
  assign_worker: {
    type: 'assign_driver',
    about:
      'buyurtmaga haydovchi yoki joyida yuvuvchi biriktirish, almashtirish; person — uning ismi',
    need: ['order', 'person'],
    command: (f) => `${ORDER(f.order)} ga ${bare(f.person)}ni biriktir`,
  },
  release_worker: {
    type: 'assign_driver',
    about:
      'buyurtmadan haydovchini olib tashlash (o‘rniga hech kim aytilmagan)',
    need: ['order'],
    command: (f) => `${ORDER(f.order)} dan haydovchini olib tashla`,
  },
  move_order: {
    type: 'reschedule_order',
    about: 'olib kelish, yetkazish yoki tashrif VAQTINI ko‘chirish',
    need: ['order', 'when'],
    command: (f) => `${ORDER(f.order)} vaqtini ${f.when} ga ko‘chir`,
  },
  deadline: {
    type: 'change_order',
    about: 'tayyor bo‘lish muddatini o‘zgartirish',
    need: ['order', 'when'],
    command: (f) =>
      /kun(ga)?$/i.test(f.when)
        ? `${ORDER(f.order)} muddatini ${f.when.replace(/ga$/i, '')}ga uzaytir`
        : `${ORDER(f.order)} muddatini ${f.when} ga ko‘chir`,
  },
  make_express: {
    type: 'change_order',
    about: 'buyurtmani tezkor turga o‘tkazish',
    need: ['order'],
    command: (f) => `${ORDER(f.order)} ni tezkor qil`,
  },
  make_standard: {
    type: 'change_order',
    about: 'buyurtmani standart turga qaytarish',
    need: ['order'],
    command: (f) => `${ORDER(f.order)} ni standart qil`,
  },
  order_note: {
    type: 'add_order_note',
    about:
      'buyurtmaga izoh yozish; text — izoh matni. Manzil, telefon yoki narxni O‘ZGARTIRISH uchun EMAS — u vositada yo‘q',
    need: ['order', 'text'],
    command: (f) => `${ORDER(f.order)} izohiga yoz: ${f.text}`,
  },
  cancel_order: {
    type: 'cancel_order',
    about:
      'buyurtmani bekor qilish; text — sababi (aytilgan bo‘lsa). Mijoz fikridan qaytgan, kerak emas degan bo‘lsa, «yop», «o‘chir», «olib tashla» ham shu',
    need: ['order'],
    command: (f) =>
      `${ORDER(f.order)} ni bekor qil${f.text ? `. Sababi: ${f.text}` : ''}`,
  },
  new_order: {
    type: 'create_order_draft',
    about:
      'YANGI buyurtma ochish (mijoz bazada bo‘lmasa ham); text — aytilgan hammasi: ism, telefon, manzil, nima yuviladi, qachon. FAQAT mijozni bazaga qo‘shish so‘ralsa EMAS — u vositada yo‘q',
    need: ['text'],
    command: (f) => `Yangi buyurtma och: ${f.text}`,
  },
  remind_me: {
    type: 'remind_me',
    about:
      'xodimning O‘ZIGA eslatma yoki vazifa; when — vaqti yoki takrori, text — nimani',
    need: ['when', 'text'],
    command: (f) => `${f.when} eslat: ${f.text}`,
  },
  move_reminder: {
    type: 'remind_me',
    about:
      'QO‘YILGAN eslatmaning vaqtini o‘zgartirish; text — o‘sha eslatma matni, when — yangi vaqti',
    need: ['when'],
    command: (f) => `${f.text} eslatmasini ${f.when} ga sur`,
  },
  report: {
    type: 'remind_me',
    about:
      'o‘zi keladigan hisobot; when — vaqti yoki takrori, text — nimaning hisoboti («bugungi tushum»)',
    need: ['when', 'text'],
    command: (f) => `${f.when} ${f.text} hisobotini yubor`,
  },
  remind_staff: {
    type: 'remind_me',
    about: 'boshqa xodimga aytilgan VAQTDA boradigan eslatma',
    need: ['person', 'when', 'text'],
    command: (f) => `${f.when} ${to(f.person)} eslat: ${f.text}`,
  },
  message_staff: {
    type: 'message_staff',
    about: 'xodimga hozir xabar, topshiriq yoki vazifa berish',
    need: ['person', 'text'],
    command: (f) => `${to(f.person)} ayt: ${f.text}`,
  },
  message_group: {
    type: 'message_group',
    about:
      'hamma xodimga yoki bir lavozimdagilarga xabar; person — «hamma», «haydovchilar», «yuvuvchilar»…',
    need: ['person', 'text'],
    command: (f) =>
      `${/lar/i.test(f.person) ? to(f.person) : 'hammaga'} ayt: ${f.text}`,
  },
  message_customer: {
    type: 'message_customer',
    about:
      'MIJOZGA xabar yuborish; person — ismi YOKI order: ism aytilgan bo‘lsa, raqam shart emas',
    need: ['text'],
    command: (f) =>
      f.order
        ? `${ORDER(f.order)} mijoziga yoz: ${f.text}`
        : `${bare(f.person)} mijozga yoz: ${f.text}`,
  },
  tell_office: {
    type: 'tell_office',
    about:
      'rahbar, menejer yoki operatorga xabar yetkazish; person — kimga aytilgan bo‘lsa («operator»), text — faqat yetkaziladigan gap, «… deb ayt» siz',
    need: ['text'],
    command: (f) => `${f.person ? to(f.person) : 'Idoraga'} ayt: ${f.text}`,
  },
  watch_order: {
    type: 'watch_order',
    about:
      'buyurtma holati o‘zgarganda xabar berish; text — nimani kutish («tayyor bo‘lsa», «yo‘lga chiqsa»)',
    need: ['order'],
    command: (f) =>
      `${ORDER(f.order)} ${f.text || 'holati o‘zgarsa'} xabar ber`,
  },
  watch_metric: {
    type: 'watch_metric',
    about:
      'ko‘rsatkich chegaradan o‘tsa xabar berish; text — sharti («tushum 5 mln dan oshsa»)',
    need: ['text'],
    command: (f) => `${f.text} xabar ber`,
  },
  plan_call: {
    type: 'schedule_call',
    about: 'mijoz bilan qo‘ng‘iroqni rejalashtirish',
    need: ['person'],
    command: (f) => `${to(f.person)} ${f.when} qo‘ng‘iroq rejalashtir`,
  },
  // Pul (`record_expense`, `receive_debt`, `send_pay_link`, `decide_request`)
  // ataylab YO'Q: turini ham, summasini ham model tanlamaydi (`actions-alerts.md`
  // «Money actions») — model to'g'ri yozish namunasini aytadi.
  complaint_open: {
    type: 'open_complaint',
    about: 'mijoz shikoyatini qayd etish; text — nimadan norozi',
    need: ['order', 'text'],
    command: (f) => `${ORDER(f.order)} dan shikoyat qildi: ${f.text}`,
  },
  complaint_close: {
    type: 'close_complaint',
    about: 'shikoyatni yopish; text — qanday hal bo‘ldi',
    need: ['order'],
    command: (f) =>
      `${ORDER(f.order)} shikoyatini yop${f.text ? `: ${f.text}` : ''}`,
  },
  absent: {
    type: 'mark_absent',
    about: 'xodimni bugun yoki kecha «kelmadi» deb belgilash; text — sababi',
    need: ['person'],
    command: (f) =>
      `${bare(f.person)} ${/kecha/i.test(f.when) ? 'kecha' : 'bugun'} kelmadi deb yoz${tail(f.text)}`,
  },
} satisfies Record<string, KindRule>;

export type ActionKind = keyof typeof RULES;
export const ACTION_KINDS = Object.keys(RULES) as ActionKind[];
export const ACTION_KIND_RULES: Record<ActionKind, KindRule> = RULES;

/** Shu xodimga ochiq amallar uchun vosita; hech narsa ochiq bo'lmasa — `null`. */
export function prepareActionSpec(
  allowed: readonly AssistantActionType[],
): LlmToolSpec | null {
  const kinds = ACTION_KINDS.filter((k) =>
    allowed.includes(ACTION_KIND_RULES[k].type),
  );
  if (!kinds.length) return null;
  return {
    name: PREPARE_ACTION,
    description: `Xodim biror ISHNI bajarishni so‘rasa — tasdiq kartasini tayyorlaydi (karta bosilmaguncha hech narsa bajarilmaydi). Har ish uchun alohida chaqiring. Turlari:\n${kinds
      .map((k) => `- ${k}: ${ACTION_KIND_RULES[k].about}`)
      .join('\n')}`,
    parameters: {
      type: 'object',
      properties: {
        kind: { type: 'string', enum: kinds, description: 'Ish turi.' },
        order: {
          type: 'string',
          description:
            'Buyurtma raqami, faqat raqam. Aytilmagan bo‘lsa, avval mijoz bo‘yicha toping.',
        },
        person: {
          type: 'string',
          description: 'Xodim yoki mijoz ismi, suhbatdagidek.',
        },
        when: {
          type: 'string',
          description:
            'Vaqt AYNAN xodim aytganidek («ertaga soat 15 da», «har dushanba»). Aytilmagan bo‘lsa — bo‘sh.',
        },
        text: {
          type: 'string',
          description:
            'Matn yoki tafsilot, xodimning O‘Z so‘zlari bilan. Hech narsa qo‘shmang va tarjima qilmang.',
        },
      },
      required: ['kind'],
    },
  };
}

const SLOT_UZ: Record<Slot, string> = {
  order: 'qaysi buyurtma (raqami)',
  person: 'kim (ismi)',
  when: 'qachon',
  text: 'matni yoki tafsiloti',
};

/**
 * Yangi buyurtma matni: telefon alohida solishtiriladi — model «901234567» ni
 * «90 123 45 67» deb yozadi, bu boshqa raqam emas.
 */
function groundedOrder(value: string, said: string): string {
  const known = allPhones(said);
  if (allPhones(value).some((p) => !known.includes(p))) return '';
  const rest = stripPhones(value).trim();
  if (!/[\p{L}\d]/u.test(rest)) return value;
  return grounded(rest, withDigits(said)) ? value.slice(0, 380) : '';
}

const wordsIn = (text: string): string[] =>
  foldText(text)
    .split(/[^\p{L}\d]+/u)
    .filter(Boolean);
const NOUN_END = /^(?:ni|ga|da|dan|ning|i|si)$/;

/**
 * Izoh, xabar, sabab — bitta gapdan UZLUKSIZ parcha. So'zlar to'plami yetmaydi:
 * «kelmasin» yoki «kerak emas» dan inkor tushib qolsa, xodimga teskari gap
 * borardi. Oxirgi so'zning qo'shimchasi («olishni») tushishi mumkin.
 */
function quoted(value: string, said: string): string {
  const need = wordsIn(value);
  if (!need.length) return '';
  const same = (have: string, w: string, last: boolean) =>
    have === w ||
    (last && have.startsWith(w) && NOUN_END.test(have.slice(w.length)));
  const hit = said.split('\n').some((turn) => {
    const have = wordsIn(turn);
    return have.some(
      (_, i) =>
        need.every((w, k) =>
          same(have[i + k] ?? '', w, k === need.length - 1),
        ) && !/^(?:emas|yoq|kerakmas|не)$/.test(have[i + need.length] ?? ''),
    );
  });
  return hit ? value.slice(0, 380) : '';
}

/** «Soat uchga» → manbada «3» va «15» ham bor deb qaraladi. */
function withDigits(source: string): string {
  const extra = (foldText(source).match(/[a-z]+/g) ?? []).flatMap((w) => {
    const stem = w.replace(/(?:ga|da|dan|ta|lik|ni|nchi|inchi)$/, '');
    const n = DIGIT_WORDS[w] ?? DIGIT_WORDS[stem];
    return n ? [String(n), ...(n < 8 ? [String(n + 12)] : [])] : [];
  });
  return `${source} ${extra.join(' ')}`;
}

/**
 * «Yangi mijoz qo'sh: Aziz, 90…» — buyurtma so'ralmagan. Modelga aytilgan
 * taqiq yetmadi (jonli sinov, 2026-12-29): u buyurtma savollarini ochardi.
 */
function onlyCustomer(said: string): boolean {
  const now = foldText(said.split('\n').at(-1) ?? '');
  return (
    /(?:mijoz|klient)\S*\s+(?:\S+\s+){0,2}(?:qosh|kirit|yarat|och)/.test(now) &&
    !/buyurtma|zakaz|gilam|palos|korpa|parda|adyol|yuv|olib/.test(now)
  );
}

export type ActionSource = {
  /** Xodimning o'z gaplari: hozirgisi va oldingi bir nechtasi. */
  said: string;
  /** Oldingi javoblar va tool natijalari — faqat raqam va ism uchun. */
  shown: string;
};

/**
 * Model bo'laklari → qolip buyruq. Matn — `reason`: nima yetishmaydi yoki
 * xodim aytmagan narsa qo'shilgan (model o'zi so'raydi yoki qayta chaqiradi).
 */
export function commandOf(
  args: Record<string, unknown>,
  allowed: readonly AssistantActionType[],
  source: ActionSource,
):
  | { command: string; type: AssistantActionType; kind: ActionKind }
  | { reason: string } {
  const kind = ACTION_KINDS.find((k) => k === args.kind);
  if (!kind) return { reason: 'Bunday ish turi yo‘q' };
  const rule = ACTION_KIND_RULES[kind];
  if (!allowed.includes(rule.type)) {
    return { reason: 'Bu ishga xodimning huquqi yo‘q' };
  }
  if (kind === 'new_order' && onlyCustomer(source.said)) {
    return {
      reason:
        'Xodim buyurtma emas, faqat MIJOZ qo‘shishni so‘rayapti. Buni shu yerdan qilib bo‘lmaydi: «Mijozlar» sahifasida «Yangi mijoz» tugmasi',
    };
  }
  const any = `${source.said}\n${source.shown}`;
  const raw = (k: Slot): string => {
    const v = args[k];
    return typeof v === 'string' || typeof v === 'number'
      ? String(v).replace(/\s+/g, ' ').trim()
      : '';
  };
  const order = /\d{1,8}/.exec(raw('order'))?.[0] ?? '';
  const slots: Record<Slot, string> = {
    order:
      order && new RegExp(`(?<!\\d)${order}(?!\\d)`).test(any) ? order : '',
    person: grounded(raw('person'), any) ?? '',
    when: grounded(raw('when'), withDigits(source.said)) ?? '',
    text:
      kind === 'new_order'
        ? groundedOrder(raw('text'), source.said)
        : kind === 'move_reminder'
          ? (grounded(raw('text'), any) ?? '')
          : kind === 'report' ||
              kind === 'watch_metric' ||
              kind === 'watch_order'
            ? (grounded(raw('text'), withDigits(source.said)) ?? '')
            : quoted(raw('text'), source.said),
  };
  // Aytilmagan so'z qo'shilgan bo'lak jimgina tushib qolmasin: karta chala
  // yoki boshqacha ma'noda chiqardi.
  const foreign = (Object.keys(slots) as Slot[]).filter(
    (k) => raw(k) && !slots[k],
  );
  if (foreign.length) {
    return {
      reason: `Xodim aytmagan so‘z qo‘shilgan: ${foreign.join(', ')}. Matnni xodim gapidan uzluksiz ko‘chirib qayta chaqiring; aytilmagan bo‘lsa, xodimdan so‘rang`,
    };
  }
  const missing = rule.need.filter((k) => !slots[k]);
  if (kind === 'message_customer' && !slots.order && !slots.person) {
    missing.unshift('person');
  }
  if (missing.length) {
    return {
      reason: `Yetishmayapti: ${missing.map((k) => SLOT_UZ[k]).join(', ')}. Suhbatda yoki ma’lumotda bo‘lsa, toping; bo‘lmasa, xodimdan faqat shuni so‘rang`,
    };
  }
  return {
    command: rule.command(slots).replace(/\s+/g, ' ').trim(),
    type: rule.type,
    kind,
  };
}

/**
 * «Yozib bera olasanmi», «qo'ya olasizmi», «yozolasanmi» — odobli BUYRUQ yoki
 * imkoniyat savoli. Buyruq shakliga keltiriladi: «yozib ber», «qo'y», «yoz».
 */
const CAN_YOU =
  /(?<!\p{L})([\p{L}‘'`’ʻ]{2,}?)(?:[ayайя]\s*)?(?:ol(?:a|ay)(?:san|siz|sizlar)\s?mi|ол(?:а|ай)(?:сан|сиз|сизлар)\s?ми)(?!\p{L})\s*\??/iu;

export function politeCommand(message: string): {
  text: string;
  polite: boolean;
} {
  const m = CAN_YOU.exec(message);
  // «Bilib olasanmi», «sotib olasanmi» — «olmoq» fe'lining o'zi.
  if (!m || /(ib|ip|иб|ип)$/i.test(m[1]))
    return { text: message, polite: false };
  return {
    text: `${message.slice(0, m.index)}${m[1]}${message.slice(m.index + m[0].length)}`.trim(),
    polite: true,
  };
}

type Lang = 'uz' | 'cyrl' | 'ru' | 'en';
/** Mavzu → amal va namuna: savolga modelsiz, aniq javob. */
const ABILITIES: Array<{
  ask: RegExp;
  /** Ish fe'li: «chiqimlarni AYTA olasanmi» — ma'lumot so'rovi, bu emas. */
  verb: RegExp;
  type: AssistantActionType;
  example: Record<Lang, string>;
}> = [
  {
    ask: /chiqim|xarajat|harajat|расход|expense/,
    verb: /yoz|kirit|qosh|qayd|запис|внес|record|add|write/,
    type: 'record_expense',
    example: {
      uz: '85 ming benzinga ketdi',
      cyrl: '85 минг бензинга кетди',
      ru: 'расход 85 000 на бензин',
      en: 'expense 85 000 for fuel',
    },
  },
  {
    ask: /eslat|напомин|напомни|remind/,
    verb: /eslat|qoy|qosh|напомн|постав|remind|set/,
    type: 'remind_me',
    example: {
      uz: 'ertaga soat 10 da eslat: soliqni to‘lash',
      cyrl: 'эртага соат 10 да эслат: солиқни тўлаш',
      ru: 'напомни завтра в 10:00 оплатить налог',
      en: 'remind me tomorrow at 10:00 to pay the tax',
    },
  },
  {
    ask: /bekor|отмен|cancel/,
    verb: /bekor|отмен|cancel/,
    type: 'cancel_order',
    example: {
      uz: '№ 12 ni bekor qil, mijoz fikridan qaytdi',
      cyrl: '№ 12 ни бекор қил, мижоз фикридан қайтди',
      ru: 'отмени заказ № 12, клиент передумал',
      en: 'cancel order № 12, the customer changed their mind',
    },
  },
  {
    ask: /shoshilinch|срочн|urgent/,
    verb: /qil|belgila|qoy|otkaz|сдел|отмет|make|mark/,
    type: 'mark_urgent',
    example: {
      uz: '№ 12 ni shoshilinch qil',
      cyrl: '№ 12 ни шошилинч қил',
      ru: 'сделай № 12 срочным',
      en: 'make № 12 urgent',
    },
  },
  {
    ask: /haydovchi|водител|driver/,
    verb: /biriktir|tayinla|almashtir|назнач|assign/,
    type: 'assign_driver',
    example: {
      uz: '№ 12 ga Bekzodni biriktir',
      cyrl: '№ 12 га Бекзодни бириктир',
      ru: 'назначь водителя Бекзода на № 12',
      en: 'assign driver Bekzod to № 12',
    },
  },
  {
    ask: /mijoz\S*\s+(?:\S+\s+)?(?:xabar|sms|yoz)|сообщен\S* клиент|message (?:a |the )?customer/,
    verb: /yubor|yoz|ayt|отправ|напис|send|message|write/,
    type: 'message_customer',
    example: {
      uz: '№ 12 mijoziga yoz: tushdan keyin boramiz',
      cyrl: '№ 12 мижозига ёз: тушдан кейин борамиз',
      ru: 'напиши клиенту № 12: приедем после обеда',
      en: 'message the customer of № 12: we will come after lunch',
    },
  },
  {
    ask: /(?:xodim|ishchi)\S*ga(?![a-z])|xabar|vazifa|topshiriq|сообщени|задани|message|task/,
    verb: /ber|yubor|yoz|ayt|qoy|отправ|напис|дать|send|give|message/,
    type: 'message_staff',
    example: {
      uz: 'Umidga ayt: ertaga soat 8 da kelsin',
      cyrl: 'Умидга айт: эртага соат 8 да келсин',
      ru: 'напиши Умиду: приходи завтра в 8',
      en: 'send a message to Umid: come at 8 tomorrow',
    },
  },
  {
    ask: /buyurtma|zakaz|заказ|order/,
    verb: /(?<![a-z])och|yarat|kirit|qosh|rasmiy|откр|созда|оформ|open|create/,
    type: 'create_order_draft',
    example: {
      uz: 'yangi buyurtma och: Aziz, 90 123 45 67, 2 ta gilam, ertaga soat 14 da',
      cyrl: 'янги буюртма оч: Азиз, 90 123 45 67, 2 та гилам, эртага соат 14 да',
      ru: 'открой новый заказ: Азиз, 90 123 45 67, 2 ковра, завтра в 14:00',
      en: 'create a new order: Aziz, 90 123 45 67, 2 carpets, tomorrow at 14:00',
    },
  },
];

const CAN_YOU_RU_EN =
  /(?:можешь|умеешь|сможешь|можете)(?![а-яё])|(?<![a-z])can you(?![a-z])/i;

const CAN_YES: Record<Lang, (e: string) => string> = {
  uz: (e) =>
    `Ha, qila olaman. Shunday yozing yoki ayting: «${e}». Tasdiq kartasi chiqadi, «Bajarish» ni bossangiz bajariladi.`,
  cyrl: (e) =>
    `Ҳа, қила оламан. Шундай ёзинг ёки айтинг: «${e}». Тасдиқ картаси чиқади, «Бажариш» ни боссангиз бажарилади.`,
  ru: (e) =>
    `Да, могу. Напишите или скажите так: «${e}». Появится карточка, нажмите «Выполнить», и всё будет сделано.`,
  en: (e) =>
    `Yes, I can. Type or say: “${e}”. A card appears; press “Do it” and it is done.`,
};
const MONEY_OFF: Record<Lang, string> = {
  uz: 'Buni qila olaman, lekin AI orqali pul amallari korxonangizda o‘chiq. Rahbar uni «Sozlamalar → AI yordamchi» da yoqadi.',
  cyrl: 'Буни қила оламан, лекин AI орқали пул амаллари корхонангизда ўчиқ. Раҳбар уни «Созламалар → AI ёрдамчи» да ёқади.',
  ru: 'Я это умею, но денежные действия через AI в вашей компании выключены. Руководитель включает их в «Настройки → AI-помощник».',
  en: 'I can do this, but money actions through AI are switched off in your company. The owner turns them on in “Settings → AI assistant”.',
};
const CAN_NO: Record<Lang, string> = {
  uz: 'Bu ishga sizning huquqingiz yo‘q. Kerak bo‘lsa, rahbaringizga ayting.',
  cyrl: 'Бу ишга сизнинг ҳуқуқингиз йўқ. Керак бўлса, раҳбарингизга айтинг.',
  ru: 'У вас нет права на это действие. Если нужно, обратитесь к руководителю.',
  en: 'You do not have permission for this. If you need it, ask your manager.',
};

/**
 * «Chiqim yoza olasanmi?» — imkoniyat savoli, tafsilotsiz. Modelsiz: chegara
 * tugaganda ham, model yanglishganda ham javob rost. Tafsiloti bo'lsa
 * (raqam, ism) — `null`, u buyruq (`politeCommand`).
 */
export function abilityOf(message: string): AssistantActionType | null {
  if (/\d/.test(message) || message.trim().split(/\s+/).length > 7) return null;
  const { polite } = politeCommand(message);
  if (!polite && !CAN_YOU_RU_EN.test(message)) return null;
  // «Umidga ayta olasanmi, …» — kimga ekani aytilgan: buyruq.
  if (/[,:]/.test(message)) return null;
  if (
    matchesAny(
      /haqida|royxat|hisobot|bugungi|korsat|kechagi|про |about/,
      message,
    )
  )
    return null;
  return (
    ABILITIES.find(
      (a) => matchesAny(a.ask, message) && matchesAny(a.verb, message),
    )?.type ?? null
  );
}

export function abilityAnswer(
  type: AssistantActionType,
  state: 'yes' | 'money_off' | 'no',
  lang: Lang,
): string {
  if (state === 'no') return CAN_NO[lang];
  if (state === 'money_off') return MONEY_OFF[lang];
  const example = ABILITIES.find((a) => a.type === type)!.example[lang];
  return CAN_YES[lang](example);
}
