import { Plus, X } from 'lucide-react';
import { ServiceFormSection } from '@/components/services/ServiceFormSection';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { MoneyInput } from '@/components/ui/money-input';
import { useTranslation } from '@/i18n';
import { cn } from '@/lib/utils';
import {
  addPart,
  cellKey,
  partProblem,
  removePart,
  renamePart,
  setCell,
  type GridAxis,
  type GridPart,
  type PriceGrid,
} from '@/modules/services';

type Props = {
  grid: PriceGrid;
  onChange: (next: PriceGrid) => void;
  unit: string;
  /** Xatolar faqat saqlash bosilgach. */
  checked: boolean;
};

/**
 * O'lchamlar, turlar va ularning narxlari. Nomlar ALOHIDA, narxlar ostida:
 * nomlar jadval sarlavhasida yozilsa telefonda sig'masdi. Bitta savolli
 * kategoriyada (gilam) jadval yo'q — nom va narx bir qatorda.
 */
export function PriceGridFields(props: Props) {
  const { grid, onChange } = props;
  const { t } = useTranslation();
  const two = !grid.hidden.sizes && !grid.hidden.types;
  const hidden = (['sizes', 'types'] as const).filter((a) => grid.hidden[a]);
  return (
    <div>
      {(['sizes', 'types'] as const).map((axis) =>
        grid.hidden[axis] ? null : (
          <ServiceFormSection key={axis} title={t(`servicesPage.grid.${axis}`)} hint={t(`servicesPage.grid.${axis}Hint`)}>
            <Parts {...props} axis={axis} priced={!two} />
          </ServiceFormSection>
        ),
      )}
      {two || hidden.length === 2 ? (
        <ServiceFormSection title={t('servicesPage.grid.prices')} hint={two ? t('servicesPage.grid.pricesHint') : undefined}>
          {two ? <Matrix {...props} /> : <Price {...props} size={grid.sizes[0]} type={grid.types[0]} className="max-w-56" />}
        </ServiceFormSection>
      ) : null}
      {hidden.length ? (
        <div className="flex flex-wrap gap-2 border-t border-border/70 pt-4 sm:pl-46">
          {hidden.map((axis) => (
            <Button key={axis} type="button" size="sm" variant="outline" onClick={() => onChange(addPart(grid, axis))}>
              <Plus className="size-4" />
              {t(`servicesPage.grid.ask.${axis}`)}
            </Button>
          ))}
        </div>
      ) : null}
    </div>
  );
}

function Parts({ axis, priced, ...props }: Props & { axis: GridAxis; priced: boolean }) {
  const { grid, onChange, checked } = props;
  const { t } = useTranslation();
  return (
    <>
      <div className={cn('grid gap-2', priced ? 'max-sm:gap-4' : 'sm:grid-cols-2')} data-axis={axis}>
        {grid[axis].map((p) => {
          const problem = checked ? partProblem(grid, axis, p) : null;
          return (
            <div key={p.id}>
              <div className={cn('grid items-center gap-2', 'grid-cols-[minmax(0,1fr)_2.25rem]', priced && 'sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_2.25rem]')}>
                <Input
                  value={p.name}
                  maxLength={60}
                  autoFocus={!p.name}
                  aria-label={t(`servicesPage.grid.${axis}`)}
                  aria-invalid={problem ? true : undefined}
                  placeholder={t(`servicesPage.grid.placeholder.${axis}`)}
                  onChange={(e) => onChange(renamePart(grid, axis, p.id, e.target.value))}
                  className={cn(problem && 'border-destructive')}
                />
                {priced ? (
                  <Price {...props} size={axis === 'sizes' ? p : grid.sizes[0]} type={axis === 'types' ? p : grid.types[0]} className="max-sm:order-1" />
                ) : null}
                <button
                  type="button"
                  aria-label={t('servicesPage.grid.remove', { name: p.name })}
                  title={t('serviceAddons.remove')}
                  onClick={() => onChange(removePart(grid, axis, p.id))}
                  className="flex size-9 items-center justify-center rounded-md text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                >
                  <X className="size-4" />
                </button>
              </div>
              {problem ? <p className="mt-1 text-xs text-destructive">{t(`servicesPage.grid.problem.${problem}`)}</p> : null}
            </div>
          );
        })}
      </div>
      <Button type="button" size="sm" variant="outline" onClick={() => onChange(addPart(grid, axis))}>
        <Plus className="size-4" />
        {t(`servicesPage.grid.add.${axis}`)}
      </Button>
    </>
  );
}

/** Kompyuterda jadval; telefonda har o'lcham ostida turlari ustma-ust. */
function Matrix(props: Props) {
  const { grid } = props;
  const { t } = useTranslation();
  const label = (p: GridPart) => p.name.trim() || t('servicesPage.grid.unnamed');
  return (
    <div
      className="space-y-4 sm:grid sm:items-center sm:gap-x-3 sm:gap-y-2 sm:space-y-0 sm:overflow-x-auto sm:p-0.5"
      style={{ gridTemplateColumns: `minmax(6rem, 8rem) repeat(${grid.types.length}, minmax(8.5rem, 1fr))` }}
      data-matrix
    >
      <span className="max-sm:hidden" />
      {grid.types.map((x) => (
        <span key={x.id} className="truncate text-sm font-medium max-sm:hidden" title={x.name}>
          {label(x)}
        </span>
      ))}
      {grid.sizes.map((size) => (
        <div key={size.id} className="space-y-2 sm:contents sm:space-y-0">
          <p className="text-sm font-medium wrap-break-word">{label(size)}</p>
          {grid.types.map((type) => (
            <div key={type.id} className="max-sm:grid max-sm:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)] max-sm:items-center max-sm:gap-3">
              <span className="truncate text-sm text-muted-foreground sm:hidden">{label(type)}</span>
              <Price {...props} size={size} type={type} />
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}

function Price({ grid, onChange, unit, size, type, className }: Props & { size: GridPart; type: GridPart; className?: string }) {
  const { t } = useTranslation();
  const key = cellKey(size, type);
  const name = [size.name, type.name].filter(Boolean).join(', ');
  return (
    <div className={className}>
      <MoneyInput
        aria-label={[name, t('servicesPage.type.price', { unit })].filter(Boolean).join(': ')}
        value={grid.cells[key]?.price ?? ''}
        onChange={(v) => onChange(setCell(grid, key, v))}
        suffix={t('serviceAddons.perUnit', { unit })}
      />
    </div>
  );
}
