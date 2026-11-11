import { BadRequestException } from '@nestjs/common';
import type { MulterOptions } from '@nestjs/platform-express/multer/interfaces/multer-options.interface';
import type { StorageEngine } from 'multer';

/** Shartnoma rasmi: telefon surati, 10 MB gacha; serverda kichraytiriladi. */
export const CONTRACT_IMAGE_MAX_BYTES = 10 * 1024 * 1024;

export function contractImageUpload(storage: StorageEngine): MulterOptions {
  return {
    storage,
    limits: { fileSize: CONTRACT_IMAGE_MAX_BYTES, files: 1 },
    fileFilter: (_req, file, cb) => {
      if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.mimetype)) {
        return cb(
          new BadRequestException('Rasm uchun JPG, PNG yoki WEBP formatidan foydalaning'),
          false,
        );
      }
      cb(null, true);
    },
  };
}
