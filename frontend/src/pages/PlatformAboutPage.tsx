import { Headphones, Mail, MessageCircle, Phone, ShieldCheck } from 'lucide-react';
import { PageHeader, PlatformBrand } from '@/components/common';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';
import { useTranslation } from '@/i18n';
import { cn } from '@/lib/utils';

const FEATURE_KEYS = [
  'platformAbout.feature1',
  'platformAbout.feature2',
  'platformAbout.feature3',
  'platformAbout.feature4',
] as const;

function ContactRow({
  icon: Icon,
  label,
  value,
  href,
}: {
  icon: typeof Phone;
  label: string;
  value: string;
  href?: string;
}) {
  const content = (
    <div className="flex items-start gap-3 rounded-md border border-border/60 bg-muted/30 p-4 transition-colors hover:bg-muted/50">
      <div className="flex size-10 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary">
        <Icon className="size-4" />
      </div>
      <div className="min-w-0">
        <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
          {label}
        </p>
        <p className={cn('mt-1 text-sm font-semibold', href && 'text-primary')}>{value}</p>
      </div>
    </div>
  );

  if (href) {
    return (
      <a href={href} className="block outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-md">
        {content}
      </a>
    );
  }

  return content;
}

export function PlatformAboutPage() {
  const { t } = useTranslation();

  const supportPhone = t('platformAbout.supportPhone');
  const salesPhone = t('platformAbout.salesPhone');
  const telegram = t('platformAbout.telegramHandle');
  const email = t('platformAbout.email');

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader
        title={t('platformAbout.title')}
        description={t('platformAbout.description')}
      />

      <Card>
        <CardContent className="pt-6">
          <PlatformBrand large className="text-foreground [&_p]:text-foreground [&_p:last-child]:text-muted-foreground" />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-lg">
            <ShieldCheck className="size-5 text-primary" />
            {t('platformAbout.aboutTitle')}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <p className="text-sm leading-relaxed text-muted-foreground">
            {t('platformAbout.aboutText')}
          </p>
          <Separator />
          <div>
            <p className="mb-3 text-sm font-medium">{t('platformAbout.featuresTitle')}</p>
            <ul className="grid gap-2 sm:grid-cols-2">
              {FEATURE_KEYS.map((key) => (
                <li
                  key={key}
                  className="flex items-start gap-2 rounded-md bg-muted/40 px-3 py-2 text-sm text-foreground/90"
                >
                  <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-primary" />
                  {t(key)}
                </li>
              ))}
            </ul>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">{t('platformAbout.contactsTitle')}</CardTitle>
          <CardDescription>{t('platformAbout.contactsDescription')}</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-2">
          <ContactRow
            icon={Headphones}
            label={t('platformAbout.supportLabel')}
            value={supportPhone}
            href={`tel:${supportPhone.replace(/\s/g, '')}`}
          />
          <ContactRow
            icon={Phone}
            label={t('platformAbout.salesLabel')}
            value={salesPhone}
            href={`tel:${salesPhone.replace(/\s/g, '')}`}
          />
          <ContactRow
            icon={MessageCircle}
            label={t('platformAbout.telegramLabel')}
            value={telegram}
            href={`https://t.me/${telegram.replace('@', '')}`}
          />
          <ContactRow
            icon={Mail}
            label={t('platformAbout.emailLabel')}
            value={email}
            href={`mailto:${email}`}
          />
        </CardContent>
      </Card>

      <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border/60 bg-card px-4 py-3 text-sm text-muted-foreground">
        <span>
          {t('platformAbout.hoursLabel')}: {t('platformAbout.hoursValue')}
        </span>
        <span>
          {t('platformAbout.versionLabel')}: {t('platformAbout.versionValue')}
        </span>
      </div>
    </div>
  );
}
