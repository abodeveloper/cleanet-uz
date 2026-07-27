import type { ReactNode } from 'react';
import { Button, type ButtonProps } from '@/components/ui/button';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';

interface IconActionButtonProps extends Omit<ButtonProps, 'size'> {
  label: string;
  children: ReactNode;
}

export function IconActionButton({
  label,
  children,
  variant = 'ghost',
  className,
  ...props
}: IconActionButtonProps) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          variant={variant}
          size="icon"
          className={cn(
            'size-8 shrink-0 cursor-pointer p-0 [&_svg]:size-4',
            className,
          )}
          {...props}
        >
          {children}
          <span className="sr-only">{label}</span>
        </Button>
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );
}
