import { Link } from 'react-router-dom';
import {
  CheckCircle2,
  Home,
  Loader2,
  MapPin,
  Package,
  PackageX,
  Phone,
  QrCode,
  ScanLine,
  Truck,
  Warehouse,
  type LucideIcon,
} from 'lucide-react';
import { HintTooltip } from '@/components/common';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { useTranslation } from '@/i18n';
import { useFormatDate } from '@/i18n/useFormatDate';
import { canAccessRoute } from '@/lib/role-access';
import { cn } from '@/lib/utils';
import {
  useCompanyAllowedActions,
  useCompanyPermissions,
} from '@/modules/companies';
import {
  itemMeasure,
  itemNameFromService,
  resolveItemWhereabouts,
  type ItemWhereaboutsKind,
} from '@/modules/item-labels';
import { useItemDetail } from '@/modules/orders/hooks/useOrders';
import { useAuthStore } from '@/stores/auth-store';

const ICON: Record<ItemWhereaboutsKind, LucideIcon> = {
  removed: PackageX,
  customer: Home,
  van: Truck,
  handover: MapPin,
  workshop: MapPin,
  rack: Package,
  warehouse: Warehouse,
  delivery: Truck,
  delivered: CheckCircle2,
  on_site: Home,
};

const TONE = {
  neutral: 'bg-primary/10 text-primary',
  muted: 'bg-muted text-muted-foreground',
  warning: 'bg-amber-500/10 text-amber-600 dark:text-amber-400',
  danger: 'bg-destructive/10 text-destructive',
} as const;

/**
 * Sarlavhadagi «Buyumni tekshirish» natijasi: buyum NIMA, TIZIM bo'yicha QAYERDA va
 * KIMDA — avval javob, keyin o'tish tugmalari. Ilgari skaner to'g'ridan-to'g'ri
 * buyurtma sahifasiga otardi va odam javobni o'zi yig'ardi.
 */
