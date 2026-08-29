import { clearItemStageLocations } from './item-stage-locations.util';

describe('clearItemStageLocations', () => {
  it('qayta yuvishda ikkala joy ham tozalanadi', () => {
    const item = { rackNumber: 'A-1', dryingLocation: '2-qator' };
    clearItemStageLocations(item, 'all');
    expect(item.rackNumber).toBeNull();
    expect(item.dryingLocation).toBeNull();
  });

  it('«yuvildi» bekorida faqat quritish joyi', () => {
    const item = { rackNumber: 'A-1', dryingLocation: '2-qator' };
    clearItemStageLocations(item, 'drying');
    expect(item.rackNumber).toBe('A-1');
    expect(item.dryingLocation).toBeNull();
  });

  it('«qadoqlandi» bekorida faqat javon', () => {
    const item = { rackNumber: 'A-1', dryingLocation: '2-qator' };
    clearItemStageLocations(item, 'rack');
    expect(item.rackNumber).toBeNull();
    expect(item.dryingLocation).toBe('2-qator');
  });
});
