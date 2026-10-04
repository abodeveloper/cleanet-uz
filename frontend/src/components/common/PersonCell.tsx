import { cn } from '@/lib/utils';
import { roleToneClass } from '@/lib/role-tone';

/**
 * Jadval katagida «kim» — ism, ostida ROL rangli belgi bo'lib (loyihadagi
 * boshqa rol belgilari bilan bir xil, `roleToneClass`). Ilgari rol ism
 * ostida mayda kulrang matn edi va ikki qator bir-biriga yopishib turardi.
 */
export function PersonCell({
  name,
  role,
  roleLabel,
  className,
}: {
  name: string | null | undefined;
  role?: string | null;
  roleLabel?: string | null;
  className?: string;
}) {
  if (!name) return <span className="text-muted-foreground">—</span>;
  return (
    <div className={cn('flex flex-col items-start gap-1.5', className)}>
      <span className="whitespace-nowrap text-sm font-medium text-foreground">{name}</span>
      {role ? (
        <span
          className={cn(
            'inline-flex whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-medium',
            roleToneClass(role),
          )}
        >
          {roleLabel ?? role}
        </span>
      ) : null}
    </div>
  );
}
