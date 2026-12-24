import { CustomerStageArt } from '@/components/illustrations';
import { ServiceArt } from '@/components/illustrations/ServiceArt';
import { serviceKindOf } from '@/components/illustrations/service-kind';
import { mediaUrl } from '@/lib/media-url';
import { cn } from '@/lib/utils';

/**
 * Maqola muqovasi: korxona surati; bo'lmasa — buyumiga mos chizma (bo'sh kulrang
 * quti emas). Buyum xizmatdan, xizmat tanlanmagan bo'lsa sarlavhadan («Pardani
 * uyda…» — parda). Ro'yxatda hammasi bir xil chiqmasin — sahna `id` dan
 * tanlanadi va har safar o'sha qoladi.
 */
export function ArticleCover({
  article: a,
  big = false,
  className,
}: {
  article: { id: string; title: string; photo: string | null; service: { kind?: string | null } | null };
  /** Katta muqova — kichik qatordagi rasmdan yirikroq chizma. */
  big?: boolean;
  className?: string;
}) {
  const src = mediaUrl(a.photo);
  if (src) return <img src={src} alt="" loading="lazy" className={cn('object-cover', className)} />;
  const kind = serviceKindOf(a.service?.kind ?? null, a.title);
  const item = kind === 'other' ? 'carpet' : kind;
  if (item !== 'carpet' && item !== 'quilt' && item !== 'curtain') {
    return (
      <span className={cn('flex items-center justify-center bg-[#eef3f7]', className)} aria-hidden>
        <ServiceArt name="" kind={item} size={big ? 140 : 56} />
      </span>
    );
  }
  const n = [...a.id].reduce((sum, ch) => sum + ch.charCodeAt(0), 0);
  return (
    <span className={cn('flex items-center overflow-hidden', className)} aria-hidden>
      <CustomerStageArt scene={n % 2 ? 'ready' : 'washing'} item={item} className="shrink-0 !rounded-none" />
    </span>
  );
}
