import sharp from 'sharp';

/** Saqlanadigan rasmning eng katta tomoni (piksel). */
const FACE_PHOTO_MAX_PX = 480;

/**
 * Bazada saqlanadigan yuz rasmi: kichraytirilgan JPEG, EXIF (joy, qurilma)
 * tashlanadi. Kiritilgan yuz ham, rad etilgan urinish kadri ham SHU
 * shaklda — ikki xil qoida bo'lmasin.
 */
export function toStoredFacePhoto(image: Buffer): Promise<Buffer> {
  return sharp(image)
    .rotate()
    .resize(FACE_PHOTO_MAX_PX, FACE_PHOTO_MAX_PX, {
      fit: 'inside',
      withoutEnlargement: true,
    })
    .jpeg({ quality: 80 })
    .toBuffer();
}
