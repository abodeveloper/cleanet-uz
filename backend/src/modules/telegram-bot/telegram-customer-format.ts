/**
 * Mijoz botining sof matnlari: xizmatlar narxi, «Hisobim» va aloqa kartasi.
 *
 * Bazaga tegmaydi — servis ma'lumotni yig'ib beradi, bu fayl esa uni
 * mijoz tilida chizadi (test qilinadigan bo'lsin).
 */
import { sanitizeContactLinks } from '../../common/settings/contact-links';
import {
  OrderFulfillmentMode,
  ServiceFulfillmentScope,
} from '../../common/enums';
import type { CustomerBotHours } from '../../common/settings/customer-bot';
import { resolveAttendanceRules } from '../../common/settings/attendance-rules';
import type { Company } from '../../entities/company.entity';
import { catalogUnitPrice } from '../../common/utils/order-pricing.util';
import { card, esc, fact, muted, title } from './telegram-copy';
import { hoursText } from './telegram-customer-copy';
import { L } from './telegram-locale';
import { formatSom, formatUnitRate } from './telegram-order-format';

export type CatalogService = {
  name: string;
  pricePerUnit: string;
  onSitePricePerUnit: string | null;
  unitType: string;
  fulfillmentScope: ServiceFulfillmentScope;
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

function priceLine(s: CatalogService, mode: OrderFulfillmentMode): string {
  const price = catalogUnitPrice(s, mode);
  if (!Number.isFinite(price) || price <= 0) {
    return `${esc(s.name)} — ${esc(L('narxi kelishiladi', 'цена по договорённости'))}`;
  }
  return `${esc(s.name)} — <b>${esc(formatUnitRate(price, s.unitType))}</b>`;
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

  const lines: string[] = [
    title('💰', L('Narxlar', 'Цены')),
    muted(companyName),
  ];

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
      `<b>${esc(L('Sexda yuvish', 'Стирка в цехе'))}</b> · ${esc(L('olib ketamiz, yuvib qaytaramiz', 'заберём и вернём чистым'))}`,
      card(workshop.map((s) => priceLine(s, OrderFulfillmentMode.WORKSHOP))),
      `<b>${esc(L('Joyida yuvish', 'Стирка на месте'))}</b> · ${esc(L('yuvuvchi manzilingizga keladi', 'мастер приедет к вам'))}`,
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
    title('💳', L('Hisobim', 'Мой счёт')),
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
  } else {
    lines.push(`✅ <b>${esc(L('Qarzingiz yo‘q', 'Долгов нет'))}</b>`);
  }

  if (open.length > 0) {
    lines.push(
      '',
      `<b>${esc(L('Jarayonda', 'В работе'))}</b> · ${esc(L(`${open.length} ta buyurtma`, `заказов: ${open.length}`))}`,
      card(
        open.map((o) => {
          const money =
            o.total <= 0.5
              ? esc(L('summa o‘lchovdan keyin', 'сумма после замера'))
              : o.remaining > 0.5
                ? `${esc(L('to‘lanadi', 'к оплате'))}: <b>${esc(formatSom(o.remaining))}</b>`
                : esc(L('to‘langan', 'оплачено'));
          return `#${o.orderNumber} · ${esc(o.statusTitle)} — ${money}`;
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
  /** Telegram / Instagram foydalanuvchi nomi (`@` siz). */
  telegram: string | null;
  instagram: string | null;
};

/**
 * Korxona aloqasi — bot «📞 Aloqa» si ham, Mini App ham shundan. Sex
 * nuqtasi davomat sozlamasida bir marta xaritada belgilanadi: mijozga
 * «qayerga olib boraman?» degan savolga javob shu nuqta.
 */
export function companyContactOf(
  company: Pick<
    Company,
    'name' | 'phone' | 'customerPhone' | 'address' | 'telegramBotDescription' | 'attendanceRules'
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
    telegram: links.telegram,
    instagram: links.instagram,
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
  const lines: string[] = [title('📞', contact.name)];
  if (description) lines.push(muted(description));
  lines.push('');

  const allPhones = [phone, ...contact.phones].filter(Boolean).join(', ');
  if (
    !allPhones &&
    !address &&
    !contact.location &&
    !contact.hours &&
    !contact.telegram &&
    !contact.instagram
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
      allPhones ? fact(L('Telefon', 'Телефон'), allPhones) : '',
      contact.telegram ? fact('Telegram', `@${contact.telegram}`) : '',
      contact.instagram ? fact('Instagram', `@${contact.instagram}`) : '',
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
  if (contact.location || contact.telegram || contact.instagram) {
    lines.push(
      muted(
        contact.location
          ? L('Xarita va havolalar — pastdagi tugmalarda.', 'Карта и ссылки — кнопки ниже.')
          : L('Havolalar — pastdagi tugmalarda.', 'Ссылки — кнопки ниже.'),
      ),
    );
  }
  return lines.join('\n');
}
