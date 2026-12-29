import { parseApproval } from './approval-rules';
import { asksActionResult, cardSettled } from './card-result';
import { extractOrderRef } from '../tools/assistant-message.util';
import type { GeminiTurn } from '../gemini.client';
import {
  extractUzPhone,
  foldText,
  isQuestionLike,
  matchesAny,
  stripPhones,
} from './action-text.util';
import {
  ALERT_STOP_INTENT,
  URGENT_CLEAR_INTENT,
  URGENT_INTENT,
  WATCH_INTENT,
} from './assistant-actions';
import {
  namesSomeone,
  phoneSaidWith,
  samePersonSaid,
  talkedOrder,
} from './order-subject';
import { isMoneyCommand, parseMoneyAmounts } from './money-action-rules';
import { parseWindow } from './action-when';
import { parseMetricWatch } from './metric-watch-rules';
import {
  isOrderCorrection,
  isSkipAnswer,
  fixRequestOf,
  isYes,
  unknownFields,
} from './order-intake-rules';
import {
  createOrderAt,
  isCancelOrderCommand,
  isCreateOrderCommand,
  looksLikeNewOrder,
  nameAnswerOf,
  nameTokens,
} from './order-action-rules';

/**
 * MODELSIZ bajariladigan buyruqlar — pul, buyurtma ochish, bekor qilish.
 * Bitta joyda aniqlanadi: chat (javob shabloni) va taklif (`propose`) bir xil
 * qaror qilsin. Ilgari ikkalasi alohida edi va «№ 12 izohiga yoz: 200 000
 * to'landi» chiqim kartasini ochardi.
 */
export type DirectCommandKind = 'money' | 'create_order' | 'cancel_order';

/** Yetishmagan bitta narsa — karta o'rniga savol; javobi keyingi xabarda. */
export const ASK_IDS = [
  'create_confirm',
  'create_customer',
  'create_not_found',
  'create_many',
  'create_name',
  'create_phone',
  'create_details',
  'create_time',
  'create_ready',
  'create_fix_time',
  'create_fix_address',
  'create_fix_phone',
  'create_fix',
  'stopped',
  'cancel_order',
  'cancel_reason',
  'money_amount',
  'money_debtor',
  'money_link_order',
] as const;
export type AskId = (typeof ASK_IDS)[number];
export type AskLang = 'uz' | 'cyrl' | 'ru' | 'en';

