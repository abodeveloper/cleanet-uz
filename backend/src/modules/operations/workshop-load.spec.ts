import { ServiceUnitType } from '../../common/enums';
import {
  compareWorkshopLoad,
  itemVolume,
  pickBusiest,
  shareWeight,
} from './workshop-load';

describe('workshop-load', () => {
  it('shareWeight 0..1 va 0..100 ni bir xil o‘qiydi', () => {
    expect(shareWeight('0.25')).toBe(0.25);
    expect(shareWeight('25')).toBe(0.25);
    expect(shareWeight(null)).toBe(0);
  });

  it('katta m² kamroq buyumdan og‘irroq', () => {
    const small = {
      workerName: 'Azizbek',
      items: [
        { unitType: ServiceUnitType.SQ_METER, area: '2', share: '1' },
        { unitType: ServiceUnitType.SQ_METER, area: '3', share: '1' },
      ],
    };
    const large = {
      workerName: 'Umid',
      items: [
        {
          unitType: ServiceUnitType.SQ_METER,
          area: '40',
          share: '1',
          isLead: true,
        },
      ],
    };
    expect(itemVolume(large.items[0])).toBe(40);
    expect(pickBusiest([small, large]).name).toBe('Umid');
  });

  it('ulush × m² — 50% katta gilam to‘liq kichikdan og‘irroq', () => {
    const halfBig = {
      workerName: 'Umid',
      items: [
        {
          unitType: ServiceUnitType.SQ_METER,
          area: '40',
          share: '0.5',
          isLead: true,
        },
      ],
    };
    const fullSmall = {
      workerName: 'Azizbek',
      items: [{ unitType: ServiceUnitType.SQ_METER, area: '8', share: '1' }],
    };
    expect(pickBusiest([fullSmall, halfBig]).name).toBe('Umid');
  });

  it('o‘lcham yo‘qida ko‘proq buyum g‘olib', () => {
    const helper = {
      workerName: 'Azizbek',
      items: [{ isLead: false }, { isLead: false }, { isLead: false }],
    };
    const lead = {
      workerName: 'Umid',
      items: [{ isLead: true }, { isLead: true }],
    };
    expect(compareWorkshopLoad(helper, lead)).toBeLessThan(0);
    expect(pickBusiest([lead, helper]).name).toBe('Azizbek');
    expect(pickBusiest([lead, helper]).count).toBe(3);
  });

  it('teng hajmda asosiy (yulduzcha) g‘olib', () => {
    const helper = {
      workerName: 'Azizbek Usmonov',
      items: [
        {
          isLead: false,
          share: '0.25',
          area: '10',
          unitType: ServiceUnitType.SQ_METER,
        },
        {
          isLead: false,
          share: '0.5',
          area: '8',
          unitType: ServiceUnitType.SQ_METER,
        },
      ],
    };
    const lead = {
      workerName: 'Umid Qodirov',
      items: [
        {
          isLead: true,
          share: '0.25',
          area: '10',
          unitType: ServiceUnitType.SQ_METER,
        },
        {
          isLead: true,
          share: '0.5',
          area: '8',
          unitType: ServiceUnitType.SQ_METER,
        },
      ],
    };
    expect(pickBusiest([helper, lead]).name).toBe('Umid Qodirov');
  });

  it('bo‘sh jamoa — hech kim', () => {
    expect(pickBusiest([])).toEqual({ name: null, count: 0 });
    expect(pickBusiest([{ workerName: 'A', items: [] }])).toEqual({
      name: null,
      count: 0,
    });
  });
});
