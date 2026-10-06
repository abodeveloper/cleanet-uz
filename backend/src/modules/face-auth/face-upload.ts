import { BadRequestException } from '@nestjs/common';
import type { MulterOptions } from '@nestjs/platform-express/multer/interfaces/multer-options.interface';
import type { StorageEngine } from 'multer';

/** Yuz kadri: 3 MB gacha, faqat JPG/PNG/WEBP. Kiritish va kirish uchun bir xil. */
export const FACE_IMAGE_MAX_BYTES = 3 * 1024 * 1024;

export function faceImageUpload(storage: StorageEngine): MulterOptions {
  return {
    storage,
    limits: { fileSize: FACE_IMAGE_MAX_BYTES, files: 2 },
    fileFilter: (_req, file, cb) => {
      if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.mimetype)) {
        return cb(
          new BadRequestException(
            'Rasm uchun PNG, JPG yoki WEBP formatidan foydalaning',
          ),
          false,
        );
      }
      cb(null, true);
    },
  };
}
