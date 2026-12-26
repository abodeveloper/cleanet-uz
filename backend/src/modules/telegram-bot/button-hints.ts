import { inScript, looseText } from '../customer-bot-ai/customer-bot-ai-rules';
import type { TelegramInlineButton } from './telegram-api.service';
import { L, withBotLocale } from './telegram-locale';

/**
 * AI javobi ostidagi tugma izohsiz chiqmaydi (egasi, 2026-12-26: «birdaniga
 * tugmalar chiqib qolyapti-ku, hech nima demay»). Buyurtmaning ikki yo'li bor —
 * shu chatga yozish va Kabinet formasi — mijoz ikkalasini ham bilsin.
 * Gapni model emas, SERVER qo'shadi: qaysi tugma chiqqanini faqat u biladi.
 */
type HintKind = 'order' | 'prices' | 'orders' | 'account' | 'contact' | 'pay';

/** Emoji tugmaning o'zida qoladi, gap ichida faqat nomi. */
const named = (text: string) =>
  `«${text.replace(/^[^\p{L}\p{N}]+/u, '').trim()}»`;

/** To'liq — suhbatda bir marta; summa aytilgan bo'lsa buyum qayta so'ralmaydi. */
export const orderWaysText = (
  button: string,
  known: boolean,
  /** Javobning o'zi manzilni so'ragan — ikkinchi marta so'ralmaydi. */
  asked = false,
): string =>
  asked
    ? L(
        `Buyurtmani shu yerga yozib berishingiz mumkin. Yoki pastdagi ${named(button)} tugmasini bosib, o‘zingiz to‘ldiring.`,
        `Заказ можно оформить прямо в этом чате. Или нажмите ${named(button)} ниже и заполните сами.`,
      )
    : known
      ? L(
          `Buyurtmani shu yerning o‘zida berishingiz mumkin: manzilingizni yozing, qolganini biz rasmiylashtiramiz. Yoki pastdagi ${named(button)} tugmasini bosib, o‘zingiz to‘ldiring.`,
          `Заказ можно оформить прямо здесь: напишите адрес, остальное сделаем мы. Или нажмите ${named(button)} ниже и заполните сами.`,
        )
      : L(
          `Buyurtmani shu yerning o‘zida berishingiz mumkin: nima yuvdirishingizni va manzilingizni yozing, qolganini biz rasmiylashtiramiz. Yoki pastdagi ${named(button)} tugmasini bosib, o‘zingiz to‘ldiring.`,
          `Заказ можно оформить прямо здесь: напишите, что почистить, и адрес, остальное сделаем мы. Или нажмите ${named(button)} ниже и заполните сами.`,
        );

const orderShortText = (button: string) =>
  L(
    `Buyurtma uchun manzilingizni shu yerga yozing yoki ${named(button)} tugmasini bosing.`,
    `Для заказа напишите адрес сюда или нажмите ${named(button)}.`,
  );

export const pricesHintText = (button: string): string =>
  L(
    `Summani o‘zingiz hisoblab ko‘rmoqchi bo‘lsangiz, pastdagi ${named(button)} tugmasini bosing.`,
    `Чтобы посчитать сумму самостоятельно, нажмите ${named(button)} ниже.`,
  );

function hintText(kind: Exclude<HintKind, 'order'>, button: string): string {
  switch (kind) {
    case 'prices':
      return pricesHintText(button);
    case 'orders':
      return L(
        `Buyurtmalaringiz holatini pastdagi ${named(button)} tugmasida ko‘rasiz.`,
        `Статус заказов — по кнопке ${named(button)} ниже.`,
      );
    case 'account':
      return L(
        `Qarz va to‘lovlaringizni pastdagi ${named(button)} tugmasida ko‘rasiz.`,
        `Долг и оплаты — по кнопке ${named(button)} ниже.`,
      );
    case 'contact':
      return L(
        `Biz bilan bog‘lanish uchun pastdagi ${named(button)} tugmasini bosing.`,
        `Чтобы связаться с нами, нажмите ${named(button)} ниже.`,
      );
    case 'pay':
      return L(
        'To‘lash uchun pastdagi tugmani bosing.',
        'Для оплаты нажмите кнопку ниже.',
      );
  }
}

/** Raqam yozilgan yoki operatorga o'tgan javobda «Aloqa» nima uchun. */
const contactHintText = (button: string, phoneShown: boolean) =>
  phoneShown
    ? L(
        `Boshqa aloqa yo‘llari pastdagi ${named(button)} tugmasida.`,
        `Другие способы связи — по кнопке ${named(button)} ниже.`,
      )
    : L(
        `Tezroq kerak bo‘lsa, pastdagi ${named(button)} tugmasini bosing.`,
        `Если срочно, нажмите ${named(button)} ниже.`,
      );

/**
 * Savol operatorga o'tdi: kim javob beradi va kutmaslik yo'li. Raqami
 * ulanmagan odamga «bog'lanadi» deyilmaydi — operator faqat shu yerga yoza oladi.
 */
export function operatorHintText(o: {
  linked: boolean;
  /** Model «operatorga yetkazdim» deb bo'lgan. */
  told: boolean;
  phone: string | null;
}): string {
  return [
    o.told
      ? ''
      : o.linked
        ? L(
            'Operatorga xabar berdik, u siz bilan bog‘lanadi.',
            'Мы передали вопрос оператору, он свяжется с вами.',
          )
        : L(
            'Operatorga xabar berdik, javobini shu yerga yozadi.',
            'Мы передали вопрос оператору, он ответит здесь.',
          ),
    o.phone
      ? L(
          `Tezroq kerak bo‘lsa, qo‘ng‘iroq qiling: <b>${o.phone}</b>`,
          `Если срочно, позвоните: <b>${o.phone}</b>`,
        )
      : '',
  ]
    .filter(Boolean)
    .join(' ');
}