const ASK_TEXT: Record<AskId, Record<AskLang, string>> = {
  stopped: {
    uz: 'Xo‘p, to‘xtatdim. Tasdiqlanmagan karta hech narsa yozmaydi.',
    cyrl: 'Хўп, тўхтатдим. Тасдиқланмаган карта ҳеч нарса ёзмайди.',
    ru: 'Хорошо, остановился. Неподтверждённая карточка ничего не записывает.',
    en: 'OK, stopped. A card you did not confirm records nothing.',
  },
  // Birinchi gap o'zgarsa `CONFIRM_HEADS` ham o'zi ergashadi.
  create_confirm: {
    uz: 'Yangi buyurtma ochaymi? «Ha» desangiz, aytganlaringizdan karta tayyorlayman.',
    cyrl: 'Янги буюртма очайми? «Ҳа» десангиз, айтганларингиздан карта тайёрлайман.',
    ru: 'Открыть новый заказ? Ответьте «да», и я подготовлю карточку из того, что вы сказали.',
    en: 'Shall I open a new order? Say “yes” and I will prepare a card from what you told me.',
  },
  create_fix: {
    uz: 'Nimasini va qanday o‘zgartiramiz? Masalan: «vaqti 13:00», «manzili Chilonzor 5» yoki «raqami 90 123 45 67».',
    cyrl: 'Нимасини ва қандай ўзгартирамиз? Масалан: «вақти 13:00», «манзили Чилонзор 5» ёки «рақами 90 123 45 67».',
    ru: 'Что и как изменить? Например: «время 13:00», «адрес Чиланзар 5» или «номер 90 123 45 67».',
    en: 'What should change, and to what? For example: “time 13:00”, “address Chilonzor 5” or “phone 90 123 45 67”.',
  },
  create_fix_time: {
    uz: 'Qaysi vaqtga o‘zgartiramiz? Masalan: «13:00» yoki «ertaga tushdan keyin».',
    cyrl: 'Қайси вақтга ўзгартирамиз? Масалан: «13:00» ёки «эртага тушдан кейин».',
    ru: 'На какое время изменить? Например: «13:00» или «завтра после обеда».',
    en: 'What is the new time? For example: “13:00” or “tomorrow afternoon”.',
  },
  create_fix_address: {
    uz: 'Yangi manzil qanday? Tuman, ko‘cha yoki mo‘ljalni yozing.',
    cyrl: 'Янги манзил қандай? Туман, кўча ёки мўлжални ёзинг.',
    ru: 'Какой новый адрес? Напишите район, улицу или ориентир.',
    en: 'What is the new address? Type the district, street or a landmark.',
  },
  create_fix_phone: {
    uz: 'To‘g‘ri telefon raqamini yozing — 9 ta raqam, masalan 90 123 45 67.',
    cyrl: 'Тўғри телефон рақамини ёзинг — 9 та рақам, масалан 90 123 45 67.',
    ru: 'Напишите верный номер — 9 цифр, например 90 123 45 67.',
    en: 'Type the correct phone number — 9 digits, for example 90 123 45 67.',
  },
  create_customer: {
    uz: 'Kimga buyurtma ochamiz? Mijozning telefon raqamini yoki ism-familiyasini yozing.',
    cyrl: 'Кимга буюртма очамиз? Мижознинг телефон рақамини ёки исм-фамилиясини ёзинг.',
    ru: 'Кому открываем заказ? Напишите телефон или имя и фамилию клиента.',
    en: 'Who is the order for? Type the customer’s phone number or full name.',
  },
  create_not_found: {
    uz: 'Bunday ismli mijoz topilmadi. Telefon raqamini yozing — bazada bo‘lmasa, yangi mijoz ochamiz.',
    cyrl: 'Бундай исмли мижоз топилмади. Телефон рақамини ёзинг — базада бўлмаса, янги мижоз очамиз.',
    ru: 'Клиент с таким именем не найден. Напишите телефон — если его нет в базе, добавим нового клиента.',
    en: 'No customer with that name. Type the phone number — if it is new, we will add the customer.',
  },
  create_many: {
    uz: 'Bir nechta mijoz mos keldi. Keraklisining telefon raqamini yoki oxirgi 4 raqamini yozing:',
    cyrl: 'Бир нечта мижоз мос келди. Кераклисининг телефон рақамини ёки охирги 4 рақамини ёзинг:',
    ru: 'Подходит несколько клиентов. Напишите телефон нужного или последние 4 цифры:',
    en: 'Several customers match. Type the phone number of the right one, or its last 4 digits:',
  },
  create_name: {
    uz: 'Mijozning ismi bazada yo‘q. Ismini yozing, bilmasangiz «bilmayman» deng.',
    cyrl: 'Мижознинг исми базада йўқ. Исмини ёзинг, билмасангиз «билмайман» денг.',
    ru: 'Имени клиента нет в базе. Напишите имя, а если не знаете — ответьте «не знаю».',
    en: 'The customer’s name is not on file. Type the name, or say “I don’t know”.',
  },
  create_phone: {
    uz: 'Telefon raqami to‘liq emasga o‘xshaydi. To‘g‘ri raqamni yozing — 9 ta raqam, masalan 90 123 45 67:',
    cyrl: 'Телефон рақами тўлиқ эмасга ўхшайди. Тўғри рақамни ёзинг — 9 та рақам, масалан 90 123 45 67:',
    ru: 'Похоже, номер телефона неполный. Напишите верный номер — 9 цифр, например 90 123 45 67:',
    en: 'The phone number looks incomplete. Type the right one — 9 digits, for example 90 123 45 67:',
  },
  create_details: {
    uz: 'Yana shularni bilsangiz, bitta xabarda yozing. Bilmasangiz «bilmayman» deng — buyurtma baribir ochiladi.',
    cyrl: 'Яна шуларни билсангиз, битта хабарда ёзинг. Билмасангиз «билмайман» денг — буюртма барибир очилади.',
    ru: 'Если знаете, напишите одним сообщением. Если нет — ответьте «не знаю», заказ всё равно откроется.',
    en: 'If you know these, type them in one message. If not, say “I don’t know” — the order will be opened anyway.',
  },
  create_time: {
    uz: 'Aytilgan vaqt o‘tib ketgan yoki bunday sana yo‘q. Qachonga yozamiz? Masalan: «ertaga 10 dan 13 gacha». Bilmasangiz «bilmayman» deng.',
    cyrl: 'Айтилган вақт ўтиб кетган ёки бундай сана йўқ. Қачонга ёзамиз? Масалан: «эртага 10 дан 13 гача». Билмасангиз «билмайман» денг.',
    ru: 'Это время уже прошло или такой даты нет. На когда записать? Например: «завтра с 10 до 13». Если не знаете — ответьте «не знаю».',
    en: 'That time has passed or the date does not exist. When should it be? For example: “tomorrow between 10 and 13”. If unsure, say “I don’t know”.',
  },
  create_ready: {
    uz: 'Buyurtma kartasi tayyor — tekshirib, «Bajarish» ni bosing. Bosilmaguncha hech narsa yozilmaydi. Biror joyi boshqacha bo‘lsa, shunchaki yozing: «vaqti ertaga 15:00» yoki «manzili Chilonzor 5».',
    cyrl: 'Буюртма картаси тайёр — текшириб, «Бажариш» ни босинг. Босилмагунча ҳеч нарса ёзилмайди. Бирор жойи бошқача бўлса, шунчаки ёзинг: «вақти эртага 15:00» ёки «манзили Чилонзор 5».',
    ru: 'Карточка заказа готова — проверьте и нажмите «Выполнить». Пока не нажмёте, ничего не записывается. Если что-то не так, просто напишите: «время завтра 15:00» или «адрес Чиланзар 5».',
    en: 'The order card is ready — check it and press “Do it”. Nothing is recorded until you press it. If something is different, just type it: “time tomorrow 15:00” or “address Chilonzor 5”.',
  },
  cancel_order: {
    uz: 'Qaysi buyurtmani bekor qilamiz? Raqamini yozing (masalan № 12).',
    cyrl: 'Қайси буюртмани бекор қиламиз? Рақамини ёзинг (масалан № 12).',
    ru: 'Какой заказ отменить? Напишите номер (например № 12).',
    en: 'Which order should be cancelled? Type its number (for example № 12).',
  },
  cancel_reason: {
    uz: 'Nega bekor qilinadi? Sababini yozing — u buyurtma tarixida qoladi.',
    cyrl: 'Нега бекор қилинади? Сабабини ёзинг — у буюртма тарихида қолади.',
    ru: 'Почему отменяем? Напишите причину — она останется в истории заказа.',
    en: 'Why is it cancelled? Type the reason — it stays in the order history.',
  },
  money_amount: {
    uz: 'Qancha? Summani yozing (masalan 85 000 yoki 85 ming).',
    cyrl: 'Қанча? Суммани ёзинг (масалан 85 000 ёки 85 минг).',
    ru: 'Сколько? Напишите сумму (например 85 000 или 85 тыс).',
    en: 'How much? Type the amount (for example 85 000).',
  },
  money_debtor: {
    uz: 'Kimning qarzi? Mijozning ismini, telefonini yoki buyurtma raqamini yozing.',
    cyrl: 'Кимнинг қарзи? Мижознинг исмини, телефонини ёки буюртма рақамини ёзинг.',
    ru: 'Чей долг? Напишите имя, телефон клиента или номер заказа.',
    en: 'Whose debt? Type the customer’s name, phone or an order number.',
  },
  money_link_order: {
    uz: 'Qaysi buyurtmaga havola yuboramiz? Raqamini yozing (masalan № 12).',
    cyrl: 'Қайси буюртмага ҳавола юборамиз? Рақамини ёзинг (масалан № 12).',
    ru: 'Для какого заказа отправить ссылку? Напишите номер (например № 12).',
    en: 'Which order is the link for? Type its number (for example № 12).',
  },
};

