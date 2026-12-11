import { describe, expect, it } from 'vitest';
import type { OrderFormService } from '@/modules/orders/types/order.types';
import {
  groupServiceTiles,
  pickAvailable,
  serviceForPick,
  serviceNameParts,
  tileOfService,
} from './service-tiles';

const svc = (
  id: string,
  itemName: string | null,
  variantName: string | null,
  sizeName: string | null = null,
  typeName: string | null = null,
  name = itemName ? `${itemName} yuvish (${variantName})` : id,
): OrderFormService => ({
  id,
  name,
  unitType: 'piece',
  pricePerUnit: '10000',
  itemKind: null,
  itemName,
  variantName,
  sizeName,
  typeName,
});

const services = [
  svc('g-oddiy', 'Gilam', 'Oddiy', null, 'Oddiy'),
  svc('k-2-qalin', 'Ko‘rpa', '2 kishilik, qalin', '2 kishilik', 'Qalin'),
  svc('k-1-qalin', 'Ko‘rpa', '1 kishilik, qalin', '1 kishilik', 'Qalin'),
  svc('k-1-par', 'Ko‘rpa', '1 kishilik, par', '1 kishilik', 'Par'),
  svc('g-ipak', 'Gilam', 'Ipak', null, 'Ipak'),
  svc('kreslo', 'Kreslo', null, null, null, 'Kreslo yuvish'),
  svc('eski', null, null, null, null, 'Maxsus tozalash'),
];

describe('groupServiceTiles', () => {
  it('groups by item in server order and splits size × type', () => {
    const tiles = groupServiceTiles(services);
    expect(tiles.map((t) => t.name)).toEqual(['Gilam', 'Ko‘rpa', 'Kreslo', 'Maxsus tozalash']);
    const korpa = tiles[1]!;
    expect(korpa.sizes).toEqual(['2 kishilik', '1 kishilik']);
    expect(korpa.types).toEqual(['Qalin', 'Par']);
    expect(tiles[0]!.sizes).toEqual([]);
    expect(tiles[0]!.types).toEqual(['Oddiy', 'Ipak']);
  });

  it('resolves a service only when every asked question is answered', () => {
    const korpa = groupServiceTiles(services)[1]!;
    expect(serviceForPick(korpa, { size: '1 kishilik', type: '' })).toBeUndefined();
    expect(serviceForPick(korpa, { size: '1 kishilik', type: 'Par' })?.id).toBe('k-1-par');
    const gilam = groupServiceTiles(services)[0]!;
    expect(serviceForPick(gilam, { size: '', type: 'Ipak' })?.id).toBe('g-ipak');
  });

  it('a single-service item needs no second step', () => {
    const kreslo = groupServiceTiles(services)[2]!;
    expect(serviceForPick(kreslo, { size: '', type: '' })?.id).toBe('kreslo');
  });

  it('disables a type that does not exist for the chosen size', () => {
    const korpa = groupServiceTiles(services)[1]!;
    expect(pickAvailable(korpa, 'type', 'Par', { size: '2 kishilik', type: '' })).toBe(false);
    expect(pickAvailable(korpa, 'type', 'Par', { size: '1 kishilik', type: '' })).toBe(true);
  });

  it('finds the tile of a chosen service and titles it shortly', () => {
    const tiles = groupServiceTiles(services);
    expect(tileOfService(tiles, 'k-1-par')?.name).toBe('Ko‘rpa');
    expect(serviceNameParts(services[0]!)).toEqual({ item: 'Gilam', variants: ['Oddiy'] });
    expect(serviceNameParts(services[5]!)).toEqual({ item: 'Kreslo yuvish', variants: [] });
  });
});
