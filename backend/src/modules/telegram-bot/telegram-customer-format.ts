/**
 * Mijoz botining sof matnlari: xizmatlar narxi, «Hisobim» va aloqa kartasi.
 *
 * Bazaga tegmaydi — servis ma'lumotni yig'ib beradi, bu fayl esa uni
 * mijoz tilida chizadi (test qilinadigan bo'lsin).
 */
import {
  prettyPhone,
  sanitizeContactLinks,
  socialUrl,
  type SocialKind,
  type SocialLink,
} from '../../common/settings/contact-links';
import {
  OrderFulfillmentMode,
  OrderType,
  ServiceFulfillmentScope,
} from '../../common/enums';
import type { CustomerBotHours } from '../../common/settings/customer-bot';
import { resolveAttendanceRules } from '../../common/settings/attendance-rules';
import type { Company } from '../../entities/company.entity';
import { catalogUnitPrice } from '../../common/utils/order-pricing.util';
import { card, esc, fact, head, muted } from './telegram-copy';
import { hoursText } from './telegram-customer-copy';
import { L, getBotLocale } from './telegram-locale';
import {
  localizedService,
  type ServiceTranslations,
} from '../../common/settings/service-catalog';
import { formatSom, formatUnitRate } from './telegram-order-format';

export type CatalogService = {
  name: string;
  pricePerUnit: string;
  onSitePricePerUnit: string | null;
  /** Tezkor (sexda) narxi; bo'sh — standart narx bilan bir xil. */
  expressPricePerUnit?: string | null;
  unitType: string;
  fulfillmentScope: ServiceFulfillmentScope;
  itemName?: string | null;
  variantName?: string | null;
  translations?: ServiceTranslations | null;
};

export function offersWorkshop(
  s: Pick<CatalogService, 'fulfillmentScope'>,
): boolean {
  return s.fulfillmentScope !== ServiceFulfillmentScope.ON_SITE;
}

export function offersOnSite(
  s: Pick<CatalogService, 'fulfillmentScope'>,
): boolean {
  return s.fulfillmentScope !== ServiceFulfillmentScope.WORKSHOP;
}

/** Mijozga buyum nomi, uning tilida (`localizedService`). */
function catalogName(s: CatalogService): string {
  return localizedService(s, getBotLocale()).itemName;
}

function priceLine(s: CatalogService, mode: OrderFulfillmentMode): string {
  const price = catalogUnitPrice(s, mode);
  if (!Number.isFinite(price) || price <= 0) {
    return `${esc(catalogName(s))} — ${esc(L('narxi kelishiladi', 'цена по договорённости'))}`;
  }
  // Sexda tezkor narxi alohida bo'lsa — yonida (joyida yuvishda tur yo'q).
  const express =
    mode === OrderFulfillmentMode.WORKSHOP
      ? catalogUnitPrice(s, {
          fulfillmentMode: mode,
          orderType: OrderType.EXPRESS,
        })
      : price;
  const tail =
    express !== price && express > 0
      ? ` · ${esc(L('tezkor', 'срочно'))}: <b>${esc(formatUnitRate(express, s.unitType))}</b>`
      : '';
  return `${esc(catalogName(s))} — <b>${esc(formatUnitRate(price, s.unitType))}</b>${tail}`;
}

/**
 * Xizmatlar va narxlar. Korxonada ikkala bajarish turi bo'lsa narxlar
 * ikki bo'limga ajraladi — joyida yuvishning narxi boshqacha bo'lishi
 * mumkin (`catalogUnitPrice`), bitta ro'yxatda esa qaysi narx qaysi
 * xizmatniki ekani noaniq bo'lardi. Har bo'lim — alohida karta.
 */
export function formatServiceCatalog(
  companyName: string,
  services: CatalogService[],
): string {
  const sorted = [...services].sort((a, b) => a.name.localeCompare(b.name));
  const workshop = sorted.filter(offersWorkshop);
  const onSite = sorted.filter(offersOnSite);

  const lines: string[] = [head(L('Narxlar', 'Цены')), muted(companyName)];

  if (sorted.length === 0) {
    lines.push(
      '',
      L(
        'Narxlar hali kiritilmagan. Aniq narxni telefon orqali so‘rang.',
        'Цены ещё не внесены. Уточните по телефону.',
      ),
    );
    return lines.join('\n');
  }

  const split = workshop.length > 0 && onSite.length > 0;
  if (!split) {
    const mode =
      workshop.length > 0
        ? OrderFulfillmentMode.WORKSHOP
        : OrderFulfillmentMode.ON_SITE;
    lines.push('', card(sorted.map((s) => priceLine(s, mode))));
  } else {
    lines.push(
      '',
      `<b>${esc(L('Olib ketib yuvish', 'Стирка в цехе'))}</b> · ${esc(L('olib ketamiz, yuvib qaytaramiz', 'заберём и вернём чистым'))}`,
      card(workshop.map((s) => priceLine(s, OrderFulfillmentMode.WORKSHOP))),
      `<b>${esc(L('Joyida yuvish', 'Стирка на месте'))}</b> · ${esc(L('yuvuvchi manzilingizga keladi', 'мойщик приедет к вам'))}`,
      card(onSite.map((s) => priceLine(s, OrderFulfillmentMode.ON_SITE))),
    );
  }

  lines.push(
    muted(
      L(
        'Yakuniy summa buyum o‘lchangandan keyin aniqlanadi.',
        'Итоговая сумма — после замера изделий.',
      ),
    ),
  );
  return lines.join('\n');
}

