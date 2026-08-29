import { cn } from '@/lib/utils';
import { formatShortId } from '@/modules/orders/utils/short-id';

type Props = {
  value: string | null | undefined;
  className?: string;
  title?: string;
  as?: 'span' | 'code';
};

/**
 * Buyum / buyurtma shortId — bir qatorda (23-1 pastga tushmaydi).
 */
export function ShortId({
  value,
  className,
  title,
  as: Tag = 'span',
}: Props) {
  if (!value) {
    return <Tag className={cn('font-mono', className)}>—</Tag>;
  }
  return (
    <Tag
      className={cn('whitespace-nowrap font-mono', className)}
      title={title ?? value}
    >
      {formatShortId(value)}
    </Tag>
  );
}
