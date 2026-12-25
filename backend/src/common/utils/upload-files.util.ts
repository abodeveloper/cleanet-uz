import { existsSync, mkdirSync, unlinkSync } from 'fs';
import { extname, join, resolve, sep } from 'path';
import { randomUUID } from 'crypto';

const uploadsRoot = join(process.cwd(), 'uploads');

export function ensureUploadDir(...segments: string[]) {
  const dir = join(uploadsRoot, ...segments);
  if (!existsSync(dir)) {
    mkdirSync(dir, { recursive: true });
  }
  return dir;
}

export function isLocalUploadPath(
  url: string | null | undefined,
): url is string {
  return Boolean(url && url.startsWith('/uploads/'));
}

/** Diskdagi yo'l — faqat `uploads` papkasi ICHIDA (`..` bilan chiqib bo'lmaydi). */
function insideUploads(url: string): string | null {
  const filePath = resolve(process.cwd(), url.replace(/^\//, ''));
  return filePath.startsWith(uploadsRoot + sep) ? filePath : null;
}

/** `/uploads/...` → absolut fayl yo‘li (yo‘q bo‘lsa null). */
export function resolveLocalUploadPath(
  url: string | null | undefined,
): string | null {
  if (!isLocalUploadPath(url)) return null;
  const filePath = insideUploads(url);
  return filePath && existsSync(filePath) ? filePath : null;
}

export function deleteLocalUpload(url: string | null | undefined) {
  if (!isLocalUploadPath(url)) return;

  const filePath = insideUploads(url);
  if (filePath && existsSync(filePath)) {
    try {
      unlinkSync(filePath);
    } catch {
      // File may have been deleted already or permission denied — safe to ignore
    }
  }
}

const PHOTO_EXTENSIONS = ['.png', '.jpg', '.jpeg', '.webp'];

function randomName(originalName: string, allowed: string[]) {
  const ext = extname(originalName).toLowerCase();
  return `${randomUUID()}${allowed.includes(ext) ? ext : '.png'}`;
}

/**
 * Xodim yuklaydigan surat (chek, dalil, profil). SVG YO'Q: uning ichida skript
 * bo'lishi mumkin. Nom kengaytmasi va `mimetype` ni yuboruvchi o'zi yozadi —
 * faqat `mimetype` ga qarash yetmaydi, chunki Express turni kengaytmadan oladi.
 */
export function buildPhotoFilename(originalName: string) {
  return randomName(originalName, PHOTO_EXTENSIONS);
}

/** Korxona logosi — SVG ham mumkin (faqat egasi yuklaydi, `UPLOADS_CSP`). */
export function buildLogoFilename(originalName: string) {
  return randomName(originalName, [...PHOTO_EXTENSIONS, '.svg']);
}

export function buildLogoUrl(companyId: string, filename: string) {
  return `/uploads/logos/${companyId}/${filename}`;
}

export function buildAvatarUrl(userId: string, filename: string) {
  return `/uploads/avatars/${userId}/${filename}`;
}
