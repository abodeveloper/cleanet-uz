import { randomUUID } from 'crypto';
import { writeFile } from 'fs/promises';
import { join } from 'path';
import sharp from 'sharp';
import { ensureUploadDir } from '../../common/utils/upload-files.util';

/** Portfolio rasmi shu o'lchamdan katta saqlanmaydi (telefonda tiniq, og'ir emas). */
export const PORTFOLIO_MAX_SIDE = 1600;
const COMBINED_SIDE = 900;

export function portfolioDir(companyId: string): string {
  return ensureUploadDir('portfolio', companyId);
}

export function portfolioUrlPrefix(companyId: string): string {
  return `/uploads/portfolio/${companyId}/`;
}

/**
 * Yuklangan rasm: burilish to'g'rilanadi, kichraytiriladi, JPEG ga
 * o'giriladi va METADATA O'CHIRILADI. Telefon surati ichida GPS bor —
 * saqlansa mijoz uyining manzili ochiq internetga chiqib ketardi
 * (`/uploads` ochiq xizmat qilinadi). `sharp` metadata'ni faqat
 * `withMetadata()` so'ralganda saqlaydi.
 */
export async function savePortfolioPhoto(
  companyId: string,
  input: Buffer,
): Promise<string> {
  const out = await sharp(input)
    .rotate()
    .resize({
      width: PORTFOLIO_MAX_SIDE,
      height: PORTFOLIO_MAX_SIDE,
      fit: 'inside',
      withoutEnlargement: true,
    })
    .jpeg({ quality: 82, mozjpeg: true })
    .toBuffer();
  const name = `${randomUUID()}.jpg`;
  await writeFile(join(portfolioDir(companyId), name), out);
  return `${portfolioUrlPrefix(companyId)}${name}`;
}

/** Ikki tilli yorliq — albom rasmi tilga bog'lanmaydi. */
function labelSvg(text: string, width: number): Buffer {
  const w = Math.round(text.length * 15 + 36);
  return Buffer.from(`
    <svg width="${width}" height="70" xmlns="http://www.w3.org/2000/svg">
      <rect x="20" y="18" rx="17" ry="17" width="${w}" height="36" fill="rgba(15,23,42,0.72)"/>
      <text x="${20 + w / 2}" y="42" font-family="Arial, Helvetica, sans-serif" font-size="20"
            font-weight="700" fill="#ffffff" text-anchor="middle">${text}</text>
    </svg>`);
}

/**
 * Bot albomi uchun «OLDIN | KEYIN» birlashtirilgan rasm: chatda ikki
 * alohida rasm bir-biridan uzilib qoladi, bitta rasmda esa farq bir
 * qarashda ko'rinadi.
 */
export async function buildCombinedPhoto(
  companyId: string,
  beforePath: string,
  afterPath: string,
): Promise<string> {
  const half = async (path: string, label: string) =>
    sharp(path)
      .resize({ width: COMBINED_SIDE, height: COMBINED_SIDE, fit: 'cover' })
      .composite([{ input: labelSvg(label, COMBINED_SIDE), top: 0, left: 0 }])
      .jpeg({ quality: 82 })
      .toBuffer();
  const [left, right] = await Promise.all([
    half(beforePath, 'OLDIN · ДО'),
    half(afterPath, 'KEYIN · ПОСЛЕ'),
  ]);
  const gap = 8;
  const out = await sharp({
    create: {
      width: COMBINED_SIDE * 2 + gap,
      height: COMBINED_SIDE,
      channels: 3,
      background: '#ffffff',
    },
  })
    .composite([
      { input: left, left: 0, top: 0 },
      { input: right, left: COMBINED_SIDE + gap, top: 0 },
    ])
    .jpeg({ quality: 80, mozjpeg: true })
    .toBuffer();
  const name = `combined-${randomUUID()}.jpg`;
  await writeFile(join(portfolioDir(companyId), name), out);
  return `${portfolioUrlPrefix(companyId)}${name}`;
}
