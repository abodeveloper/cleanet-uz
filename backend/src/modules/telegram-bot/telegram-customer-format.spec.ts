import { ServiceFulfillmentScope, ServiceUnitType } from '../../common/enums';
import {
  CatalogService,
  formatCompanyContact,
  formatCustomerAccount,
  formatServiceCatalog,
} from './telegram-customer-format';

const svc = (over: Partial<CatalogService>): CatalogService => ({
  name: 'Gilam',
  pricePerUnit: '12000',
  onSitePricePerUnit: null,
  unitType: ServiceUnitType.SQ_METER,
  fulfillmentScope: ServiceFulfillmentScope.WORKSHOP,
  ...over,
});

const plain = (t: string) => t.replace(/\u00a0/g, ' ');

describe('formatServiceCatalog', () => {
  it('bitta bajarish turida bo‘limlarga ajratmaydi', () => {
    const text = plain(formatServiceCatalog('Pok', [svc({})]));
    expect(text).toContain('<b>Gilam</b>, 1 m² uchun: 12 000 so‘m');
    expect(text).not.toContain('OLIB KETIB');
  });

  it('ikkala turda joyida yuvish O‘Z narxi bilan chiqadi', () => {
    const text = plain(
      formatServiceCatalog('Pok', [
        svc({
          fulfillmentScope: ServiceFulfillmentScope.BOTH,
          onSitePricePerUnit: '15000',
        }),
        svc({
          name: 'Divan',
          unitType: ServiceUnitType.PIECE,
          pricePerUnit: '80000',
          fulfillmentScope: ServiceFulfillmentScope.ON_SITE,
        }),
      ]),
    );
    const [workshop, onSite] = text.split('JOYIDA YUVISH');
    expect(workshop).toContain('1 m² uchun: 12 000 so‘m');
    expect(workshop).not.toContain('Divan');
    expect(onSite).toContain('1 m² uchun: 15 000 so‘m');
    expect(onSite).toContain('<b>Divan</b>, donasi: 80 000 so‘m');
  });

  it('sexda tezkor narxi yonida; joyida bo‘limida tezkor yo‘q', () => {
    const text = plain(
      formatServiceCatalog('Pok', [
        svc({
          fulfillmentScope: ServiceFulfillmentScope.BOTH,
          onSitePricePerUnit: '15000',
          expressPricePerUnit: '18000',
        }),
      ]),
    );
    const [workshop, onSite] = text.split('JOYIDA YUVISH');
    expect(workshop).toContain('12 000 so‘m, tezkor 18 000 so‘m');
    expect(onSite).not.toContain('tezkor');
  });

  it('narxsiz xizmatda 0 so‘m yozilmaydi', () => {
    const text = formatServiceCatalog('Pok', [svc({ pricePerUnit: '0' })]);
    expect(text).not.toContain('0 so‘m');
    expect(text).toContain('narxi kelishiladi');
  });

  it('bo‘sh katalog — izoh bilan', () => {
    expect(formatServiceCatalog('Pok', [])).toContain(
      'Narxlar hali kiritilmagan',
    );
  });
});

describe('formatCustomerAccount', () => {
  const base = {
    companyName: 'Pok',
    fullName: 'Ali',
    debtBalance: 0,
    debtDueText: null,
    openOrders: [],
  };

  it('ochiq buyurtma qoldig‘i QARZ deb aytilmaydi', () => {
    const text = formatCustomerAccount({
      ...base,
      openOrders: [
        {
          orderNumber: 7,
          statusTitle: 'Yuvilmoqda',
          total: 100000,
          paid: 30000,
          waived: 0,
        },
      ],
    });
    // Qarz yo'q — u haqda umuman gapirilmaydi (2026-11-23).
    expect(text).not.toMatch(/Qarz/);
    expect(text).toContain('to‘lanadi: <b>70 000 so‘m</b>');
  });

  it('hech narsa yo‘q — qarz emas, neytral jumla', () => {
    const text = formatCustomerAccount({ ...base, openOrders: [] });
    expect(text).not.toMatch(/Qarz/);
    expect(text).toContain('to‘lanadigan summa yo‘q');
  });

  it('yopilgan buyurtmalar qarzi muddati bilan', () => {
    const text = formatCustomerAccount({
      ...base,
      debtBalance: 50000,
      debtDueText: '20.10.2026',
    });
    expect(text).toContain('50 000 so‘m');
    expect(text).toContain('20.10.2026');
  });

  it('summasi hali yo‘q buyurtma — o‘lchovdan keyin', () => {
    const text = formatCustomerAccount({
      ...base,
      openOrders: [
        {
          orderNumber: 8,
          statusTitle: 'Olib ketiladi',
          total: 0,
          paid: 0,
          waived: 0,
        },
      ],
    });
    expect(text).toContain('summa o‘lchovdan keyin');
  });
});

describe('formatCompanyContact', () => {
  it('ma‘lumot yo‘q bo‘lsa aytadi', () => {
    const text = formatCompanyContact({
      name: 'Pok',
      phone: null,
      address: null,
      location: null,
      description: null,
      hours: null,
      phones: [],
      socials: [],
    });
    expect(text).toContain('hali kiritilmagan');
  });

  it('telefon, manzil va xarita izohi', () => {
    const text = formatCompanyContact({
      name: 'Pok',
      phone: '+998901234567',
      address: 'Chilonzor 5',
      location: { lat: 41.3, lng: 69.2 },
      description: null,
      hours: null,
      phones: [],
      socials: [],
    });
    expect(text).toContain('+998 90 123 45 67');
    expect(text).toContain('Chilonzor 5');
    expect(text).toContain('Xarita');
  });

  it('qo‘shimcha raqamlar, Telegram va Instagram', () => {
    const text = formatCompanyContact({
      name: 'Pok',
      phone: '+998901234567',
      address: null,
      location: null,
      description: null,
      hours: null,
      phones: ['+998911112233'],
      socials: [
        { kind: 'telegram', handle: 'pok_gilam' },
        { kind: 'instagram', handle: 'pok.gilam' },
      ],
    });
    // Har raqam o'z qatorida, vergul bilan emas.
    expect(text).toContain('+998 90 123 45 67');
    expect(text).toContain('+998 91 111 22 33');
    expect(text).not.toContain('67, +998');
    // Tarmoq matnda YO'Q — Telegram `@nom` ni o'z akkaunti deb havola qilardi.
    expect(text).not.toContain('@pok');
    expect(text).toContain('pastdagi tugmalarda');
    expect(text).not.toContain('hali kiritilmagan');
  });

  it('faqat ijtimoiy tarmoq bo‘lsa ham «kiritilmagan» demaydi', () => {
    const text = formatCompanyContact({
      name: 'Pok',
      phone: null,
      address: null,
      location: null,
      description: null,
      hours: null,
      phones: [],
      socials: [{ kind: 'instagram', handle: 'pok.gilam' }],
    });
    expect(text).not.toContain('@pok.gilam');
    expect(text).not.toContain('hali kiritilmagan');
  });
});
