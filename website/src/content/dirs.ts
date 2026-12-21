import { cyrillize } from '@/lib/cyrillic';
import type { HomeLocale, Locale } from '@/lib/site';
import { getHome, type Block } from './home';
import { MODULES, type ModulePage } from './modules';

/**
 * Yo'nalish sahifalari (`/imkoniyatlar/<slug>`) — bosh sahifadagi 12 blokning
 * davomi. Sarlavha, matn va maket bosh sahifa blokidan, «oldin / Cleanet
 * bilan», imkoniyatlar va savollar — avvalgi modul sahifalarining aniq
 * matnidan (bir nechtasi birlashtirilgan). Kirill nusxa lotindan hosil bo'ladi.
 */
export type DirPage = {
  slug: string;
  block: Block;
  /** Bosh sahifadagi maket: AI blokimi yoki tizim yo'nalishimi. */
  ai: boolean;
  meta: { title: string; description: string };
  problems: { before: string; after: string }[];
  features: { title: string; text: string }[];
  faq: { q: string; a: string }[];
};

type Pick = { from: string; problems?: number[]; features?: number[]; faq?: number[] };
type Own = Record<Locale, Omit<DirPage, 'slug' | 'block' | 'ai'>>;

/** Sahifa → bosh sahifa bloki va matn manbalari. Tartib — bosh sahifadagidek. */
const MAP: { slug: string; block: string; picks?: Pick[]; own?: Own }[] = [
  { slug: 'tahlil', block: 'ai-tahlil', picks: [{ from: 'tahlil' }] },
  { slug: 'ai-sotuvchi', block: 'ai-sotuvchi' },
  { slug: 'ai-yordamchi', block: 'ai-yordamchi', picks: [{ from: 'ai-yordamchi' }] },
  { slug: 'murojaatlar', block: 'murojaatlar', picks: [{ from: 'murojaatlar', faq: [1, 2] }] },
  { slug: 'sex', block: 'sex', picks: [{ from: 'buyurtmalar', problems: [0, 1], features: [0, 1, 2, 5], faq: [1, 2] }, { from: 'qr-yorliq', problems: [0], features: [0, 1, 2, 5], faq: [0, 1] }] },
  { slug: 'logistika', block: 'logistika', picks: [{ from: 'logistika', features: [0, 1, 2, 3, 4, 5] }] },
  { slug: 'mashinalar', block: 'mashinalar', picks: [{ from: 'gps-mashinalar' }] },
  { slug: 'mijozlar', block: 'mijozlar', picks: [{ from: 'mijozlar' }] },
  { slug: 'mijoz-kabineti', block: 'mijoz-kabineti' },
  { slug: 'moliya', block: 'moliya', picks: [{ from: 'kassa-moliya' }] },
  { slug: 'jamoa', block: 'jamoa', picks: [{ from: 'ish-haqi', problems: [0, 2], features: [0, 1, 2, 3], faq: [0, 2] }, { from: 'davomat', problems: [0], features: [0, 1, 2, 5], faq: [0, 1] }] },
  { slug: 'nazorat', block: 'nazorat', picks: [{ from: 'nazorat' }] },
];

