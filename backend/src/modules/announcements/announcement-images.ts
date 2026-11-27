import { randomUUID } from 'crypto';
import { writeFile } from 'fs/promises';
import { join } from 'path';
import sharp from 'sharp';
import { ensureUploadDir } from '../../common/utils/upload-files.util';

const MAX_SIDE = 1600;

export function announcementUrlPrefix(companyId: string): string {
  return `/uploads/announcements/${companyId}/`;
}

/**
 * E'lon rasmi: burilish to'g'rilanadi, kichraytiriladi, JPEG, METADATA
 * O'CHIRILADI (`withMetadata` yo'q) — telefon suratidagi GPS ochiq
 * `/uploads` ga chiqmasin (portfolio rasmi bilan bir qoida).
 */
export async function saveAnnouncementPhoto(companyId: string, input: Buffer): Promise<string> {
  const out = await sharp(input)
    .rotate()
    .resize({ width: MAX_SIDE, height: MAX_SIDE, fit: 'inside', withoutEnlargement: true })
    .jpeg({ quality: 82, mozjpeg: true })
    .toBuffer();
  const name = `${randomUUID()}.jpg`;
  await writeFile(join(ensureUploadDir('announcements', companyId), name), out);
  return `${announcementUrlPrefix(companyId)}${name}`;
}
