import { useState } from 'react';
import { cn } from '@/lib/utils';

/**
 * Kabinetning tayyor rasmlari — `public/kabinet/<nom>.webp`, hamma korxonaga bir xil.
 * Kod bilan chizilgan rasmlar «sodda va xunuk» deyildi (egasi, 2026-12-01, Mavsum
 * ilovasi bilan solishtirib): hajmli 3D rasmlar kerak, ular tayyorlanib qo'shiladi.
 * Fayl qo'shilganda nomi shu ro'yxatga yoziladi — yo'q faylni so'rab har ochilishda
 * 404 olmaslik uchun (rad etilgan: `onError` bilan taxmin qilish). Ro'yxatda yo'q
 * rasm o'rnida kod bilan chizilgani turadi.
 */
const READY = new Set<KabinetArtName>([]);

export type KabinetArtName =
  | 'banner-slogan'
  | 'banner-pickup'
  | 'banner-price'
  | 'banner-notify'
  | 'tile-order'
  | 'tile-orders'
  | 'tile-services'
  | 'item-carpet'
  | 'item-quilt'
  | 'item-curtain'
  | 'item-sofa'
  | 'item-pillow'
  | 'item-blanket'
  | 'item-mattress'
  | 'item-car_seat'
  | 'item-toy'
  | 'item-other';

/** Tayyor rasm bo'lsa — rasm, aks holda `fallback` (chizma). Fayl buzuq bo'lsa ham chizma. */
export function KabinetArt({
  name,
  className,
  fallback,
}: {
  name: KabinetArtName;
  className?: string;
  fallback: React.ReactNode;
}) {
  const [broken, setBroken] = useState(false);
  if (!READY.has(name) || broken) return <>{fallback}</>;
  return (
    <img
      src={`/kabinet/${name}.webp`}
      alt=""
      aria-hidden
      draggable={false}
      onError={() => setBroken(true)}
      className={cn('pointer-events-none select-none object-contain', className)}
    />
  );
}