const OWN: Record<string, Own> = {
  'ai-sotuvchi': {
    uz: {
      meta: {
        title: "AI sotuvchi: Telegram va Instagram'da mijozga darhol javob | Cleanet",
        description: "Gilam yuvish tsexi uchun AI sotuvchi: mijozga kechasi ham javob beradi, narxni katalogdan hisoblaydi, manzil va vaqtni so'raydi, buyurtma so'rovini operatorga tayyor holda beradi.",
      },
      problems: [
        { before: "Kechasi yozgan mijoz ertalabgacha kutadi va boshqa tsexga ketadi", after: "AI darhol javob beradi va suhbatni buyurtma so'roviga olib boradi" },
        { before: "Operator bir xil savolga kuniga o'nlab marta javob beradi", after: "Narx, muddat, xizmatlar haqidagi savollarni AI o'zi yopadi" },
        { before: "Narxni har kim o'zicha aytadi", after: "Summa faqat sizning katalogingizdan, «yakuniy summa o'lchangandan keyin» deb" },
      ],
      features: [
        { title: 'Narx hisobi', text: "Mijoz o'lchamni yozsa — taxminiy summani katalog bo'yicha server hisoblaydi. AI raqamni o'zi to'qimaydi." },
        { title: "Buyurtma so'rovi", text: "Xizmat, manzil va qulay kunni so'rab, tasdiqlash kartasini chiqaradi. «Yuborish» bilan so'rov «Murojaatlar» ga tushadi." },
        { title: 'Sizning savol-javoblaringiz', text: "Xizmat tavsiflari va korxonaning o'z savol-javoblari bo'yicha gapiradi. Bilmagan savolga «operator aniqlaydi» deydi." },
        { title: 'Mijozni taniydi', text: "Botga ulangan mijozning ochiq buyurtmasi, holati va qarzini biladi — «gilamim qachon tayyor?» ga aniq javob." },
        { title: 'Operator bilan birga', text: "Instagram'da operator yozsa AI jim turadi, «AI'ga qaytarish» bilan qaytadi. Operator kerak bo'lsa — belgi va xabar." },
        { title: 'Nazorat va sarf', text: "Har savol va javob jurnalda, javob bera olmagani sababi bilan. Bir kunlik chegara va oylik sarf rahbarga ko'rinadi." },
      ],
      faq: [
        { q: "AI noto'g'ri narx aytmaydimi?", a: "Summani AI emas, server katalog bo'yicha hisoblaydi. Javobdagi har raqam ma'lumotda bo'lishi tekshiriladi, aks holda javob qayta yoziladi." },
        { q: "Instagram'ni ulash mumkinmi?", a: "Instagram Direct Meta ilovasi orqali ulanadi. Boshqa korxonalar uchun ulanish Meta tasdig'idan keyin ochiladi — demo'da holatini aytamiz." },
        { q: "AI'ni o'chirib qo'ysa bo'ladimi?", a: "Ha. Telegram va Instagram uchun alohida o'chirgich bor. O'chiq bo'lsa bot odatdagidek tugmalar bilan ishlaydi." },
      ],
    },
    ru: {
      meta: {
        title: 'AI-продавец: мгновенный ответ клиенту в Telegram и Instagram | Cleanet',
        description: 'AI-продавец для цеха мойки ковров: отвечает клиенту даже ночью, считает цену по каталогу, спрашивает адрес и время, передаёт оператору готовую заявку.',
      },
      problems: [
        { before: 'Клиент, написавший ночью, ждёт до утра и уходит в другой цех', after: 'AI сразу отвечает и доводит разговор до заявки' },
        { before: 'Оператор десятки раз в день отвечает на одно и то же', after: 'Вопросы о цене, сроках и услугах AI закрывает сам' },
        { before: 'Цену каждый называет по-своему', after: 'Сумма только из вашего каталога, с пометкой «итог после замера»' },
      ],
      features: [
        { title: 'Расчёт цены', text: 'Клиент пишет размер — примерную сумму по каталогу считает сервер. AI не придумывает цифры.' },
        { title: 'Заявка на заказ', text: 'Спрашивает услугу, адрес и удобный день и показывает карточку подтверждения. После «Отправить» заявка попадает в «Обращения».' },
        { title: 'Ваши вопросы и ответы', text: 'Говорит по описаниям услуг и вашим вопросам-ответам. На незнакомый вопрос отвечает «уточнит оператор».' },
        { title: 'Узнаёт клиента', text: 'Знает открытые заказы, статус и долг клиента, подключённого к боту, — точный ответ на «когда будет готов ковёр?».' },
        { title: 'Вместе с оператором', text: 'В Instagram, когда пишет оператор, AI молчит и возвращается кнопкой «Вернуть AI». Нужен оператор — метка и уведомление.' },
        { title: 'Контроль и расходы', text: 'Каждый вопрос и ответ в журнале, неотвеченные — с причиной. Дневной лимит и расход за месяц видит руководитель.' },
      ],
      faq: [
        { q: 'AI не назовёт неверную цену?', a: 'Сумму считает не AI, а сервер по каталогу. Каждое число в ответе проверяется по данным, иначе ответ переписывается.' },
        { q: 'Можно подключить Instagram?', a: 'Instagram Direct подключается через приложение Meta. Для других компаний подключение откроется после проверки Meta — на демо расскажем о статусе.' },
        { q: 'Можно выключить AI?', a: 'Да. Для Telegram и Instagram отдельные переключатели. Если выключен, бот работает как обычно — кнопками.' },
      ],
    },
  },
  'mijoz-kabineti': {
    uz: {
      meta: {
        title: "Mijoz boti va kabineti: buyurtmani kuzatish, Click to'lov, baho | Cleanet",
        description: "Sizning nomingizdagi Telegram bot va kabinet: mijoz buyurtma beradi, gilami qaysi bosqichda ekanini ko'radi, Click orqali to'laydi va baho qo'yadi.",
      },
      problems: [
        { before: "«Gilamim qayerda?» degan qo'ng'iroqlar kun bo'yi", after: "Mijoz bosqichni va tayyor bo'lish kunini kabinetda o'zi ko'radi" },
        { before: "Haydovchi kelishini mijoz bilmaydi", after: "«Haydovchi yo'lga chiqdi» xabari ismi va telefoni bilan" },
        { before: "To'lov faqat naqd va qo'lma-qo'l", after: "Click orqali to'lov — pul to'g'ridan-to'g'ri hisobga" },
      ],
      features: [
        { title: 'Holat xabarlari', text: "Yo'lga chiqdi, buyurtma tayyor, yetkazildi — faqat mijoz uchun yangilik bo'lgan paytda, ortiqcha xabarsiz." },
        { title: 'Kabinet (Mini App)', text: "Faol buyurtmalar bosqich halqasi bilan, chek, qarz, buyurtmalar tarixi va «Buyurtma berish»." },
        { title: "Click to'lov", text: "Mijoz botda yoki kabinetda to'laydi. Xodim kelishgan qism summani ham botga yuborishi mumkin." },
        { title: 'Baho va izoh', text: "Buyurtma yopilganda yulduzlar. Past baho rahbarga darhol keladi va sifat qo'ng'irog'i navbatga chiqadi." },
        { title: "«Ishlarimiz»", text: "Oldin va keyin rasmlari botda va kabinetda — mijoz natijani ko'rib buyurtma beradi." },
        { title: 'Aniq chek', text: "Xizmatlar, chegirma, to'langan va to'lash kerak — chekda, botda va kabinetda bir xil raqam." },
      ],
      faq: [
        { q: "Mijoz ilova o'rnatishi kerakmi?", a: "Yo'q. Hammasi Telegram ichida: bot va undan ochiladigan kabinet." },
        { q: 'Bot kimning nomida bo\'ladi?', a: "Sizning korxonangiz nomida — o'z botingiz, o'z salomlashuvingiz va o'z narxlaringiz bilan." },
        { q: "Botga ulanmagan mijoz-chi?", a: "U bilan operator odatdagidek telefonda ishlaydi. Bot — qo'shimcha imkoniyat, majburiy emas." },
      ],
    },
    ru: {
      meta: {
        title: 'Бот и кабинет клиента: отслеживание заказа, оплата Click, оценка | Cleanet',
        description: 'Telegram-бот и кабинет под вашим именем: клиент оформляет заказ, видит этап, платит через Click и ставит оценку.',
      },
      problems: [
        { before: 'Весь день звонки «где мой ковёр?»', after: 'Клиент сам видит этап и день готовности в кабинете' },
        { before: 'Клиент не знает, когда приедет водитель', after: 'Сообщение «Водитель выехал» с именем и телефоном' },
        { before: 'Оплата только наличными и из рук в руки', after: 'Оплата через Click — деньги сразу на счёт' },
      ],
      features: [
        { title: 'Сообщения о статусе', text: 'Выехал, заказ готов, доставлен — только когда это новость для клиента, без лишних сообщений.' },
        { title: 'Кабинет (Mini App)', text: 'Активные заказы с кольцом этапа, чек, долг, история заказов и «Оформить заказ».' },
        { title: 'Оплата Click', text: 'Клиент платит в боте или кабинете. Сотрудник может отправить в бот и согласованную часть суммы.' },
        { title: 'Оценка и отзыв', text: 'Звёзды после закрытия заказа. Низкая оценка сразу приходит руководителю, звонок качества встаёт в очередь.' },
        { title: '«Наши работы»', text: 'Фото до и после в боте и кабинете — клиент видит результат и заказывает.' },
        { title: 'Понятный чек', text: 'Услуги, скидка, оплачено и к оплате — одинаковые цифры в чеке, боте и кабинете.' },
      ],
      faq: [
        { q: 'Клиенту нужно ставить приложение?', a: 'Нет. Всё внутри Telegram: бот и кабинет, который из него открывается.' },
        { q: 'Чьё имя у бота?', a: 'Вашей компании — свой бот, своё приветствие и свои цены.' },
        { q: 'А клиент без бота?', a: 'С ним оператор работает по телефону, как обычно. Бот — дополнительная возможность, не обязательная.' },
      ],
    },
  },
};

