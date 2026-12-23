import { of } from 'rxjs';
import { delay } from 'rxjs/operators';
import { lastValueFrom, defer } from 'rxjs';
import { Reflector } from '@nestjs/core';
import { IncentivesController } from '../../modules/incentives/incentives.controller';
import { SerialWritesInterceptor } from './serial-writes.interceptor';

/**
 * Rag'bat qoidasi butun korxonaga bitta o'rin: ikki RAHBAR bir vaqtda yaratsa
 * ham (yo'lda raqam yo'q, odam boshqa) ikkinchisi birinchisini ko'radi.
 */
describe('SerialWritesInterceptor — korxona navbati', () => {
  const interceptor = new SerialWritesInterceptor(new Reflector(), {} as never);
  const press = (userId: string, companyId: string, task: () => void) =>
    lastValueFrom(
      interceptor.intercept(
        {
          getHandler: () => IncentivesController.prototype.create,
          getClass: () => IncentivesController,
          switchToHttp: () => ({
            getRequest: () => ({
              method: 'POST',
              params: {},
              user: { userId, companyId },
            }),
          }),
        } as never,
        {
          handle: () =>
            defer(() => {
              task();
              return of('ok').pipe(delay(20));
            }),
        },
      ),
    );

  it('bir korxonada navbat, boshqa korxona kutmaydi', async () => {
    const started: Record<string, number> = {};
    const mark = (k: string) => () => (started[k] = Date.now());
    await Promise.all([
      press('a', 'c1', mark('first')),
      press('b', 'c1', mark('second')),
      press('z', 'c2', mark('other')),
    ]);
    expect(started.second - started.first).toBeGreaterThanOrEqual(15);
    expect(started.other - started.first).toBeLessThan(15);
  });
});
