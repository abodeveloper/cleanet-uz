import {
  buildOrderServiceAddressSnapshot,
  hasOrderServiceAddress,
  resolveOrderServiceLocation,
  shouldStoreAsOrderServiceAddress,
} from './order-service-address.util';

describe('order-service-address', () => {
  const customer = {
    address: 'Chilonzor 5',
    addressDetails: '2-qavat',
    locationLat: '41.3',
    locationLng: '69.2',
  };

  it('bo‘sh buyurtma — mijoz manziliga tushadi', () => {
    const r = resolveOrderServiceLocation({}, customer);
    expect(r.isOverride).toBe(false);
    expect(r.address).toBe('Chilonzor 5');
    expect(r.locationLat).toBe('41.3');
  });

  it('buyurtma manzili ustun', () => {
    const r = resolveOrderServiceLocation(
      {
        serviceAddress: 'Yunusobod 12',
        serviceAddressDetails: null,
        serviceLocationLat: '41.4',
        serviceLocationLng: '69.3',
      },
      customer,
    );
    expect(r.isOverride).toBe(true);
    expect(r.address).toBe('Yunusobod 12');
    expect(r.locationLat).toBe('41.4');
  });

  it('faqat matn manzil ham override', () => {
    expect(
      hasOrderServiceAddress({
        serviceAddress: 'Ishxona',
        serviceAddressDetails: null,
        serviceLocationLat: null,
        serviceLocationLng: null,
      }),
    ).toBe(true);
  });

  it('buyurtmada matn bor, pin yo‘q — mijoz pinini oladi', () => {
    const r = resolveOrderServiceLocation(
      {
        serviceAddress: 'Ishxona',
        serviceAddressDetails: null,
        serviceLocationLat: null,
        serviceLocationLng: null,
      },
      customer,
    );
    expect(r.isOverride).toBe(true);
    expect(r.address).toBe('Ishxona');
    expect(r.locationLat).toBe('41.3');
    expect(r.locationLng).toBe('69.2');
  });

  it('profil bo‘sh — birinchi to‘ldirish kartaga', () => {
    expect(
      shouldStoreAsOrderServiceAddress(
        {
          address: null,
          addressDetails: null,
          locationLat: null,
          locationLng: null,
        },
        { address: 'Yangi', locationLat: 41, locationLng: 69 },
      ),
    ).toBe(false);
  });

  it('profil to‘liq — boshqa joy buyurtmaga', () => {
    expect(
      shouldStoreAsOrderServiceAddress(customer, {
        address: 'Yunusobod',
        locationLat: 41.4,
        locationLng: 69.3,
      }),
    ).toBe(true);
  });

  it('faqat orientir — kartaga qoladi', () => {
    expect(
      shouldStoreAsOrderServiceAddress(customer, {
        addressDetails: '3-qavat',
      }),
    ).toBe(false);
  });

  it('snapshot yamoqni to‘ldiradi', () => {
    const snap = buildOrderServiceAddressSnapshot(customer, {
      address: 'Yangi manzil',
      locationLat: 41.5,
      locationLng: 69.5,
    });
    expect(snap.serviceAddress).toBe('Yangi manzil');
    expect(snap.serviceAddressDetails).toBe('2-qavat');
    expect(snap.serviceLocationLat).toBe('41.5');
  });
});