export function askLang(locale: string): AskLang {
  if (locale.includes('cyrl')) return 'cyrl';
  if (locale.startsWith('ru')) return 'ru';
  return locale.startsWith('en') ? 'en' : 'uz';
}

/** Bitta savolda so'raladigan tafsilotlar — faqat YETISHMAYOTGANI chiqadi. */
export const DETAIL_KEYS = ['items', 'address', 'pickup', 'visit'] as const;
export type DetailKey = (typeof DETAIL_KEYS)[number];

const DETAIL_TEXT: Record<DetailKey, Record<AskLang, string>> = {
  items: {
    uz: 'Nima yuviladi? Masalan, 3 ta gilam. O‘lchami shart emas — qabulda o‘lchanadi.',
    cyrl: 'Нима ювилади? Масалан, 3 та гилам. Ўлчами шарт эмас — қабулда ўлчанади.',
    ru: 'Что стираем? Например, 3 ковра. Размер не нужен — измерим при приёме.',
    en: 'What is being washed? For example, 3 carpets. No sizes needed — they are measured at intake.',
  },
  address: {
    uz: 'Manzil qayerda? Tuman, ko‘cha yoki mo‘ljal.',
    cyrl: 'Манзил қаерда? Туман, кўча ёки мўлжал.',
    ru: 'Какой адрес? Район, улица или ориентир.',
    en: 'What is the address? District, street or a landmark.',
  },
  pickup: {
    uz: 'Qachon olib ketamiz? Masalan, ertaga 14 gacha.',
    cyrl: 'Қачон олиб кетамиз? Масалан, эртага 14 гача.',
    ru: 'Когда забрать? Например, завтра до 14.',
    en: 'When should we pick it up? For example, tomorrow by 14:00.',
  },
  visit: {
    uz: 'Qachon boramiz? Kun va soatini yozing, masalan ertaga soat 10 da.',
    cyrl: 'Қачон борамиз? Кун ва соатини ёзинг, масалан эртага соат 10 да.',
    ru: 'Когда приехать? Напишите день и час, например завтра в 10.',
    en: 'When should we come? Day and hour, for example tomorrow at 10:00.',
  },
};

