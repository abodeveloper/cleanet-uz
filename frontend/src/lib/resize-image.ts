/**
 * Rasmni yuklashdan OLDIN brauzerda kichraytiradi.
 *
 * Telefon kamerasi 3–10 MB surat beradi, profil rasmi esa 2 MB bilan
 * cheklangan va ekranda baribir kichik doira bo'lib chiziladi. Kichraytirmasa
 * odam eng oddiy suratini ham yuklay olmasdi («File too large»).
 *
 * Kichik rasm o'zgarishsiz qaytadi; o'qib bo'lmagan fayl ham — uni server
 * o'z xabari bilan rad etadi.
 */
export async function downscaleImage(
  file: File,
  maxSide = 800,
  quality = 0.85,
): Promise<File> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    return file;
  }

  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  if (scale === 1 && file.size <= 500 * 1024) {
    bitmap.close();
    return file;
  }

  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext('2d')?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();

  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, 'image/jpeg', quality),
  );
  if (!blob) return file;

  const name = file.name.replace(/\.[^.]+$/, '') || 'image';
  return new File([blob], `${name}.jpg`, { type: 'image/jpeg' });
}
