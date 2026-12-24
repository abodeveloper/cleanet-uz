import { randomUUID } from 'crypto';
import { writeFile } from 'fs/promises';
import { join } from 'path';
import sharp from 'sharp';
import { ensureUploadDir } from '../../common/utils/upload-files.util';

const MAX_SIDE = 1600;

export function articleUrlPrefix(companyId: string): string {
  return `/uploads/articles/${companyId}/`;
}

/**
 * Maqola rasmi — e'lon rasmi bilan bir qoida: burilish to'g'rilanadi,
 * kichraytiriladi, METADATA (telefon GPS'i) O'CHIRILADI: `/uploads` ochiq.
 */
export async function saveArticlePhoto(companyId: string, input: Buffer): Promise<string> {
  const out = await sharp(input)
    .rotate()
    .resize({ width: MAX_SIDE, height: MAX_SIDE, fit: 'inside', withoutEnlargement: true })
    .jpeg({ quality: 82, mozjpeg: true })
    .toBuffer();
  const name = `${randomUUID()}.jpg`;
  await writeFile(join(ensureUploadDir('articles', companyId), name), out);
  return `${articleUrlPrefix(companyId)}${name}`;
}
