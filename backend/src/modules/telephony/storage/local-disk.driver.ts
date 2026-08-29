import {
  createReadStream,
  createWriteStream,
  existsSync,
  mkdirSync,
} from 'node:fs';
import { rm, stat } from 'node:fs/promises';
import { dirname, isAbsolute, join, normalize, sep } from 'node:path';
import type { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { Injectable } from '@nestjs/common';
import type {
  ByteRange,
  RecordingStorageDriver,
} from './recording-storage.driver';

/**
 * Yozuvlarni serverning diskida saqlaydi.
 *
 * Papka `uploads/` dan TASHQARIDA: `uploads/` `main.ts` da statik tarzda
 * `/uploads` manzilida hammaga ochiq, suhbat yozuvi esa shaxsiy ma'lumot —
 * u faqat rol tekshiruvidan o'tgan endpoint orqali berilishi kerak.
 */
@Injectable()
export class LocalDiskDriver implements RecordingStorageDriver {
  readonly kind = 'local';

  private readonly root = join(process.cwd(), 'storage', 'recordings');

  get rootPath(): string {
    return this.root;
  }

  /**
   * `key` ni absolut yo'lga aylantiradi.
   *
   * Kalit bazadan kelsa ham ishonchli deb bilinmaydi: `..` bilan saqlagichdan
   * tashqariga chiqishga urinish yoki absolut yo'l bo'lsa `null` qaytariladi.
   */
  resolve(key: string | null): string | null {
    if (!key || isAbsolute(key)) return null;

    const absolute = normalize(join(this.root, key));
    return absolute.startsWith(this.root + sep) ? absolute : null;
  }

  async save(key: string, stream: Readable): Promise<{ size: number }> {
    const absolute = this.requirePath(key);
    const dir = dirname(absolute);
    if (!existsSync(dir)) {
      mkdirSync(dir, { recursive: true });
    }

    await pipeline(stream, createWriteStream(absolute));
    const { size } = await stat(absolute);
    return { size };
  }

  async stat(key: string): Promise<{ size: number } | null> {
    const absolute = this.resolve(key);
    if (!absolute || !existsSync(absolute)) return null;
    const { size } = await stat(absolute);
    return { size };
  }

  createReadStream(key: string, range?: ByteRange): Readable {
    const absolute = this.requirePath(key);
    return range
      ? createReadStream(absolute, { start: range.start, end: range.end })
      : createReadStream(absolute);
  }

  async remove(key: string): Promise<void> {
    const absolute = this.resolve(key);
    if (absolute) {
      await rm(absolute, { force: true });
    }
  }

  private requirePath(key: string): string {
    const absolute = this.resolve(key);
    if (!absolute) {
      throw new Error(`Yozuv yo‘li noto‘g‘ri: ${key}`);
    }
    return absolute;
  }
}
