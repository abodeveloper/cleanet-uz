import databaseConfig from './database.config';

/** Sabab va o'lchov — `database.config.ts`: JIT yoqilsa katta korxonada sahifa ochilmaydi. */
it('Postgres JIT har ulanishda o‘chiq', () => {
  expect(databaseConfig().extra).toEqual({ options: '-c jit=off' });
});
