import { Readable } from 'node:stream';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, sep } from 'node:path';
import { LocalDiskDriver } from './local-disk.driver';
import { buildRecordingKey } from './recording-key.util';

describe('LocalDiskDriver', () => {
  // Drayver ildizini konstruktorda `process.cwd()` dan oladi. Test haqiqiy
  // `backend/storage` ga (shaxsiy yozuvlar papkasi) yozmasin — vaqtinchalik
  // papkada yaratamiz va cwd ni darhol qaytaramiz.
  let driver: LocalDiskDriver;
  let sandboxDir: string;
  const companyId = '11111111-1111-1111-1111-111111111111';
  const callId = '22222222-2222-2222-2222-222222222222';
  const key = buildRecordingKey(companyId, callId);

  beforeAll(async () => {
    sandboxDir = await mkdtemp(join(tmpdir(), 'cleanet-recordings-'));
    const previous = process.cwd();
    process.chdir(sandboxDir);
    try {
      driver = new LocalDiskDriver();
    } finally {
      process.chdir(previous);
    }
  });

  afterAll(async () => {
    await rm(sandboxDir, { recursive: true, force: true });
  });

  it('yozuvlar `uploads/` dan tashqarida saqlanadi (statik ochilmasin)', () => {
    // `uploads/` papkasi `/uploads` manzilida hammaga ochiq — yozuv u yerda
    // bo'lsa, rol tekshiruvisiz tinglash mumkin bo'lib qolardi.
    expect(driver.rootPath).not.toContain(`${sep}uploads`);
    expect(driver.rootPath.endsWith(join('storage', 'recordings'))).toBe(true);
  });

  it('kalit korxona bo‘yicha ajratiladi', () => {
    expect(key).toBe(`${companyId}/${callId}.mp3`);
  });

  it('saqlagichdan tashqariga chiqishga urinishni rad etadi', () => {
    // Kalit bazadan kelsa ham unga ishonmaymiz (path traversal).
    expect(driver.resolve('../../etc/passwd')).toBeNull();
    expect(driver.resolve(`${companyId}/../../../secrets.env`)).toBeNull();
    expect(driver.resolve('/etc/passwd')).toBeNull();
    expect(driver.resolve(null)).toBeNull();
    expect(driver.resolve('')).toBeNull();
  });

  it('saqlaydi, hajmini biladi, oraliq o‘qiydi va o‘chiradi', async () => {
    const content = Buffer.from('0123456789');

    const { size } = await driver.save(key, Readable.from(content));
    expect(size).toBe(10);
    expect(await driver.stat(key)).toEqual({ size: 10 });

    const chunks: Buffer[] = [];
    for await (const chunk of driver.createReadStream(key, {
      start: 2,
      end: 5,
    })) {
      chunks.push(chunk as Buffer);
    }
    expect(Buffer.concat(chunks).toString()).toBe('2345');

    await driver.remove(key);
    expect(await driver.stat(key)).toBeNull();
  });

  it('yo‘q faylda stat null qaytaradi', async () => {
    expect(await driver.stat(`${companyId}/yoq.mp3`)).toBeNull();
  });
});