/** Bosiladigan tayyor javoblar — terish shart bo'lmasin. */
const CHIP: Record<
  'skip' | 'today' | 'tomorrow' | 'yes' | 'no',
  Record<AskLang, string>
> = {
  yes: { uz: 'Ha, och', cyrl: 'Ҳа, оч', ru: 'Да, открой', en: 'Yes, open it' },
  no: { uz: 'Yo‘q', cyrl: 'Йўқ', ru: 'Нет', en: 'No' },
  skip: {
    uz: 'Bilmayman, shundayligicha och',
    cyrl: 'Билмайман, шундайлигича оч',
    ru: 'Не знаю, открой так',
    en: 'I don’t know, open it as is',
  },
  today: {
    uz: 'Bugun kun davomida',
    cyrl: 'Бугун кун давомида',
    ru: 'Сегодня в течение дня',
    en: 'Today, any time',
  },
  tomorrow: {
    uz: 'Ertaga kun davomida',
    cyrl: 'Эртага кун давомида',
    ru: 'Завтра в течение дня',
    en: 'Tomorrow, any time',
  },
};

export type Ask = {
  id: AskId;
  options?: string[];
  /** `create_details` — nima yetishmayapti. */
  missing?: DetailKey[];
};

export function askText(ask: Ask, locale: string): string {
  const lang = askLang(locale);
  const head = ASK_TEXT[ask.id][lang];
  const list = ask.missing?.length
    ? ask.missing.map((k) => DETAIL_TEXT[k][lang])
    : ask.options;
  return list?.length
    ? `${head}\n${list.map((o) => `- ${o}`).join('\n')}`
    : head;
}

export function askSuggestions(ask: Ask, locale: string): string[] {
  const lang = askLang(locale);
  if (ask.id === 'create_many' || ask.id === 'money_debtor') {
    return ask.options ?? [];
  }
  if (ask.id === 'create_confirm') return [CHIP.yes[lang], CHIP.no[lang]];
  if (ask.id !== 'create_details' && ask.id !== 'create_time') return [];
  // Kun tugmasi faqat VAQT so'ralganda: manzil ham kerak bo'lsa, tugma
  // uni o'tkazib yuborardi.
  const onlyTime =
    ask.id === 'create_time' ||
    (ask.missing?.length === 1 && ask.missing[0] === 'pickup');
  return [
    ...(onlyTime ? [CHIP.today[lang], CHIP.tomorrow[lang]] : []),
    CHIP.skip[lang],
  ];
}

/** «Yangi buyurtma ochaymi?» ni MODEL ham o'z javobida so'raydi (prompt, 5-qoida). */
const CONFIRM_HEADS = Object.values(ASK_TEXT.create_confirm).map(
  (s) => s.split('?')[0] + '?',
);

/** Oldingi javob shu savollardan birimi (til suhbat ichida almashgan bo'lishi mumkin). */
export function askIdOf(text: string): AskId | null {
  return (
    ASK_IDS.find((id) =>
      Object.values(ASK_TEXT[id]).some((s) => text.startsWith(s)),
    ) ?? (CONFIRM_HEADS.some((s) => text.includes(s)) ? 'create_confirm' : null)
  );
}