export type AccountOrder = {
  orderNumber: number;
  /** Mijoz tilidagi holat nomi. */
  statusTitle: string;
  total: number;
  paid: number;
  waived: number;
};

export function orderRemaining(
  o: Pick<AccountOrder, 'total' | 'paid' | 'waived'>,
): number {
  return Math.max(0, o.total - o.paid - o.waived);
}

/**
 * «Hisobim» — mijoz qancha to'lashi kerak.
 *
 * Ikki raqam ATAYLAB alohida: `debtBalance` faqat YOPILGAN buyurtmalar
 * qarzi (`payments.service` dagi ta'rif), ochiq buyurtmaning qoldig'i esa
 * hali qarz emas — buyum topshirilganda to'lanadi. Bitta «qarz» deb
 * qo'shib yuborilsa mijoz hali olmagan gilami uchun «qarzdor» bo'lib
 * ko'rinardi.
 */
export function formatCustomerAccount(input: {
  companyName: string;
  fullName: string;
  debtBalance: number;
  debtDueText: string | null;
  openOrders: AccountOrder[];
}): string {
  const lines: string[] = [
    head(L('Hisobim', 'Мой счёт')),
    muted(`${input.fullName} · ${input.companyName}`),
    '',
  ];

  const debt = input.debtBalance > 0.5 ? input.debtBalance : 0;
  const open = input.openOrders.map((o) => ({
    ...o,
    remaining: orderRemaining(o),
  }));
  const openDue = open.reduce((sum, o) => sum + o.remaining, 0);

  if (debt > 0) {
    lines.push(
      card([
        fact(L('Qarz', 'Долг'), formatSom(debt)),
        input.debtDueText
          ? fact(L('To‘lash muddati', 'Оплатить до'), input.debtDueText)
          : '',
      ]),
      muted(
        L(
          'Yopilgan buyurtmalar bo‘yicha to‘lanmagan summa.',
          'Неоплаченная сумма по закрытым заказам.',
        ),
      ),
    );
  } else if (open.length === 0) {
    // Qarz haqida faqat qarz BO'LSA gapiriladi (foydalanuvchi, 2026-11-23):
    // jarayondagi buyurtmasi bor mijozga «Qarzingiz yo'q» mavzuni o'zi
    // ochardi. Hech narsa yo'q bo'lsa — neytral jumla.
    lines.push(
      `<b>${esc(L('Hozir to‘lanadigan summa yo‘q', 'Сейчас нечего оплачивать'))}</b>`,
    );
  }

  if (open.length > 0) {
    if (debt > 0) lines.push('');
    lines.push(
      `<b>${esc(L('Jarayonda', 'В работе'))}</b> · ${esc(L(`${open.length} ta buyurtma`, `заказов: ${open.length}`))}`,
      card(
        open.map((o) => {
          const money =
            o.total <= 0.5
              ? esc(L('summa o‘lchovdan keyin', 'сумма после замера'))
              : o.remaining > 0.5
                ? `${esc(L('to‘lanadi', 'к оплате'))}: <b>${esc(formatSom(o.remaining))}</b>`
                : esc(L('to‘langan', 'оплачено'));
          return `№ ${o.orderNumber} · ${esc(o.statusTitle)} — ${money}`;
        }),
      ),
    );
    if (openDue > 0.5) {
      lines.push(
        muted(
          L(
            `Buyumlar topshirilganda jami ${formatSom(openDue)} to‘lanadi.`,
            `При получении изделий к оплате ${formatSom(openDue)}.`,
          ),
        ),
      );
    }
  }

  return lines.join('\n');
}

export type CompanyContact = {
  name: string;
  phone: string | null;
  address: string | null;
  /** Sex nuqtasi — xaritada ochish uchun (davomat sozlamasidagi sex joyi). */
  location: { lat: number; lng: number } | null;
  description: string | null;
  hours: CustomerBotHours | null;
  /** Asosiy raqamdan tashqari raqamlar. */
  phones: string[];
  /** Ijtimoiy tarmoqlar — korxona qo'shgan tartibda. */
  socials: SocialLink[];
};

