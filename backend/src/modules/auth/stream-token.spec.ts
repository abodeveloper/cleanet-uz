import type { Request } from 'express';
import { STREAM_PATH, streamQueryToken } from './stream-token';

const req = (path: string, token: unknown = 'jwt', method = 'GET') =>
  ({ method, path, query: { token } }) as unknown as Request;

describe('manzildagi token (?token=)', () => {
  it('jonli oqimda qabul qilinadi', () => {
    expect(streamQueryToken(req(STREAM_PATH))).toBe('jwt');
  });

  it.each(['/auth/sessions', '/orders', '/notifications', '/users/me'])(
    '%s da qabul qilinmaydi',
    (path) => expect(streamQueryToken(req(path))).toBeNull(),
  );

  it('boshqa usul, bo‘sh yoki takror token — yo‘q', () => {
    expect(streamQueryToken(req(STREAM_PATH, 'jwt', 'POST'))).toBeNull();
    expect(streamQueryToken(req(STREAM_PATH, ''))).toBeNull();
    expect(streamQueryToken(req(STREAM_PATH, ['a', 'b']))).toBeNull();
  });
});
