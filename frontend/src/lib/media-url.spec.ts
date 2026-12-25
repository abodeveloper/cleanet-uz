import { describe, expect, it } from 'vitest';
import { mediaUrl } from './media-url';

describe('mediaUrl', () => {
  it('o‘zimizdagi rasm yo‘li o‘zgarmaydi', () => {
    expect(mediaUrl('/uploads/a.png')).toMatch(/\/uploads\/a\.png$/);
  });

  it('yashirin begona sayt havolaga aylanmaydi', () => {
    expect(mediaUrl('//evil.example/login')).toBeNull();
    expect(mediaUrl('/\\evil.example/login')).toBeNull();
    expect(mediaUrl('\\\\evil.example/login')).toBeNull();
  });
});