const pickFrom = <T,>(arr: T[], idx?: number[]) => (idx ? idx.map((i) => arr[i]).filter(Boolean) : arr);

const build = (locale: Locale): DirPage[] => {
  const home = getHome(locale);
  const blocks = [...home.ai.blocks, ...home.platform.blocks];
  return MAP.map(({ slug, block, picks }) => {
    const b = blocks.find((x) => x.id === block)!;
    const ai = home.ai.blocks.some((x) => x.id === block);
    const own = OWN[slug]?.[locale];
    if (own) return { slug, block: b, ai, ...own };
    const srcs = picks!.map((p) => ({ p, m: MODULES.find((m) => m.uz.slug === p.from)![locale] as ModulePage }));
    return {
      slug,
      block: b,
      ai,
      meta: srcs.length === 1 ? srcs[0].m.meta : { title: `${b.title} | Cleanet`, description: b.text },
      problems: srcs.flatMap(({ p, m }) => pickFrom(m.problems, p.problems)),
      features: srcs.flatMap(({ p, m }) => pickFrom(m.features, p.features)),
      faq: srcs.flatMap(({ p, m }) => pickFrom(m.faq, p.faq)),
    };
  });
};

const uzPages = build('uz');
const PAGES: Record<HomeLocale, DirPage[]> = { uz: uzPages, oz: cyrillize(uzPages), ru: build('ru') };

export const dirPages = (locale: HomeLocale) => PAGES[locale];
export const dirSlugs = () => MAP.map((m) => m.slug);
export const getDir = (locale: HomeLocale, slug: string) => PAGES[locale].find((p) => p.slug === slug);
