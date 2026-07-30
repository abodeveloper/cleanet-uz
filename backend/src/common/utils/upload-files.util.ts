import { existsSync, mkdirSync, unlinkSync } from 'fs';
import { extname, join } from 'path';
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

/** `/uploads/...` → absolut fayl yo‘li (yo‘q bo‘lsa null). */
export function resolveLocalUploadPath(
  url: string | null | undefined,
): string | null {
  if (!isLocalUploadPath(url)) return null;
  const relative = url.replace(/^\//, '');
  if (!relative.startsWith('uploads/')) return null;
  const filePath = join(process.cwd(), relative);
  return existsSync(filePath) ? filePath : null;
}

export function deleteLocalUpload(url: string | null | undefined) {
  if (!isLocalUploadPath(url)) return;

  const relative = url.replace(/^\//, '');
  if (!relative.startsWith('uploads/')) return;

  const filePath = join(process.cwd(), relative);
  if (existsSync(filePath)) {
    try {
      unlinkSync(filePath);
    } catch {
      // File may have been deleted already or permission denied — safe to ignore
    }
  }
}

export function buildLogoFilename(originalName: string) {
  const ext = extname(originalName).toLowerCase();
  const safeExt = ['.png', '.jpg', '.jpeg', '.webp', '.svg'].includes(ext)
    ? ext
    : '.png';
  return `${randomUUID()}${safeExt}`;
}

export function buildLogoUrl(companyId: string, filename: string) {
  return `/uploads/logos/${companyId}/${filename}`;
}

export function buildAvatarUrl(userId: string, filename: string) {
  return `/uploads/avatars/${userId}/${filename}`;
}
