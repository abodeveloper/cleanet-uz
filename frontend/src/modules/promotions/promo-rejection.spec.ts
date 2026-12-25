import type { AxiosAdapter } from 'axios';
import { describe, expect, it } from 'vitest';
import { api } from '@/api';
import { promoRejectionOf } from './index';

describe('promokod rad etilgani', () => {
  // Haqiqiy `api` orqali: xato shaklini interceptor belgilaydi, qo'lda yasalgan xato buni sezmasdi.
  const reject = (data: object) => {
    const adapter: AxiosAdapter = (config) =>
      Promise.reject(Object.assign(new Error('x'), { config, response: { status: 400, data } }));
    return api.post('/x', {}, { adapter }).catch((e: unknown) => e);
  };

  it('sababi interceptordan keyin ham o‘qiladi', async () => {
    const e = await reject({ code: 'promo_rejected', reason: 'limit_reached', message: 'Aksiya limiti tugagan' });
    expect(promoRejectionOf(e)).toBe('limit_reached');
  });

  it('boshqa xato — null', async () => {
    expect(promoRejectionOf(await reject({ message: 'Mijoz topilmadi' }))).toBeNull();
    expect(promoRejectionOf(new Error('tarmoq'))).toBeNull();
  });
});