export function ItemFoundDialog({
  itemId,
  onClose,
  onScanAgain,
}: {
  itemId: string | null;
  onClose: () => void;
  onScanAgain: () => void;
}) {
  const { t } = useTranslation();
  const { formatDateTime } = useFormatDate();
  const { data: item, isLoading, isError } = useItemDetail(itemId ?? '');
  const role = useAuthStore((s) => s.user?.role);
  const perms = useCompanyPermissions();
  const allowed = useCompanyAllowedActions();

  const view = item ? resolveItemWhereabouts(item) : null;
  const Icon = view ? ICON[view.kind] : MapPin;
  const name = item ? itemNameFromService(item.serviceName, item.itemName) : null;
  const measure = item
    ? itemMeasure(
        {
          unitType: (item.unitType as 'sq_meter' | 'piece' | 'kg' | null) ?? null,
          quantity: item.quantity,
          area: item.area,
          width: item.width,
          length: item.length,
        },
        t,
      )
    : null;
  const canOpenItem = canAccessRoute(role, '/orders/:orderId/items/:itemId', perms, allowed);
  const canOpenOrder = canAccessRoute(role, '/orders', perms, allowed);

  return (
    <Dialog open={itemId != null} onOpenChange={(open) => (!open ? onClose() : null)}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t('itemLabels.whereabouts.title')}</DialogTitle>
        </DialogHeader>
        <DialogBody className="space-y-4">
          {isLoading ? (
            <div className="grid place-items-center py-10 text-muted-foreground">
              <Loader2 className="size-5 animate-spin" />
            </div>
          ) : isError || !item || !view ? (
            <p className="py-6 text-center text-sm text-muted-foreground">
              {t('itemDetail.notFound')}
            </p>
          ) : (
            <>
              <div className="flex items-center gap-3.5 rounded-xl border border-border/70 bg-card p-3.5">
                <span className="grid size-12 shrink-0 place-items-center rounded-lg bg-muted text-foreground/70">
                  <QrCode className="size-6" />
                </span>
                <div className="min-w-0">
                  <p className="text-2xl font-bold leading-none tracking-tight">
                    <span className="text-muted-foreground/70">№</span> {item.shortId}
                  </p>
                  {name || measure ? (
                    <p className="mt-1.5 flex flex-wrap gap-x-2 text-sm text-muted-foreground">
                      <span className="font-medium text-foreground">{name}</span>
                      {measure ? <span className="whitespace-nowrap">{measure}</span> : null}
                    </p>
                  ) : null}
                </div>
              </div>

              <section className="space-y-1.5">
                <SectionLabel>{t('itemLabels.whereabouts.now')}</SectionLabel>
                <div className="overflow-hidden rounded-xl border border-border/70 bg-card">
                  <div className="flex items-start gap-3 p-3.5">
                    <span
                      className={cn(
                        'grid size-10 shrink-0 place-items-center rounded-lg',
                        TONE[view.tone],
                      )}
                    >
                      <Icon className="size-5" />
                    </span>
                    <div className="min-w-0 flex-1 space-y-0.5 pt-0.5">
                      <p className="font-semibold leading-snug">{t(view.titleKey)}</p>
                      {view.hintKey ? (
                        <p className="text-sm leading-snug text-muted-foreground">
                          {t(view.hintKey)}
                        </p>
                      ) : null}
                    </div>
                    {view.places.map((p) => (
                      // Joy kodi — odam aynan shuni izlaydi, shuning uchun katta.
                      <div
                        key={p.labelKey}
                        className="shrink-0 rounded-lg border border-border/70 bg-muted/40 px-3 py-1.5 text-center"
                      >
                        <p className="max-w-24 text-[10px] leading-tight text-muted-foreground">
                          {t(p.labelKey)}
                        </p>
                        <p className="font-mono text-xl font-bold leading-tight">{p.value}</p>
                      </div>
                    ))}
                  </div>
                  {view.person || view.at || view.reason ? (
                    <div className="space-y-2 border-t border-border/60 bg-muted/20 px-3.5 py-2.5 text-sm">
                      {view.person ? (
                        <div className="flex items-center gap-2.5">
                          <span className="grid size-7 shrink-0 place-items-center rounded-full bg-primary/10 text-xs font-semibold text-primary">
                            {view.person.name.trim().charAt(0).toUpperCase()}
                          </span>
                          <span className="min-w-0 truncate font-medium">{view.person.name}</span>
                          <span className="ml-auto shrink-0 text-xs text-muted-foreground">
                            {t(view.person.labelKey)}
                          </span>
                        </div>
                      ) : null}
                      {view.at ? (
                        <Row label={t(view.at.labelKey)} value={formatDateTime(view.at.value)} />
                      ) : null}
                      {view.reason ? (
                        <Row label={t('itemLabels.whereabouts.reason')} value={view.reason} />
                      ) : null}
                    </div>
                  ) : null}
                </div>
              </section>

              <section className="space-y-1.5">
                <SectionLabel>{t('itemLabels.whereabouts.order')}</SectionLabel>
                <div className="flex items-center gap-3 rounded-xl border border-border/70 bg-card p-3.5">
                  {item.orderNumber != null ? (
                    <span className="shrink-0 rounded-md bg-muted px-2 py-1 font-mono text-sm font-bold">
                      № {item.orderNumber}
                    </span>
                  ) : null}
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium">{item.customerFullName || '—'}</p>
                    {item.customerPhone ? (
                      <p className="text-sm text-muted-foreground">{item.customerPhone}</p>
                    ) : null}
                  </div>
                  {item.customerPhone ? (
                    <HintTooltip label={t('itemLabels.whereabouts.call')}>
                      <Button variant="outline" size="icon" asChild>
                        <a
                          href={`tel:${item.customerPhone}`}
                          aria-label={t('itemLabels.whereabouts.call')}
                        >
                          <Phone />
                        </a>
                      </Button>
                    </HintTooltip>
                  ) : null}
                </div>
              </section>
            </>
          )}
        </DialogBody>
        <DialogFooter className="sm:flex-col sm:justify-start">
          {item ? (
            <div className="flex flex-col gap-2 sm:flex-row">
              {canOpenOrder ? (
                <Button variant="outline" className="sm:flex-1" asChild onClick={onClose}>
                  <Link to={`/orders/${item.orderId}`}>{t('itemLabels.whereabouts.openOrder')}</Link>
                </Button>
              ) : null}
              {canOpenItem ? (
                <Button className="sm:flex-1" asChild onClick={onClose}>
                  <Link to={`/orders/${item.orderId}/items/${item.id}`}>
                    {t('itemLabels.whereabouts.openItem')}
                  </Link>
                </Button>
              ) : null}
            </div>
          ) : null}
          <Button type="button" variant="ghost" className="text-muted-foreground" onClick={onScanAgain}>
            <ScanLine />
            {t('itemLabels.whereabouts.scanAgain')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function SectionLabel({ children }: { children: React.ReactNode }) {
  return (
    <p className="px-0.5 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
      {children}
    </p>
  );
}

function Row({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex gap-3">
      <dt className="w-24 shrink-0 text-muted-foreground">{label}</dt>
      <dd className="min-w-0 font-medium">{value}</dd>
    </div>
  );
}
