import { Link } from 'react-router-dom';
import { useTranslation } from '@/i18n';
import { cn } from '@/lib/utils';
import { PlatformLogo } from './PlatformLogo';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';

interface PlatformBrandProps {
  collapsed?: boolean;
  compact?: boolean;
  large?: boolean;
  linkable?: boolean;
  className?: string;
}

function BrandContent({
  collapsed,
  compact,
  large,
  name,
  tagline,
  className,
}: {
  collapsed?: boolean;
  compact?: boolean;
  large?: boolean;
  name: string;
  tagline: string;
  className?: string;
}) {
  if (collapsed) {
    return (
      <div className={cn('flex justify-center', className)}>
        <PlatformLogo className="size-8" iconClassName="size-4" />
      </div>
    );
  }

  return (
    <div className={cn('flex min-w-0 items-center gap-2.5', large && 'gap-3', className)}>
      <PlatformLogo
        className={cn('shrink-0', large ? 'size-12' : compact ? 'size-9' : 'size-10')}
        iconClassName={large ? 'size-6' : compact ? 'size-4' : 'size-5'}
      />
      <div className="min-w-0">
        <p
          className={cn(
            'truncate font-semibold tracking-tight text-sidebar-foreground',
            large ? 'text-xl' : compact ? 'text-sm' : 'text-sm',
          )}
        >
          {name}
        </p>
        <p
          className={cn(
            'truncate text-sidebar-foreground/45',
            large ? 'text-sm' : compact ? 'text-[10px]' : 'text-xs',
          )}
        >
          {tagline}
        </p>
      </div>
    </div>
  );
}

/** SmartWash ERP platforma brendi — login va sidebar pasti uchun */
export function PlatformBrand({
  collapsed,
  compact,
  large,
  linkable,
  className,
}: PlatformBrandProps) {
  const { t } = useTranslation();
  const name = t('common.brand.name');
  const tagline = t('common.brand.tagline');

  const content = (
    <BrandContent
      collapsed={collapsed}
      compact={compact}
      large={large}
      name={name}
      tagline={tagline}
      className={className}
    />
  );

  if (linkable) {
    const link = (
      <Link
        to="/platform"
        className={cn(
          'block rounded-md outline-none transition-colors hover:bg-sidebar-accent focus-visible:ring-2 focus-visible:ring-sidebar-muted/30',
          !collapsed && 'p-1 -m-1',
          className,
        )}
      >
        {content}
      </Link>
    );

    if (collapsed) {
      return (
        <Tooltip>
          <TooltipTrigger asChild>{link}</TooltipTrigger>
          <TooltipContent side="right" sideOffset={8} className="max-w-[200px]">
            <p className="font-semibold">{name}</p>
            <p className="text-xs text-background/80">{tagline}</p>
            <p className="mt-1 text-[10px] text-background/60">{t('platformAbout.openHint')}</p>
          </TooltipContent>
        </Tooltip>
      );
    }

    return link;
  }

  if (collapsed) {
    return (
      <Tooltip>
        <TooltipTrigger asChild>
          <div className={className}>{content}</div>
        </TooltipTrigger>
        <TooltipContent side="right" sideOffset={8} className="max-w-[200px]">
          <p className="font-semibold">{name}</p>
          <p className="text-xs text-background/80">{tagline}</p>
        </TooltipContent>
      </Tooltip>
    );
  }

  return content;
}
