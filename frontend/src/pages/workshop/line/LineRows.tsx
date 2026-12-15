import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { MapPin } from 'lucide-react';
import { ServiceArt } from '@/components/illustrations/ServiceArt';
import { useTranslation } from '@/i18n';
import { cn } from '@/lib/utils';
import { formatShortId } from '@/modules/orders';

/** Bo'lim sahifasidagi buyum — yuvish, qadoqlash va qo'shimcha ishda bir xil. */
export type LineItemFacts = {
  orderId: string;
  orderNumber: number;
  shortId: string;
  name: string;
  kind?: string | null;
  size?: string | null;
  customer?: string | null;
  place?: string | null;
  /** Shoshilinch, qayta yuvish, muddat belgilari. */
  badges?: ReactNode;
  /** Buyurtma izohi yoki quritish holati. */
  note?: ReactNode;
};

function Facts({ item, big }: { item: LineItemFacts; big?: boolean }) {
  return (
    <div className="flex min-w-0 flex-1 items-start gap-3 sm:items-center">
      <ServiceArt flat name={item.name} kind={item.kind} size={big ? 56 : 44} />
      <div className="flex min-w-0 flex-1 flex-col gap-x-4 gap-y-1 lg:flex-row lg:items-center">
        <div className="min-w-0 flex-1">
          <p className={cn('flex flex-wrap items-center gap-x-2 gap-y-1 font-semibold', big ? 'text-base' : 'text-[15px]')}>
            <span>
              {item.name}
              {item.size ? <span className="ml-1.5 text-[13px] font-normal text-muted-foreground">{item.size}</span> : null}
            </span>
            {item.badges}
          </p>
          <p className="mt-0.5 text-[13px] text-muted-foreground">
            <span className="mr-1.5 font-mono font-semibold text-foreground">{formatShortId(item.shortId)}</span>
            <Link to={`/orders/${item.orderId}`} className="hover:text-foreground hover:underline">
              №{' '}
              {item.orderNumber}
            </Link>
            {item.customer ? ` · ${item.customer}` : ''}
          </p>
          {item.note ? <div className="mt-1 text-[13px]">{item.note}</div> : null}
        </div>
        {item.place ? (
          <p className="flex items-center gap-1.5 text-[13px] lg:w-56 lg:shrink-0">
            <MapPin className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
            {item.place}
          </p>
        ) : null}
      </div>
    </div>
  );
}

const ACTIONS =
  'flex shrink-0 items-center gap-2 max-sm:flex-col-reverse max-sm:[&>button]:h-11 max-sm:[&>button]:w-full';

/** Qo'ldagi ish — sahifaning eng tepasida, tugatish tugmasi bilan. */
export function NowCard({ item, since, children }: { item: LineItemFacts; since: string; children: ReactNode }) {
  const { t } = useTranslation();
  return (
    <section className="rounded-xl bg-card p-4 shadow-[var(--shadow-card)] sm:p-5">
      <p className="mb-2 text-xs font-semibold text-success">
        {t('linePage.now')} · {since}
      </p>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
        <Facts item={item} big />
        <div className={ACTIONS}>{children}</div>
      </div>
    </section>
  );
}

export function LineSection({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-base font-semibold">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

/** Kompyuterda — bitta karta ichida qatorlar, telefonda har buyum alohida karta. */
export function LineList({ children }: { children: ReactNode }) {
  return (
    <ul className="max-sm:space-y-3 sm:divide-y sm:overflow-hidden sm:rounded-xl sm:bg-card sm:shadow-[var(--shadow-card)]">
      {children}
    </ul>
  );
}

export function LineRow({ item, children }: { item: LineItemFacts; children?: ReactNode }) {
  return (
    <li className="flex flex-col gap-3 p-4 max-sm:rounded-xl max-sm:bg-card max-sm:shadow-[var(--shadow-card)] sm:flex-row sm:items-center sm:px-5">
      <Facts item={item} />
      {children ? <div className={cn(ACTIONS, 'lg:min-w-36 lg:justify-end')}>{children}</div> : null}
    </li>
  );
}

/** Ish kimda: bosh harfi, ismi va qancha vaqtdan beri. */
export function PersonTag({ name, detail }: { name: string; detail?: string | null }) {
  return (
    // Telefonda amallar teskari ustunda — ism tugmadan TEPADA tursin.
    <span className="flex items-center gap-2 text-sm max-sm:order-1 max-sm:w-full">
      <span
        className="flex size-8 shrink-0 items-center justify-center rounded-full bg-accent text-xs font-semibold text-accent-foreground"
        aria-hidden
      >
        {name.trim().charAt(0).toUpperCase()}
      </span>
      <span className="font-medium">{name}</span>
      {detail ? <span className="text-muted-foreground">{detail}</span> : null}
    </span>
  );
}