export type DirectCommand = {
  kind: DirectCommandKind;
  /** Buyruqning o'zi (davomida — boshlang'ich xabar). */
  command: string;
  /** Savolga berilgan javoblar, tartib bilan. */
  answers: Array<{ ask: AskId; text: string }>;
  /** Savol ustida «bekor», «keyin ochamiz» — xodim voz kechdi. */
  stopped?: boolean;
  /** «Unga», «shu mijoz» — oldingi suhbatdan olingan kim/qaysi. */
  context?: {
    phone: string | null;
    name: string | null;
    orderRef: string | null;
  };
};

const ANAPHORA =
  /(?<![a-z])(unga|uning|uni|shunga|shuni|osha|oshanga|shu (mijoz|odam|raqam|buyurtma|zakaz)\S*|bu (mijoz|odam|raqam|buyurtma)\S*)(?![a-z])/;

/** Faqat ishora bo'lsa va oxirgi 2 almashuvdan — uzoq gapdan taxmin qilinmaydi. */
function contextOf(
  command: string,
  history: GeminiTurn[],
): DirectCommand['context'] {
  if (!ANAPHORA.test(foldText(command))) {
    // «Buyurtmani bekor qil» — hozirgina gaplashilgani. Kim aytilgan bo'lsa,
    // buyurtma o'sha odamniki: suhbatdagisi olinmaydi.
    const orderRef =
      isCancelOrderCommand(command) && !namesSomeone(command)
        ? talkedOrder(history)
        : null;
    const phone = isCreateOrderCommand(command)
      ? phoneSaidWith(command, history)
      : null;
    return orderRef || phone ? { phone, name: null, orderRef } : undefined;
  }
  const recent = history.slice(-4).reverse();
  const first = <T>(f: (t: string) => T | null): T | null => {
    for (const t of recent) {
      const v = f(t.text);
      if (v) return v;
    }
    return null;
  };
  return {
    phone: first(extractUzPhone),
    // Javobda BITTA narsa tilga olingan bo'lsagina «u» — o'sha.
    name: first((t) => {
      const refs = /\(Javobda tilga olingan: ([^)]*)\)/.exec(t)?.[1];
      return refs && !/[,\d]/.test(refs) ? refs : null;
    }),
    orderRef: first((t) => {
      const all = new Set([...t.matchAll(/№\s*(\d{1,8})/g)].map((m) => m[1]));
      return all.size === 1 ? [...all][0] : null;
    }),
  };
}

/** Boshqa amalga tegishli gap — ichidagi summa yoki «buyurtma och» matn, buyruq emas. */
const OTHER_ACTION =
  /eslat|(yodimga|esimga) sol|izoh(iga|ga)|izoh\s+(qosh|yoz)|xabar\s+(yubor|yoz)|yozib qoy|(ga|ka|qa)\s+ayt(?![a-z])|biriktir|tayinla|rejalashtir/;

/** «… yozib qo'y» faqat pul gapining oxiridagi so'z bo'lsa; «Umidga yozib qo'y» — xabar. */
function moneyToWrite(message: string): boolean {
  const said = foldText(message);
  if (!/yozib qoy/.test(said) || /(ga|ka|qa|deb)\s+yozib qoy/.test(said)) {
    return false;
  }
  const rest = said.replace(/[\s,]*yozib qoy\S*/, '');
  return (
    !OTHER_ACTION.test(rest) &&
    extractOrderRef(stripPhones(message)) === null &&
    isMoneyCommand(rest) &&
    parseMoneyAmounts(rest).length > 0
  );
}

function baseKind(message: string): DirectCommandKind | null {
  // «85 ming benzin chiqimini tasdiqla» — bor so'rovga qaror, YANGI chiqim emas.
  if (parseApproval(message)) return null;
  const lower = message.toLowerCase();
  // «… buyurtma och, izohiga yoz: it bor» — izoh shu YANGI buyurtmaniki.
  const other = OTHER_ACTION.exec(foldText(stripPhones(message)));
  if (
    other &&
    isCreateOrderCommand(message) &&
    createOrderAt(message) < other.index
  ) {
    return 'create_order';
  }
  // «Benzinga 85 ming berdik, yozib qo'y» — chiqimning o'zi, izoh emas.
  if (moneyToWrite(message)) return 'money';
  if (
    OTHER_ACTION.test(foldText(message)) ||
    /напомни|напиши|коммент|remind|add (a )?note|send (a )?message/.test(
      lower,
    ) ||
    matchesAny(URGENT_INTENT, message) ||
    matchesAny(URGENT_CLEAR_INTENT, message) ||
    matchesAny(ALERT_STOP_INTENT, message)
  ) {
    return null;
  }
  if (isCancelOrderCommand(message)) return 'cancel_order';
  if (isCreateOrderCommand(message)) return 'create_order';
  if (matchesAny(WATCH_INTENT, message)) return null;
  if (!extractOrderRef(message) && parseMetricWatch(message)) return null;
  return isMoneyCommand(message) ? 'money' : null;
}

