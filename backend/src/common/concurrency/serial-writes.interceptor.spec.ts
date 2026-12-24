import { defer, delay, lastValueFrom, of } from 'rxjs';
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
          getHandler: () => () => undefined,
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
    // Soat emas, TARTIB: yuklama ostida 15 ms chegarasi yolg'on yiqilardi.
    const log: string[] = [];
    const run = (user: string, company: string, k: string) =>
      press(user, company, () => log.push(`${k} boshlandi`)).then(() =>
        log.push(`${k} tugadi`),
      );
    await Promise.all([
      run('a', 'c1', 'birinchi'),
      run('b', 'c1', 'ikkinchi'),
      run('z', 'c2', 'boshqa'),
    ]);
    const at = (x: string) => log.indexOf(x);
    expect(at('ikkinchi boshlandi')).toBeGreaterThan(at('birinchi tugadi'));
    expect(at('boshqa boshlandi')).toBeLessThan(at('birinchi tugadi'));
  });
});
