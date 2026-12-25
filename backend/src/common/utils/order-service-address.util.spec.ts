import {
  buildOrderServiceAddressSnapshot,
  cardPlaceFromRequest,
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

  it('matn kartadagi bilan bir xil, pin yo‘q — karta pini va tafsiloti', () => {
    const r = resolveOrderServiceLocation(
      {
        serviceAddress: ' chilonzor  5 ',
        serviceLocationLat: null,
        serviceLocationLng: null,
      },
      customer,
    );
    expect(r.isOverride).toBe(true);
    expect(r.locationLat).toBe('41.3');
    expect(r.addressDetails).toBe('2-qavat');
  });

  it('BOSHQA manzil, pin yo‘q — kartadagi joy yopishmaydi', () => {
    const r = resolveOrderServiceLocation(
      {
        serviceAddress: 'Ishxona',
        serviceLocationLat: null,
        serviceLocationLng: null,
      },
      customer,
    );
    expect(r).toMatchObject({
      address: 'Ishxona',
      addressDetails: null,
      locationLat: null,
      locationLng: null,
      pinSource: null,
      isOverride: true,
    });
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

  it('snapshot: nuqtasiz yangi manzilga kartadagi nuqta ko‘chmaydi, matn tuzatilsa qoladi', () => {
    const patch = { address: 'Yunusobod 12' };
    expect(
      buildOrderServiceAddressSnapshot(customer, patch, { hasPin: false }),
    ).toMatchObject({ serviceLocationLat: null, servicePinSource: null });
    expect(
      buildOrderServiceAddressSnapshot(customer, patch, { hasPin: true })
        .serviceLocationLat,
    ).toBe('41.3');
  });

  describe('so‘rovdagi joy kartaga', () => {
    const here = { lat: 41.4, lng: 69.3 };
    const empty = { address: null, locationLat: null, locationLng: null };
    it('boshqa manzil — kartaga tegilmaydi (matn ham, nuqta ham)', () => {
      expect(
        cardPlaceFromRequest(customer, {
          addressText: 'Yunusobod 12',
          location: here,
        }),
      ).toBeNull();
      expect(
        cardPlaceFromRequest(customer, { addressText: null, location: here }),
      ).toBeNull();
    });
    it('o‘sha manzil — nuqtasi aniqlashadi', () => {
      expect(
        cardPlaceFromRequest(customer, {
          addressText: 'Chilonzor 5 · 2-qavat',
          location: here,
        }),
      ).toEqual({ location: here });
    });
    it('bo‘sh karta — ikkalasi birga; nuqtasi bor matnsiz karta — faqat birga', () => {
      expect(
        cardPlaceFromRequest(empty, { addressText: 'Yangi', location: here }),
      ).toEqual({ address: 'Yangi', location: here });
      const pinOnly = {
        address: null,
        locationLat: '41.3',
        locationLng: '69.2',
      };
      expect(
        cardPlaceFromRequest(pinOnly, { addressText: 'Yangi', location: null }),
      ).toBeNull();
      expect(
        cardPlaceFromRequest(pinOnly, { addressText: 'Yangi', location: here }),
      ).toEqual({ address: 'Yangi', location: here });
    });
  });
});