/** Javob o'rniga boshqa ish so'ralgan: «№ 9 ni shoshilinch qil», «eslat». */
const isOtherWork = (text: string): boolean =>
  extractOrderRef(stripPhones(text)) !== null ||
  /eslat|(yodimga|esimga) sol|biriktir|tayinla|(ga|ka|qa)\s+ayt(?![a-z])/.test(
    foldText(text),
  ) ||
  /напомни|remind/.test(text.toLowerCase());

/** «Bugungi tushum qancha» — tafsilot emas; «qayerdaligini bilmayman» esa javob. */
const asksReport = (text: string): boolean =>
  // «Nechta gilam ekanini bilmayman» — hisobot so'rovi emas, javob.
  unknownFields(text).size === 0 &&
  isQuestionLike(text) &&
  matchesAny(
    /qancha|nechta|kors\S*|royxat|hisobot|сколько|покажи|how (many|much)|show/,
    text,
  );

/**
 * Savolga «bekor qil», «kerak emas», «keyin ochamiz». Modelga borsa «qaysi
 * buyurtmani bekor qilamiz?» deb so'rardi. Bekor qilish SABABI bundan mustasno
 * («kerak emas dedi» — sababning o'zi).
 */
const STOP =
  /^(?:(?:yoq|mayli|xop|нет|no)[\s,]+)?(?:bekor(?:\s+qil\S*)?(?:[\s,]+(?:kerak\s*emas|kerakmas))?|(?:kerak\s*emas|kerakmas)(?:[\s,]+bekor(?:\s+qil\S*)?)?|toxta\S*|shart\s+emas|qoy(?:aver)?|(?:keyin(?:roq)?|hozir\s+emas)(?:\s+(?:och|yarat|qil)\S*)?|отмен\S*|не\s+(?:надо|нужно)|стоп|потом|cancel|stop|never\s*mind)[\s.!]*$/;

/** Savolga javobga o'xshaydimi — aks holda xodim mavzuni almashtirgan. */
function answers(ask: AskId, text: string): boolean {
  if (
    /^(yoq|kerak emas|kerakmas|bekor|toxta|нет|отмена|no|cancel)(?![a-zа-я])/.test(
      foldText(text),
    ) &&
    ask !== 'cancel_reason' &&
    // «Yo'q, bilmayman» tafsilotga javob; «bekor», «kerak emas» — voz kechish.
    // Tayyor kartada «yo'q, vaqti 15:00» — tuzatish.
    !(
      (ask === 'create_details' ||
        ask === 'create_time' ||
        ask === 'create_ready' ||
        ask.startsWith('create_fix')) &&
      /^(yoq|нет|no)(?![a-zа-я])(?!\s*,?\s*(kerak|bekor))/.test(foldText(text))
    )
  )
    return false;
  switch (ask) {
    // Rozilik, tafsilot yoki so'rovning boshqacha qaytarilishi (ovozli suhbat
    // modeli «ha» o'rniga butun gapni takrorlaydi).
    case 'create_confirm':
      return (
        isYes(text) ||
        looksLikeNewOrder(text) ||
        (!isQuestionLike(text) &&
          !isOtherWork(text) &&
          // «Keyinroq, ertaga» — vaqt aytilgani rozilik emas.
          !/^(?:keyin|hozir\s+emas)/.test(foldText(text)) &&
          (isOrderCorrection(text) || /^ha(?![a-z])/.test(foldText(text))))
      );
    case 'create_customer':
    case 'create_not_found':
    case 'create_phone':
    case 'create_many':
      return (
        extractUzPhone(text) !== null ||
        /^\D*\d{4}\D*$/.test(text) ||
        (!isQuestionLike(text) &&
          nameTokens(text).length > 0 &&
          text.split(/\s+/).length <= 6)
      );
    case 'create_name':
      // «Ismi Nodira, Chilonzor 5, ertaga ertalab» — ism bilan qolgani ham.
      return (
        isSkipAnswer(text) ||
        (!isQuestionLike(text) && nameAnswerOf(text) !== null) ||
        (text.split(/\s+/).length <= 40 &&
          !isQuestionLike(text) &&
          nameTokens(text).length > 0)
      );
    case 'create_details':
    case 'create_time':
      return (
        isSkipAnswer(text) ||
        (!text.trim().endsWith('?') && !isOtherWork(text) && !asksReport(text))
      );
    case 'create_ready':
      return (
        isYes(text) ||
        isSkipAnswer(text) ||
        fixRequestOf(text) !== null ||
        (!isQuestionLike(text) && !isOtherWork(text) && isOrderCorrection(text))
      );
    case 'create_fix':
      return (
        fixRequestOf(text) !== null ||
        (!isQuestionLike(text) && !isOtherWork(text) && !asksReport(text))
      );
    case 'create_fix_time':
      return (
        parseWindow(foldText(text), new Date(), true).window !== null ||
        isOrderCorrection(text) ||
        fixRequestOf(text) !== null
      );
    case 'create_fix_address':
      return !isQuestionLike(text) && !asksReport(text);
    case 'create_fix_phone':
      return /\d{3}/.test(text);
    case 'stopped':
      return false;
    case 'cancel_reason':
      return !text.trim().endsWith('?');
    case 'money_amount':
      return parseMoneyAmounts(text).length > 0;
    case 'money_debtor':
      return (
        extractUzPhone(text) !== null ||
        /\d/.test(text) ||
        (!isQuestionLike(text) && text.split(/\s+/).length <= 5)
      );
    case 'cancel_order':
    case 'money_link_order':
      return /^\D{0,25}\d{1,8}\D{0,25}$/.test(text);
  }
}

