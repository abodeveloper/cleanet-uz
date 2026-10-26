import {
  telegramGeocodeOptions,
  truncateTelegramButton,
} from './telegram-geocode';

describe('telegram geokod taklifi', () => {
  it('tugma matni qisqaradi', () => {
    expect(truncateTelegramButton('Chilonzor')).toBe('Chilonzor');
    expect(truncateTelegramButton('a'.repeat(80)).length).toBe(60);
    expect(truncateTelegramButton('a'.repeat(80)).endsWith('…')).toBe(true);
  });

  it('eng yaxshi N ta, yaroqsizlarni tashlaydi', () => {
    const opts = telegramGeocodeOptions(
      [
        { lat: 41.3, lng: 69.2, displayName: '  A  ' },
        { lat: NaN, lng: 1, displayName: 'B' },
        { lat: 41.4, lng: 69.3, displayName: 'C' },
        { lat: 41.5, lng: 69.4, displayName: 'D' },
        { lat: 41.6, lng: 69.5, displayName: 'E' },
      ],
      3,
    );
    expect(opts.map((o) => o.label)).toEqual(['A', 'C', 'D']);
    expect(opts[0].buttonLabel).toBe('A');
  });
});
