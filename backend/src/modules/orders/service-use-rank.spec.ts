import { rankServicesByUse } from './service-use-rank';

const services = [
  { id: 'adyol', name: 'Adyol yuvish' },
  { id: 'chexol', name: 'Avto chexol' },
  { id: 'gilam', name: 'Gilam yuvish' },
  { id: 'parda', name: 'Parda yuvish' },
];

describe('rankServicesByUse', () => {
  it('puts the most used first, the rest alphabetically', () => {
    const ranked = rankServicesByUse(
      services,
      new Map([
        ['gilam', 40],
        ['parda', 3],
      ]),
    );
    expect(ranked.map((s) => s.id)).toEqual([
      'gilam',
      'parda',
      'adyol',
      'chexol',
    ]);
  });

  it('keeps alphabetical order when nothing is used yet', () => {
    expect(rankServicesByUse(services, new Map()).map((s) => s.id)).toEqual([
      'adyol',
      'chexol',
      'gilam',
      'parda',
    ]);
  });
});