const SOCIAL_BUTTON: Record<
  SocialKind,
  { emoji: string; uz: string; ru: string }
> = {
  telegram: { emoji: '✈️', uz: 'Telegram', ru: 'Telegram' },
  instagram: { emoji: '📷', uz: 'Instagram', ru: 'Instagram' },
  facebook: { emoji: '📘', uz: 'Facebook', ru: 'Facebook' },
  youtube: { emoji: '▶️', uz: 'YouTube', ru: 'YouTube' },
  tiktok: { emoji: '🎵', uz: 'TikTok', ru: 'TikTok' },
  website: { emoji: '🌐', uz: 'Veb-sayt', ru: 'Сайт' },
};

/**
 * Tarmoqlar — FAQAT URL tugmalari, matnda yozilmaydi: Telegram matndagi
 * `@nom` ni Telegram foydalanuvchisi deb havolaga aylantiradi, ya'ni
 * `@navoiy.gilam` (Instagram) begona Telegram akkauntiga olib borardi.
 */
export function socialButtons(
  contact: CompanyContact,
): { text: string; url: string }[] {
  return contact.socials.map((s) => {
    const b = SOCIAL_BUTTON[s.kind];
    return { text: `${b.emoji} ${L(b.uz, b.ru)}`, url: socialUrl(s) };
  });
}

/**
 * Korxona aloqasi — bot «📞 Aloqa» si ham, Mini App ham shundan. Sex
 * nuqtasi davomat sozlamasida bir marta xaritada belgilanadi: mijozga
 * «qayerga olib boraman?» degan savolga javob shu nuqta.
 */
export function companyContactOf(
  company: Pick<
    Company,
    | 'name'
    | 'phone'
    | 'customerPhone'
    | 'address'
    | 'telegramBotDescription'
    | 'attendanceRules'
  > &
    Partial<Pick<Company, 'contactLinks'>>,
  hours: CustomerBotHours | null,
): CompanyContact {
  const location = resolveAttendanceRules(company.attendanceRules).location;
  const phone = company.customerPhone?.trim() || company.phone?.trim() || null;
  const links = sanitizeContactLinks(company.contactLinks);
  return {
    name: company.name?.trim() || L('Korxona', 'Компания'),
    phone,
    phones: links.phones.filter((p) => p !== phone),
    socials: links.socials,
    address: company.address?.trim() || null,
    location: location ? { lat: location.lat, lng: location.lng } : null,
    description: company.telegramBotDescription?.trim() || null,
    hours,
  };
}

export function companyMapUrl(location: { lat: number; lng: number }): string {
  return `https://www.google.com/maps?q=${location.lat},${location.lng}`;
}

/** Aloqa kartasi: kim, qayerda, qachon. Xarita — xabar ostidagi tugma. */
export function formatCompanyContact(
  contact: CompanyContact,
  openNow: boolean | null = null,
): string {
  const phone = contact.phone?.trim();
  const address = contact.address?.trim();
  const description = contact.description?.trim();
  const lines: string[] = [head(contact.name)];
  if (description) lines.push(muted(description));
  lines.push('');

  const phones = [phone, ...contact.phones].filter((p): p is string => !!p);
  const hasSocials = contact.socials.length > 0;
  if (
    !phones.length &&
    !address &&
    !contact.location &&
    !contact.hours &&
    !hasSocials
  ) {
    lines.push(
      L(
        'Korxona telefoni yoki manzili hali kiritilmagan.',
        'Телефон и адрес компании ещё не указаны.',
      ),
    );
    return lines.join('\n');
  }
  lines.push(
    card([
      // Har raqam o'z qatorida — vergul bilan tizilganda o'qilmasdi.
      ...phones.map((p) => fact(L('Telefon', 'Телефон'), prettyPhone(p))),
      address ? fact(L('Manzil', 'Адрес'), address) : '',
      contact.hours
        ? fact(L('Ish vaqti', 'Часы работы'), hoursText(contact.hours))
        : '',
      contact.hours && openNow !== null
        ? openNow
          ? `🟢 ${esc(L('Hozir ochiq', 'Сейчас открыто'))}`
          : `🔴 ${esc(L('Hozir yopiq', 'Сейчас закрыто'))}`
        : '',
    ]),
  );
  if (contact.location || hasSocials) {
    lines.push(
      muted(
        contact.location && hasSocials
          ? L(
              'Xarita va ijtimoiy tarmoqlar — pastdagi tugmalarda.',
              'Карта и соцсети — кнопки ниже.',
            )
          : contact.location
            ? L(
                'Xaritada ko‘rish — pastdagi tugma.',
                'Посмотреть на карте — кнопка ниже.',
              )
            : L(
                'Ijtimoiy tarmoqlarimiz — pastdagi tugmalarda.',
                'Наши соцсети — кнопки ниже.',
              ),
      ),
    );
  }
  return lines.join('\n');
}
