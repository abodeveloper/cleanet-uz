import type { Story } from '@/components/v2/FeatureStory';
import type { ScreenKey } from '@/lib/screens';
import type { Locale } from '@/lib/site';

/**
 * Modul sahifalari (`/imkoniyatlar/<slug>`). Matn KODDAGI haqiqatga
 * tayanadi (docs/agents/ai-assistant/README.md) — tizimda yo'q imkoniyat yozilmaydi.
 */
export type ModulePage = {
  slug: string;
  meta: { title: string; description: string };
  crumb: string;
  title: string;
  lead: string;
  screen: ScreenKey;
  screenAlt: string;
  problems: { before: string; after: string }[];
  story?: Story;
  features: { title: string; text: string }[];
  gallery?: { screen: ScreenKey; title: string; text: string }[];
  faq: { q: string; a: string }[];
};

export type Localized = Record<Locale, ModulePage>;

const logistics: Localized = {
  uz: {
    slug: 'logistika',
    meta: {
      title: "Haydovchilar va logistika dasturi — gilam yuvish tsexi uchun | Cleanet",
      description:
        "Haydovchilarni xaritada kuzatish, buyurtmalarni avtomatik taqsimlash, reys tartibi va yetib borish vaqti, kechikish ogohlantirishi, GPS tracker va mashinalar nazorati.",
    },
    crumb: 'Logistika',
    title: "Haydovchilar, reys va mashinalar — bitta ekranda",
    lead: "Kim qayerda, qaysi buyurtmaga ketyapti va qachon yetib boradi — dispetcher qo'ng'iroq qilmasdan biladi. Kechikish mijoz qo'ng'iroq qilishidan oldin ko'rinadi.",
    screen: 'logistics',
    screenAlt: "Cleanet logistika taxtasi: haydovchilar holati va muammolar",
    problems: [
      { before: "Ertalab birinchi ish — har bir haydovchiga qo'ng'iroq", after: "Haydovchi holati taxtada: ish boshladimi, yo'ldami, mijoz oldidami" },
      { before: "«Kimga berish kerak?» — dispetcher taxmin qiladi", after: "Tizim yo'l va ish yukini hisoblab tavsiya qiladi yoki o'zi beradi" },
      { before: "Kechikishni mijoz qo'ng'iroq qilganda bilasiz", after: "Ulgurmaydigan buyurtma oldindan qizil bo'ladi va xabar keladi" },
    ],
    features: [
      { title: "Taqsimlash — sozlanadi", text: "Qo'lda, tavsiya yoki avtomatik. Avtomatik rejimda buyurtma ishdagi, mashinasi bo'sh va yo'li yaqin haydovchiga beriladi." },
      { title: 'Reys va yetib borish vaqti', text: "Haydovchi bugungi manzillarini tartib bilan ko'radi: «~14:20 yetib borasiz · 4,2 km». Tizim qulayroq tartibni tavsiya qiladi." },
      { title: "«Yetib keldim» va mijozga xabar", text: "Haydovchi yetib kelganini tugma bilan yoki joydan aniqlaydi. Yetkazishda mijozga Telegram'da xabar boradi." },
      { title: "To'xtash va tsexga qaytish", text: "Yoqilg'i, tushlik, ta'mir — sabab va vaqt bilan. Mashina to'lsa «Tsexga qaytaman», qolgan manzillar keyingi reysga." },
      { title: 'Nechta haydovchi kerak', text: "Bugungi manzillar va qolgan vaqtdan hisoblaydi. Yetmasa — «Haydovchilarni chaqirish» bitta tugmada." },
      { title: "Muammolar ro'yxati", text: "Kechikkan, signal yo'q, mijoz topilmagan, qaytarish so'rovi — har biri o'z tugmasi bilan: boshqaga berish, qo'ng'iroq, yangi vaqt." },
      { title: 'GPS tracker va mashinalar', text: "Kun yo'lini qayta ko'rish, to'xtashlar, tezlik chegarasi, ish vaqtidan tashqari harakat va kechqurun bazaga qaytmagan mashina." },
      { title: "Xizmat hududi", text: "Tsex atrofidagi doira: manzil qidiruvi avval shu hududdan izlaydi, uzoqdagi so'rov belgilanadi yoki rad etiladi." },
    ],
    gallery: [
      { screen: 'vehicles', title: 'Mashinalar', text: "Har mashinaning holati, kim haydayapti va tracker aloqasi bir jadvalda." },
      { screen: 'orders', title: 'Buyurtmalar', text: "Olib kelish va yetkazish vaqti, kim olib boryapti — buyurtmalar ro'yxatida ham." },
    ],
    faq: [
      { q: "GPS tracker majburiymi?", a: "Yo'q. Tracker bo'lmasa haydovchining joyi telefondagi Cleanet'dan olinadi — faqat u yo'lda bo'lgan paytda. Tracker bo'lsa mashina 24 soat ko'rinadi." },
      { q: "Haydovchilar ilovani o'rnatishi kerakmi?", a: "Haydovchi telefon brauzerida ishlaydi. Joy sahifa ochiq paytda yuboriladi." },
      { q: "Avtomatik taqsimlash xato bersa-chi?", a: "Dispetcher har doim qo'lda o'zgartira oladi va haydovchi o'zi ham buyurtma oladi. Tizim cheklovlari faqat o'z rejasiga, odamni to'smaydi." },
      { q: "Qaysi trackerlar ishlaydi?", a: "Traccar qo'llaydigan 200 dan ortiq model, masalan SinoTrack ST-901. Tracker o'rnatishda yordam beramiz." },
    ],
  },
  ru: {
    slug: 'logistika',
    meta: {
      title: 'Программа для логистики и водителей химчистки ковров | Cleanet',
      description:
        'Водители на карте, автоматическое распределение заказов, порядок маршрута и время прибытия, предупреждение об опоздании, GPS-трекеры и контроль машин.',
    },
    crumb: 'Логистика',
    title: 'Водители, маршруты и машины — на одном экране',
    lead: 'Кто где, к какому заказу едет и когда будет на месте — диспетчер знает без звонков. Опоздание видно раньше, чем позвонит клиент.',
    screen: 'logistics',
    screenAlt: 'Доска логистики Cleanet: статус водителей и проблемы',
    problems: [
      { before: 'Утро начинается со звонков каждому водителю', after: 'Статус водителя на доске: начал смену, в пути, у клиента' },
      { before: '«Кому отдать?» — диспетчер угадывает', after: 'Система считает маршрут и загрузку, подсказывает или назначает сама' },
      { before: 'Об опоздании узнаёте от клиента', after: 'Заказ, который не успевает, заранее краснеет и приходит уведомление' },
    ],
    features: [
      { title: 'Распределение — настраивается', text: 'Вручную, с подсказкой или автоматически. В автомате заказ получает работающий водитель со свободной машиной и близким маршрутом.' },
      { title: 'Маршрут и время прибытия', text: 'Водитель видит адреса на сегодня по порядку: «будете ~в 14:20 · 4,2 км». Система подсказывает более удобный порядок.' },
      { title: '«Я на месте» и сообщение клиенту', text: 'Прибытие отмечается кнопкой или по геолокации. При доставке клиент получает сообщение в Telegram.' },
      { title: 'Остановка и возврат в цех', text: 'Топливо, обед, ремонт — с причиной и временем. Машина полная — «Возвращаюсь в цех», остальные адреса в следующий рейс.' },
      { title: 'Сколько нужно водителей', text: 'Считает по оставшимся адресам и времени. Не хватает — «Вызвать водителей» одной кнопкой.' },
      { title: 'Список проблем', text: 'Опоздание, нет сигнала, клиент не найден, запрос на возврат — у каждой своя кнопка: передать, позвонить, новое время.' },
      { title: 'GPS-трекеры и машины', text: 'Повтор маршрута за день, остановки, лимит скорости, движение вне рабочего времени и машина, не вернувшаяся на базу.' },
      { title: 'Зона обслуживания', text: 'Круг вокруг цеха: поиск адреса сначала ищет в зоне, дальние заявки помечаются или отклоняются.' },
    ],
    gallery: [
      { screen: 'vehicles', title: 'Машины', text: 'Статус каждой машины, кто за рулём и связь с трекером — в одной таблице.' },
      { screen: 'orders', title: 'Заказы', text: 'Время забора и доставки и кто везёт — видно и в списке заказов.' },
    ],
    faq: [
      { q: 'Обязателен ли GPS-трекер?', a: 'Нет. Без трекера место водителя берётся из Cleanet в телефоне — только пока он в пути. С трекером машина видна круглосуточно.' },
      { q: 'Нужно ли водителям ставить приложение?', a: 'Водитель работает в браузере телефона. Геолокация отправляется, пока страница открыта.' },
      { q: 'А если автораспределение ошибётся?', a: 'Диспетчер всегда может изменить вручную, водитель может взять заказ сам. Ограничения действуют только на план системы и не блокируют людей.' },
      { q: 'Какие трекеры поддерживаются?', a: 'Более 200 моделей, которые поддерживает Traccar, например SinoTrack ST-901. Поможем с установкой.' },
    ],
  },
};

import { MORE_MODULES } from './modules-more';

export const MODULES: Localized[] = [logistics, ...MORE_MODULES];

export const moduleSlugs = () => MODULES.map((m) => m.uz.slug);
export const getModule = (locale: Locale, slug: string) => MODULES.find((m) => m[locale].slug === slug)?.[locale];
