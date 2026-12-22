import { extractOrderRef } from '../tools/assistant-message.util';
import type { GeminiTurn } from '../gemini.client';
import {
  extractUzPhone,
  foldText,
  isQuestionLike,
  matchesAny,
} from './action-text.util';
import {
  ALERT_STOP_INTENT,
  URGENT_CLEAR_INTENT,
  URGENT_INTENT,
  WATCH_INTENT,
} from './assistant-actions';
import { isMoneyCommand, parseMoneyAmounts } from './money-action-rules';
import { parseMetricWatch } from './metric-watch-rules';
import {
  isCancelOrderCommand,
  isCreateOrderCommand,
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
  'create_customer',
  'create_not_found',
  'create_many',
  'create_name',
  'cancel_order',
  'cancel_reason',
  'money_amount',
  'money_debtor',
  'money_link_order',
] as const;
export type AskId = (typeof ASK_IDS)[number];
export type AskLang = 'uz' | 'cyrl' | 'ru' | 'en';

const ASK_TEXT: Record<AskId, Record<AskLang, string>> = {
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
    uz: 'Mijozning ismi bazada yo‘q. Ismini yozing — buyurtma shu nomga ochiladi.',
    cyrl: 'Мижознинг исми базада йўқ. Исмини ёзинг — буюртма шу номга очилади.',
    ru: 'Имени клиента нет в базе. Напишите имя — заказ откроется на него.',
    en: 'The customer’s name is not on file. Type the name — the order will be opened for it.',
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

export function askText(
  ask: { id: AskId; options?: string[] },
  locale: string,
): string {
  const head = ASK_TEXT[ask.id][askLang(locale)];
  return ask.options?.length
    ? `${head}\n${ask.options.map((o) => `- ${o}`).join('\n')}`
    : head;
}

/** Oldingi javob shu savollardan birimi (til suhbat ichida almashgan bo'lishi mumkin). */
export function askIdOf(text: string): AskId | null {
  return (
    ASK_IDS.find((id) =>
      Object.values(ASK_TEXT[id]).some((s) => text.startsWith(s)),
    ) ?? null
  );
}

export type DirectCommand = {
  kind: DirectCommandKind;
  /** Buyruqning o'zi (davomida — boshlang'ich xabar). */
  command: string;
  /** Savolga berilgan javoblar, tartib bilan. */
  answers: Array<{ ask: AskId; text: string }>;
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
  if (!ANAPHORA.test(foldText(command))) return undefined;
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
  /eslat|yodimga sol|izoh(iga|ga)|izoh\s+(qosh|yoz)|xabar\s+(yubor|yoz)|yozib qoy|(ga|ka|qa)\s+ayt(?![a-z])|biriktir|tayinla|rejalashtir/;

function baseKind(message: string): DirectCommandKind | null {
  const lower = message.toLowerCase();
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

/** Savolga javobga o'xshaydimi — aks holda xodim mavzuni almashtirgan. */
function answers(ask: AskId, text: string): boolean {
  if (
    /^(yoq|kerak emas|kerakmas|bekor|toxta|нет|отмена|no|cancel)(?![a-zа-я])/.test(
      foldText(text),
    ) &&
    ask !== 'cancel_reason'
  )
    return false;
  switch (ask) {
    case 'create_customer':
    case 'create_not_found':
    case 'create_many':
      return (
        extractUzPhone(text) !== null ||
        /^\D*\d{4}\D*$/.test(text) ||
        (!isQuestionLike(text) &&
          nameTokens(text).length > 0 &&
          text.split(/\s+/).length <= 6)
      );
    case 'create_name':
      return !isQuestionLike(text) && nameAnswerOf(text) !== null;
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
    return {
      kind,
      command: message,
      answers: [],
      context: contextOf(message, history),
    };
  }

  const chain: DirectCommand['answers'] = [];
  let text = message;
  for (let i = history.length - 1; i >= 1; i -= 2) {
    const ask = history[i].role === 'user' ? null : askIdOf(history[i].text);
    if (!ask || !answers(ask, text) || history[i - 1].role !== 'user')
      return null;
    chain.unshift({ ask, text });
    text = history[i - 1].text;
    const k = baseKind(text);
    if (k) {
      return {
        kind: k,
        command: text,
        answers: chain,
        context: contextOf(text, history.slice(0, i - 1)),
      };
    }
  }
  return null;
}
