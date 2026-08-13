import { Factory, MapPin } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { useTranslation } from '@/i18n';
import { cn } from '@/lib/utils';

type FulfillmentMode = 'workshop' | 'on_site' | string | null | undefined;

/**
 * Bajarish turi — Holat badge’idan ajraladi:
 * Joyida = MapPin + indigo; Sex = Factory + outline.
 */
export function FulfillmentModeBadge({
  mode,
  short = false,
  className,
}: {
  mode?: FulfillmentMode;
  /** Jadval uchun qisqa yorliq (Joyida / Sex) */
  short?: boolean;
  className?: string;
}) {
  const { t } = useTranslation();
  const resolved = mode === 'on_site' ? 'on_site' : 'workshop';
  const isOnSite = resolved === 'on_site';
  const label = short
    ? t(`fulfillmentMode.short.${resolved}`)
    : t(`fulfillmentMode.${resolved}`);
  const Icon = isOnSite ? MapPin : Factory;

  return (
    <Badge
      variant={isOnSite ? 'info' : 'outline'}
      className={cn('gap-1', className)}
      title={t(`fulfillmentMode.${resolved}`)}
    >
      <Icon className="size-3 shrink-0" aria-hidden />
      {label}
    </Badge>
  );
}

/** Joyida qator — chapda nozik indigo chiziq (Holat/yashil bilan aralashmasin). */
export function fulfillmentRowAccentClass(
  mode?: FulfillmentMode,
): string | undefined {
  if (mode !== 'on_site') return undefined;
  return 'border-l-[3px] border-l-indigo-500';
}
