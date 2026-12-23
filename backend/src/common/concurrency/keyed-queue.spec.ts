import { KeyedQueue } from './keyed-queue';

const tick = (ms = 5) => new Promise<void>((r) => setTimeout(r, ms));

describe('KeyedQueue', () => {
  it('bitta kalit — birin-ketin, tartib bilan', async () => {
    const queue = new KeyedQueue();
    const log: string[] = [];
    const job = (name: string) => async () => {
      log.push(`${name}+`);
      await tick();
      log.push(`${name}-`);
    };
    await Promise.all(['a', 'b', 'c'].map((n) => queue.run(['o1'], job(n))));
    expect(log).toEqual(['a+', 'a-', 'b+', 'b-', 'c+', 'c-']);
    await tick();
    expect(queue.size).toBe(0);
  });

  it('boshqa kalit kutmaydi', async () => {
    const queue = new KeyedQueue();
    const log: string[] = [];
    await Promise.all([
      queue.run(['o1'], async () => {
        await tick(20);
        log.push('o1');
      }),
      queue.run(['o2'], () => {
        log.push('o2');
        return Promise.resolve();
      }),
    ]);
    expect(log).toEqual(['o2', 'o1']);
  });

  it('xato navbatni to‘xtatmaydi va egasiga qaytadi', async () => {
    const queue = new KeyedQueue();
    const failed = queue.run(['o1'], () => Promise.reject(new Error('yo‘q')));
    const next = queue.run(['o1'], () => Promise.resolve('ok'));
    await expect(failed).rejects.toThrow('yo‘q');
    await expect(next).resolves.toBe('ok');
  });

  it('osilib qolgan amal qolganlarni abadiy ushlamaydi', async () => {
    const queue = new KeyedQueue(10);
    let finish!: () => void;
    const hung = queue.run(
      ['o1'],
      () => new Promise<void>((r) => (finish = r)),
    );
    await expect(queue.run(['o1'], () => Promise.resolve('ok'))).resolves.toBe(
      'ok',
    );
    finish();
    await hung;
  });

  it('buyurtma va xodim kaliti birga — o‘zaro qulflanib qolmaydi', async () => {
    const queue = new KeyedQueue();
    let running = 0;
    let most = 0;
    const job = async () => {
      running += 1;
      most = Math.max(most, running);
      await tick(1);
      running -= 1;
    };
    await Promise.all([
      queue.run(['order:1', 'user:a'], job),
      queue.run(['order:2', 'user:a'], job),
      queue.run(['order:1', 'user:b'], job),
      queue.run(['order:2', 'user:b'], job),
    ]);
    expect(most).toBeLessThanOrEqual(2);
  });
});