/** Tugma nima ochadi — manzili yoki `callback_data` sidan. */
function kindOf(b: TelegramInlineButton): HintKind | null {
  if (b.web_app) {
    const path = b.web_app.url.replace(/^.*\/tg\/[^/]+/, '');
    if (path === '/new') return 'order';
    if (path === '/prices') return 'prices';
    if (path === '/orders') return 'orders';
    return path === '' ? 'account' : null;
  }
  const cb = b.callback_data ?? '';
  if (cb.startsWith('ai:')) return cb.slice(3) as HintKind;
  return b.url || cb.startsWith('pay:') ? 'pay' : null;
}

/**
 * Javob ostidagi tugmalar va ularni tushuntiradigan gap.
 *  - Buyurtma tugmasi: ikki yo'l to'liq bir marta aytiladi. Keyin tugma faqat
 *    YANGI summa bilan, qisqa gap bilan chiqadi — har javobda bir xil gap
 *    takrorlansa mijoz o'qimay qo'yadi, jim tugma esa taqiqlangan.
 *  - Model tugma nomini o'zi aytgan bo'lsa gap takrorlanmaydi.
 */
export function explainButtons(input: {
  rows: TelegramInlineButton[][];
  answer: string;
  /** Buyum ma'lum (summa bor yoki mijoz aytgan) — qayta so'ralmaydi. */
  known?: boolean;
  /** Shu javobda yangi summa bor (takrori chiqarilmaydi — `notRepeated`). */
  priced: boolean;
  operator?: boolean;
  /** Telefon shu javobning o'zida yozilgan. */
  phoneShown?: boolean;
  orderWaySaid: boolean;
}): { rows: TelegramInlineButton[][]; hints: string[] } {
  const quiet = input.orderWaySaid && !input.priced;
  const rows = input.rows
    .map((row) => row.filter((b) => !(quiet && kindOf(b) === 'order')))
    .filter((row) => row.length);
  const said = looseText(input.answer);
  const hints: string[] = [];
  const seen = new Set<HintKind>();
  for (const b of rows.flat()) {
    const kind = kindOf(b);
    if (!kind || seen.has(kind)) continue;
    seen.add(kind);
    if (kind === 'order') {
      hints.push(
        input.orderWaySaid
          ? orderShortText(b.text)
          : orderWaysText(
              b.text,
              input.priced || !!input.known,
              /manzil|манзил|адрес/i.test(input.answer),
            ),
      );
    } else if (kind === 'contact' && (input.phoneShown || input.operator)) {
      hints.push(contactHintText(b.text, !!input.phoneShown));
    } else if (!said.includes(looseText(named(b.text)))) {
      hints.push(hintText(kind, b.text));
    }
  }
  return { rows, hints };
}

/** Gapning tugma nomidan oldingi qismi — tarixda shu bilan taniladi. */
const starts = (texts: (() => string)[]): string[] =>
  (['uz', 'ru'] as const).flatMap((locale) =>
    withBotLocale(locale, () => texts.map((t) => t())).flatMap((t) => {
      const head = t.split(/[«<]/)[0];
      return locale === 'uz'
        ? [looseText(head), looseText(inScript(head, 'uz-cyrl'))]
        : [looseText(head)];
    }),
  );
const ORDER_STARTS = starts([
  () => orderWaysText('', true),
  () => orderWaysText('', false),
  () => orderWaysText('', false, true),
]);
const OPERATOR_STARTS = starts([
  () => operatorHintText({ linked: true, told: false, phone: null }),
  () => operatorHintText({ linked: false, told: false, phone: null }),
  () => operatorHintText({ linked: true, told: true, phone: '-' }),
]);
const HINT_STARTS = [
  ...OPERATOR_STARTS,
  ...ORDER_STARTS,
  ...starts([
    () => orderShortText(''),
    () => contactHintText('', true),
    () => contactHintText('', false),
    ...(['prices', 'orders', 'account', 'contact', 'pay'] as const).map(
      (kind) => () => hintText(kind, ''),
    ),
  ]),
];
const startsWithAny = (line: string, list: string[]) => {
  const l = looseText(line);
  return list.some((s) => l.startsWith(s));
};

/** Shu suhbatda ikki yo'l aytilganmi (oxirgi javoblarda). */
export const orderWaysSaid = (text: string): boolean =>
  text.split('\n').some((line) => startsWithAny(line, ORDER_STARTS));

/** «Operatorga xabar berdik» yaqinda aytilgan — har javobda takrorlanmaydi. */
export const operatorToldIn = (text: string): boolean =>
  text.split('\n').some((line) => startsWithAny(line, OPERATOR_STARTS));

/**
 * AI xotirasidan bu qatorlar olinadi: model ularni o'z gapi deb takrorlardi va
 * mijoz bir gapni ikki marta o'qirdi.
 */
export const withoutButtonHints = (text: string): string =>
  text
    .split('\n')
    .filter((line) => !line.trim() || !startsWithAny(line, HINT_STARTS))
    .join('\n')
    .trim();