/** Tugallanmagan buyurtma shuncha xabar ichida davom ettiriladi. */
const RESUME_TURNS = 10;

const startsOrder = (text: string, answer: string | undefined): boolean =>
  baseKind(text) === 'create_order' ||
  (answer !== undefined && askIdOf(answer) === 'create_confirm');

/**
 * Xodim (yoki ovozli suhbat modeli) ochilmagan buyurtma buyrug'ini boshqacha
 * qaytardi: «Akrom Komilovga, Yangiobod 31-uyga och» → «… 93-527-61-91 raqami
 * bilan och». Ilgari har qaytarish buyurtmani boshidan boshlab, aytilgan
 * manzil va vaqtni yo'qotar, AI ularni yana so'rardi (egasi, 2026-12-25).
 * Faqat O'SHA odam bo'lsa va karta hali bosilmagan bo'lsa.
 */
function resumedOrder(
  message: string,
  history: GeminiTurn[],
): DirectCommand | null {
  const from = Math.max(0, history.length - RESUME_TURNS);
  let start = -1;
  for (let i = history.length - 1; i >= from; i--) {
    const { role, text } = history[i];
    if (role !== 'user') {
      // Karta bosilgan yoki bekor qilingan, xodim to'xtatgan — u buyurtma tugagan.
      if (askIdOf(text) === 'stopped' || cardSettled(text)) break;
      continue;
    }
    if (!startsOrder(text, history[i + 1]?.text)) continue;
    // «Ochaymi?» — «ha, yangi buyurtma och»: kimligi hozirgina aytilgan.
    const agreed =
      i === history.length - 2 &&
      askIdOf(history[i + 1].text) === 'create_confirm' &&
      !extractUzPhone(message) &&
      !namesSomeone(message);
    if (!agreed && !samePersonSaid(message, text)) break;
    start = i;
  }
  if (start < 0) return null;

  const chain: DirectCommand['answers'] = [];
  let open: AskId = 'create_customer';
  for (let i = start + 1; i < history.length; i++) {
    const { role, text } = history[i];
    if (role !== 'user') {
      open = askIdOf(text) ?? open;
      continue;
    }
    const before = history[i - 1];
    const ask = before.role === 'user' ? null : askIdOf(before.text);
    if (baseKind(text) === 'create_order') {
      chain.push({ ask: restatedAs(open, text), text });
    } else if (ask && answers(ask, text)) {
      chain.push({ ask, text });
    }
  }
  chain.push({ ask: restatedAs(open, message), text: message });
  const command = history[start].text;
  return {
    kind: 'create_order',
    command,
    answers: chain,
    context: contextOf(message, history) ?? contextOf(command, history),
  };
}

