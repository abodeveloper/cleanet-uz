import type { LucideIcon } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { Card, CardHeader, Text } from '~/components/ui';

/**
 * Bosh sahifa tezkor amal — thumb zone'da birlamchi CTA.
 * Lifestyle «sparkle» emas: yumshoq primary tint + aniq vazifa.
 */
export function HeroActionCard({
  title,
  subtitle,
  icon,
  iconTone = 'primary',
  children,
}: {
  title: string;
  subtitle?: string;
  icon?: LucideIcon;
  iconTone?: 'primary' | 'muted' | 'success' | 'warning' | 'destructive' | 'info';
  children: ReactNode;
}) {
  const softBg =
    iconTone === 'warning'
      ? 'border-warning/25 bg-warning/5'
      : iconTone === 'success'
        ? 'border-success/25 bg-success/5'
        : iconTone === 'destructive'
          ? 'border-destructive/25 bg-destructive/5'
          : 'border-primary/25 bg-primary/5';

  const tone =
    iconTone === 'warning' ||
    iconTone === 'destructive' ||
    iconTone === 'primary'
      ? iconTone
      : 'primary';

  return (
    <Card tone={tone} elevated={false} className={softBg}>
      <CardHeader
        title={title}
        subtitle={subtitle}
        icon={icon}
        iconTone={iconTone}
      />
      {children}
    </Card>
  );
}

export function SectionLabel({ children }: { children: string }) {
  return (
    <Text
      variant="label"
      tone="muted"
      className="px-1 text-[11px] font-semibold uppercase tracking-wide"
    >
      {children}
    </Text>
  );
}
