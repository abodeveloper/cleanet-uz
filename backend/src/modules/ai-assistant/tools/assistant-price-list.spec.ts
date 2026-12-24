import {
  ServiceFulfillmentScope,
  ServiceUnitType,
  UserRole,
} from '../../../common/enums';
import { priceListText, type PriceRow } from './assistant-price-list';
import { toolsForRole } from './assistant-tool.definitions';

const row = (o: Partial<PriceRow>): PriceRow => ({
  name: 'Gilam yuvish',
  categoryName: 'Gilam',
  variantName: null,
  unitType: ServiceUnitType.SQ_METER,
  pricePerUnit: '15000.00',
  onSitePricePerUnit: null,
  expressPricePerUnit: null,
  fulfillmentScope: ServiceFulfillmentScope.WORKSHOP,
  isActive: true,
  addons: [],
  ...o,
});

describe('narxlar ro‘yxati', () => {
  it('ko‘p xizmatda oxirgisi ham ko‘rinadi (ilgari 15 tadan keyin kesilardi)', () => {
    const many = Array.from({ length: 60 }, (_, i) =>
      row({ categoryName: `Tur${i % 20}`, variantName: `v${i}` }),
    );
    const text = priceListText([
      ...many,
      row({
        categoryName: 'Yostiq',
        unitType: ServiceUnitType.PIECE,
        pricePerUnit: '9000',
      }),
    ]);
    expect(text).toContain('61 ta');
    expect(text).toMatch(
      /Yostiq \(faqat tsexda, joyida yuvilmaydi\): 9\s000 so['‘]m \/ dona/,
    );
    expect(text.split('\n')).toHaveLength(23);
  });

  it('tezkor va joyida narx qoidasi `catalogUnitPrice` bilan bir xil', () => {
    const text = priceListText([
      row({ variantName: 'Oddiy', expressPricePerUnit: '20000' }),
      row({
        variantName: 'Jun',
        fulfillmentScope: ServiceFulfillmentScope.BOTH,
      }),
      row({
        categoryName: 'Divan',
        unitType: ServiceUnitType.PIECE,
        pricePerUnit: '50000',
        fulfillmentScope: ServiceFulfillmentScope.ON_SITE,
      }),
    ]);
    expect(text).toMatch(/Oddiy — 15\s000 so['‘]m, tezkor 20\s000/);
    expect(text).toContain('joyida ham shu');
    expect(text).toMatch(/Divan: faqat joyida 50\s000/);
    expect(text).not.toContain('sq_meter');
  });

  it('nofaol xizmat aytilmaydi, qo‘shimcha ish bir marta', () => {
    const addons = [{ name: 'Dazmol', price: 3000 }];
    const text = priceListText([
      row({ variantName: 'A', addons }),
      row({ variantName: 'B', addons }),
      row({ categoryName: 'Eski', isActive: false }),
    ]);
    expect(text).not.toContain('Eski');
    expect(text.match(/Dazmol/g)).toHaveLength(1);
  });

  it('narxni buyurtma oynasida ko‘radigan har xodim so‘ray oladi', () => {
    for (const role of [
      UserRole.DRIVER,
      UserRole.WASHER,
      UserRole.PACKAGER,
      UserRole.ON_SITE_WASHER,
      UserRole.OPERATOR,
    ]) {
      expect(toolsForRole(role).map((t) => t.name)).toContain(
        'services_catalog',
      );
    }
  });
});