/**
 * Qaytarilgan buyruq qaysi savolga javob: telefoni bo'lsa u KIM ekanini ham
 * aytadi. Karta chiqqan bo'lsa — kartani tuzatish.
 */
const restatedAs = (open: AskId, text: string): AskId =>
  extractUzPhone(text) !== null &&
  !(open === 'create_ready' || open.startsWith('create_fix'))
    ? 'create_not_found'
    : open;

const kindOfAsk = (ask: AskId): DirectCommandKind | null =>
  ask.startsWith('create_')
    ? 'create_order'
    : ask === 'cancel_reason'
      ? 'cancel_order'
      : null;

/** «15 ni o'chir» — bekor qilishda raqam «№» siz ham buyurtma. */
function bareOrder(
  kind: DirectCommandKind,
  text: string,
): DirectCommand['context'] {
  const all = stripPhones(text).match(/(?<!\d)\d{1,8}(?!\d)/g) ?? [];
  return kind === 'cancel_order' && all.length === 1
    ? { phone: null, name: null, orderRef: all[0] }
    : undefined;
}

/**
 * Buyruq yoki AI bergan savolga javob. Zanjir tarixdan tiklanadi: «yangi
 * buyurtma yarat» → «Kimga?» → «901234567» → «Ismini yozing» → «Sardor».
 * Javob mavzudan chetda bo'lsa — oddiy savol yo'li.
 */
export function directCommandOf(
  message: string,
  history: GeminiTurn[] = [],
): DirectCommand | null {
  const kind = baseKind(message);
  if (kind) {
    const resumed =
      kind === 'create_order' ? resumedOrder(message, history) : null;
    if (resumed) return resumed;
    return {
      kind,
      command: message,
      answers: [],
      context: contextOf(message, history),
    };
  }

  // Natija savoli buyurtma suhbatining davomi emas — yangi karta ochilmasin.
  if (asksActionResult(message)) return null;

  const lastTurn = history[history.length - 1];
  const open =
    lastTurn && lastTurn.role !== 'user' ? askIdOf(lastTurn.text) : null;
  if (
    open &&
    open !== 'cancel_reason' &&
    open !== 'stopped' &&
    (STOP.test(foldText(message)) ||
      (open === 'create_confirm' &&
        /^(?:yoq|нет|no|net)[\s.!]*$/.test(foldText(message))))
  ) {
    return {
      kind: 'create_order',
      command: message,
      answers: [],
      stopped: true,
    };
  }

  const chain: DirectCommand['answers'] = [];
  let text = message;
  for (let i = history.length - 1; i >= 1; i -= 2) {
    let ask = history[i].role === 'user' ? null : askIdOf(history[i].text);
    // Orada savol berib oldi («necha pul bo'ladi?») — keyingi aniq tafsilot
    // («manzili Mirobod 5») baribir shu buyurtmaniki.
    if (!ask && i >= 3 && history[i].role !== 'user') {
      const asked = history[i - 1].text;
      const before =
        history[i - 2].role === 'user' ? null : askIdOf(history[i - 2].text);
      if (
        before?.startsWith('create_') &&
        isQuestionLike(asked) &&
        !isQuestionLike(text) &&
        isOrderCorrection(text)
      ) {
        ask = before;
        i -= 2;
      }
    }
    if (!ask || !answers(ask, text) || history[i - 1].role !== 'user')
      return null;
    chain.unshift({ ask, text });
    text = history[i - 1].text;
    // «Yangi buyurtma ochaymi?» — «ha»: undan oldingi gap buyruq bo'ladi.
    // Buyruqni qoida emas, model tushungan bo'lsa (`action-form.ts`) turini
    // berilgan savolning o'zi aytadi — aks holda javob yo'qolardi.
    const k =
      ask === 'create_confirm'
        ? 'create_order'
        : (baseKind(text) ??
          // Zanjirning boshi: undan oldin server savoli yo'q.
          (askIdOf(history[i - 2]?.text ?? '') ? null : kindOfAsk(ask)));
    if (k) {
      // Buyruq avvalroq boshqacha aytilgan bo'lsa — undagi manzil ham kerak.
      const earlier =
        k === 'create_order'
          ? resumedOrder(text, history.slice(0, i - 1))
          : null;
      if (earlier) {
        return { ...earlier, answers: [...earlier.answers, ...chain] };
      }
      return {
        kind: k,
        command: text,
        answers: chain,
        context: contextOf(text, history.slice(0, i - 1)) ?? bareOrder(k, text),
      };
    }
  }
  return null;
}
