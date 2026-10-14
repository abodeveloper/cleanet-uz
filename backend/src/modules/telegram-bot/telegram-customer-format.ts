/**
 * Mijoz botining sof matnlari: xizmatlar narxi, «Hisobim» va aloqa kartasi.
 *
 * Bazaga tegmaydi — servis ma'lumotni yig'ib beradi, bu fayl esa uni
 * mijoz tilida chizadi (test qilinadigan bo'lsin).
 */
import {
  OrderFulfillmentMode,
  ServiceFulfillmentScope,
} from '../../common/enums';
import type { CustomerBotHours } from '../../common/settings/customer-bot';
import { catalogUnitPrice } from '../../common/utils/order-pricing.util';
import {
  esc,
  iconBullet,
  iconLine,
  muted,
  sectionPad,
  title,
} from './telegram-copy';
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
    return iconBullet(
      '🔹',
      `${s.name} — ${L('narxi kelishiladi', 'цена по договорённости')}`,
    );
  }
  return `🔹 ${esc(s.name)} — <b>${esc(formatUnitRate(price, s.unitType))}</b>`;
}

/**
 * Xizmatlar va narxlar. Korxonada ikkala bajarish turi bo'lsa narxlar
 * ikki bo'limga ajraladi — joyida yuvishning narxi boshqacha bo'lishi
 * mumkin (`catalogUnitPrice`), bitta ro'yxatda esa qaysi narx qaysi
 * xizmatniki ekani noaniq bo'lardi.
 */
export function formatServiceCatalog(
  companyName: string,
  services: CatalogService[],
): string {
  const sorted = [...services].sort((a, b) => a.name.localeCompare(b.name));
  const workshop = sorted.filter(offersWorkshop);
  const onSite = sorted.filter(offersOnSite);

  const lines: string[] = [
    title('🧺', companyName),
    '',
    title('💰', L('Xizmatlar va narxlar', 'Услуги и цены')),
  ];

  if (sorted.length === 0) {
    lines.push(
      '',
      muted(
        L(
          'Narxlar hali kiritilmagan. Aniq narxni telefon orqali so‘rang.',
          'Цены ещё не внесены. Уточните по телефону.',
        ),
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
    lines.push('', ...sorted.map((s) => priceLine(s, mode)));
  } else {
    lines.push(
      '',
      sectionPad(),
      title('🏭', L('Sexda yuvish', 'Стирка в цехе')),
      muted(
        L(
          'Gilamni olib ketamiz, yuvib qaytaramiz.',
          'Заберём ковёр и вернём чистым.',
        ),
      ),
      ...workshop.map((s) => priceLine(s, OrderFulfillmentMode.WORKSHOP)),
      '',
      sectionPad(),
      title('🏠', L('Joyida yuvish', 'Стирка на месте')),
      muted(
        L(
          'Yuvuvchi manzilingizga kelib yuvadi.',
          'Мастер приедет и постирает у вас.',
        ),
      ),
      ...onSite.map((s) => priceLine(s, OrderFulfillmentMode.ON_SITE)),
    );
  }

  lines.push(
    '',
    sectionPad(),
    muted(
      L(
        'Yakuniy summa buyum o‘lchangandan keyin aniqlanadi va «Mening buyurtmalarim» da ko‘rinadi.',
        'Итоговая сумма определяется после замера и появится в «Мои заказы».',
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
    title('🧺', input.companyName),
    '',
    title('💳', L('Hisobim', 'Мой счёт')),
    iconLine('👤', L('Mijoz', 'Клиент'), input.fullName),
  ];

  const debt = input.debtBalance > 0.5 ? input.debtBalance : 0;
  const open = input.openOrders.map((o) => ({
    ...o,
    remaining: orderRemaining(o),
  }));
  const openDue = open.reduce((sum, o) => sum + o.remaining, 0);

  lines.push('', sectionPad());
  if (debt > 0) {
    lines.push(iconLine('⚠️', L('Qarz', 'Долг'), formatSom(debt)));
    if (input.debtDueText) {
      lines.push(
        iconLine(
          '📆',
          L('Qarz muddati', 'Срок оплаты долга'),
          input.debtDueText,
        ),
      );
    }
    lines.push(
      muted(
        L(
          'Yopilgan buyurtmalar bo‘yicha to‘lanmagan summa.',
          'Неоплаченная сумма по закрытым заказам.',
        ),
      ),
    );
  } else {
    lines.push(iconBullet('✅', L('Qarzingiz yo‘q', 'Долгов нет')));
  }

  if (open.length > 0) {
    lines.push(
      '',
      sectionPad(),
      title(
        '📦',
        L(
          `Jarayondagi buyurtmalar · ${open.length} ta`,
          `Заказы в работе · ${open.length}`,
        ),
      ),
    );
    for (const o of open) {
      const money =
        o.total <= 0.5
          ? L('summa o‘lchovdan keyin', 'сумма после замера')
          : o.remaining > 0.5
            ? `${L('to‘lanadi', 'к оплате')}: ${formatSom(o.remaining)}`
            : L('to‘langan', 'оплачено');
      lines.push(
        iconBullet('🔹', `#${o.orderNumber} · ${o.statusTitle} · ${money}`),
      );
    }
    if (openDue > 0.5) {
      lines.push(
        '',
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
};

export function companyMapUrl(location: { lat: number; lng: number }): string {
  return `https://www.google.com/maps?q=${location.lat},${location.lng}`;
}

/** Aloqa kartasi: kim, qayerda, qachon, qanday bog'lanish. */
export function formatCompanyContact(
  contact: CompanyContact,
  openNow: boolean | null = null,
): string {
  const phone = contact.phone?.trim();
  const address = contact.address?.trim();
  const description = contact.description?.trim();
  const lines: string[] = [title('🧺', contact.name)];
  if (description) lines.push(muted(description));
  lines.push('', title('📞', L('Aloqa', 'Контакты')));

  if (!phone && !address && !contact.location && !contact.hours) {
    lines.push(
      '',
      muted(
        L(
          'Korxona telefoni yoki manzili hali kiritilmagan.',
          'Телефон и адрес компании ещё не указаны.',
        ),
      ),
    );
    return lines.join('\n');
  }
  if (phone) lines.push(iconLine('📱', L('Telefon', 'Телефон'), phone));
  if (address) lines.push(iconLine('📍', L('Manzil', 'Адрес'), address));
  if (contact.hours) {
    const state =
      openNow === true
        ? L(' · hozir ochiq', ' · сейчас открыто')
        : openNow === false
          ? L(' · hozir yopiq', ' · сейчас закрыто')
          : '';
    lines.push(
      iconLine(
        '🕘',
        L('Ish vaqti', 'Часы работы'),
        `${hoursText(contact.hours)}${state}`,
      ),
    );
  }
  if (contact.location) {
    lines.push(
      '',
      muted(
        L(
          'Xaritada ochish uchun pastdagi tugmani bosing.',
          'Нажмите кнопку ниже, чтобы открыть карту.',
        ),
      ),
    );
  }
  if (phone) {
    lines.push(
      '',
      muted(
        L(
          'Raqam ustiga bossangiz — qo‘ng‘iroq qilish mumkin.',
          'Нажмите на номер, чтобы позвонить.',
        ),
      ),
    );
  }
  return lines.join('\n');
}
