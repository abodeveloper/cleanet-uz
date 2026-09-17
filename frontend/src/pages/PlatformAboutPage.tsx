import { useState } from 'react';
import {
  ArrowUpRight,
  AtSign,
  Bell,
  Bot,
  Boxes,
  Building2,
  Check,
  ChevronDown,
  ClipboardList,
  Clock,
  Copy,
  Database,
  Factory,
  Globe,
  Headphones,
  History,
  KeyRound,
  Languages,
  Layers,
  Mail,
  MapPin,
  MessageCircle,
  Package,
  Phone,
  PhoneCall,
  ScrollText,
  Send,
  Settings2,
  ShieldCheck,
  Sparkles,
  Truck,
  Users,
  Wallet,
  WashingMachine,
  type LucideIcon,
} from 'lucide-react';
import { PlatformLogo, segmentTabsList, segmentTabsShell, segmentTabsTrigger } from '@/components/common';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { resources, useTranslation } from '@/i18n';
import { cn } from '@/lib/utils';
import {
  instagramHref,
  mailHref,
  telHref,
  telegramHref,
  websiteHref,
} from '@/lib/platform-contacts';
import { usePlatformAbout } from '@/modules/platform-settings';

const CONTACTS_ANCHOR = 'platform-contacts';

/** Afzalliklar — nima uchun Cleanet */
const PILLARS = [
  { key: 'orders', icon: ClipboardList },
  { key: 'team', icon: Users },
  { key: 'money', icon: Wallet },
  { key: 'help', icon: Sparkles },
] as const;

/** Ish rejimlari: sexda va mijoz manzilida (OrderFulfillmentMode) */
const MODES = [
  {
    key: 'workshop',
    icon: Factory,
    steps: ['s1', 's2', 's3', 's4', 's5'],
    columns: 'lg:grid-cols-5',
  },
  {
    key: 'onsite',
    icon: MapPin,
    steps: ['s1', 's2', 's3', 's4'],
    columns: 'lg:grid-cols-4',
  },
] as const;

/** Rollar — UserRole (super_admin bundan tashqari, u korxona ichida ishlamaydi) */
const ROLE_ITEMS = [
  { key: 'admin', icon: Building2 },
  { key: 'operator', icon: ClipboardList },
  { key: 'cashier', icon: Wallet },
  { key: 'driver', icon: Truck },
  { key: 'washer', icon: WashingMachine },
  { key: 'packager', icon: Package },
  { key: 'onsite', icon: MapPin },
] as const;

const CAPABILITY_ITEMS = [
  { key: 'orders', icon: ClipboardList },
  { key: 'production', icon: Factory },
  { key: 'logistics', icon: Truck },
  { key: 'finance', icon: Wallet },
  { key: 'team', icon: Users },
  { key: 'comms', icon: Bell },
  { key: 'telegram', icon: Bot },
  { key: 'telephony', icon: PhoneCall },
  { key: 'ai', icon: Sparkles },
  { key: 'security', icon: ShieldCheck },
  { key: 'settings', icon: Settings2 },
  { key: 'languages', icon: Languages },
] as const;

const TRUST_ITEMS = [
  { key: 'isolation', icon: Database },
  { key: 'permissions', icon: KeyRound },
  { key: 'audit', icon: ScrollText },
  { key: 'retention', icon: History },
] as const;

const FAQ_ITEMS = ['q1', 'q2', 'q3', 'q4', 'q5'] as const;

const PRINCIPLES = ['traceability', 'roles', 'connected'] as const;

const HERO_STATS = [
  { key: 'modes', icon: Layers, value: String(MODES.length) },
  { key: 'roles', icon: Users, value: String(ROLE_ITEMS.length) },
  { key: 'modules', icon: Boxes, value: String(CAPABILITY_ITEMS.length) },
  { key: 'languages', icon: Languages, value: String(Object.keys(resources).length) },
] as const;

interface ContactItem {
  key: string;
  icon: LucideIcon;
  label: string;
  value: string;
  href: string;
  copyable: boolean;
}

function SectionHeading({
  eyebrow,
  title,
  subtitle,
  className,
}: {
  eyebrow?: string;
  title: string;
  subtitle?: string;
  className?: string;
}) {
  return (
    <div className={cn('max-w-2xl', className)}>
      {eyebrow ? (
        <p className="flex items-center gap-2.5 text-[11px] font-semibold uppercase tracking-[0.22em] text-primary">
          <span aria-hidden className="h-px w-6 bg-primary/50" />
          {eyebrow}
        </p>
      ) : null}
      <h2 className="mt-3 text-2xl font-semibold tracking-tight text-foreground sm:text-[1.75rem]">
        {title}
      </h2>
      {subtitle ? (
        <p className="mt-3 text-[15px] leading-relaxed text-muted-foreground">
          {subtitle}
        </p>
      ) : null}
    </div>
  );
}

function ContactRow({ item }: { item: ContactItem }) {
  const { t } = useTranslation();
  const [copied, setCopied] = useState(false);
  const external = item.href.startsWith('http');

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(item.value);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      /* clipboard mavjud bo'lmasa — jimgina o'tkazib yuboramiz */
    }
  };

  return (
    <div className="flex items-center gap-2 border-b border-white/10 py-3 last:border-b-0">
      <a
        href={item.href}
        target={external ? '_blank' : undefined}
        rel={external ? 'noopener noreferrer' : undefined}
        className="group flex min-w-0 flex-1 items-center gap-3.5 rounded-lg px-1 py-1.5 transition-colors hover:bg-white/[0.06] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40"
      >
        <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-white/10 text-white transition-colors group-hover:bg-primary group-hover:text-primary-foreground">
          <item.icon className="size-4" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-[11px] font-medium uppercase tracking-[0.16em] text-white/50">
            {item.label}
          </span>
          <span className="mt-0.5 block truncate text-[15px] font-medium text-white">
            {item.value}
          </span>
        </span>
        <ArrowUpRight className="size-4 shrink-0 text-white/35 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-white" />
      </a>
      {item.copyable ? (
        <button
          type="button"
          onClick={handleCopy}
          aria-label={copied ? t('platformAbout.copiedLabel') : t('platformAbout.copyLabel')}
          title={copied ? t('platformAbout.copiedLabel') : t('platformAbout.copyLabel')}
          className="flex size-9 shrink-0 items-center justify-center rounded-lg text-white/40 transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40"
        >
          {copied ? (
            <Check className="size-4 text-[#7dffb0]" />
          ) : (
            <Copy className="size-4" />
          )}
        </button>
      ) : null}
    </div>
  );
}

export function PlatformAboutPage() {
  const { t } = useTranslation();
  const { data: about, isLoading } = usePlatformAbout();

  const contacts: ContactItem[] = [
    about?.supportPhone
      ? {
          key: 'support',
          icon: Headphones,
          label: t('platformAbout.supportLabel'),
          value: about.supportPhone,
          href: telHref(about.supportPhone),
          copyable: true,
        }
      : null,
    about?.salesPhone
      ? {
          key: 'sales',
          icon: Phone,
          label: t('platformAbout.salesLabel'),
          value: about.salesPhone,
          href: telHref(about.salesPhone),
          copyable: true,
        }
      : null,
    about?.contactTelegram
      ? {
          key: 'telegram',
          icon: MessageCircle,
          label: t('platformAbout.telegramLabel'),
          value: about.contactTelegram,
          href: telegramHref(about.contactTelegram),
          copyable: true,
        }
      : null,
    about?.contactTelegramChannel
      ? {
          key: 'telegram-channel',
          icon: Send,
          label: t('platformAbout.telegramChannelLabel'),
          value: about.contactTelegramChannel,
          href: telegramHref(about.contactTelegramChannel),
          copyable: true,
        }
      : null,
    about?.contactEmail
      ? {
          key: 'email',
          icon: Mail,
          label: t('platformAbout.emailLabel'),
          value: about.contactEmail,
          href: mailHref(about.contactEmail),
          copyable: true,
        }
      : null,
    about?.contactInstagram
      ? {
          key: 'instagram',
          icon: AtSign,
          label: t('platformAbout.instagramLabel'),
          value: about.contactInstagram,
          href: instagramHref(about.contactInstagram),
          copyable: false,
        }
      : null,
    about?.contactWebsite
      ? {
          key: 'website',
          icon: Globe,
          label: t('platformAbout.websiteLabel'),
          value: about.contactWebsite,
          href: websiteHref(about.contactWebsite),
          copyable: false,
        }
      : null,
  ].filter(Boolean) as ContactItem[];

  // Hero CTA — mavjud aloqa kanallaridan eng tezkori tanlanadi
  const primaryCta = about?.contactTelegram
    ? {
        href: telegramHref(about.contactTelegram),
        label: t('platformAbout.ctaTelegram'),
        icon: Send,
        external: true,
      }
    : about?.supportPhone
      ? {
          href: telHref(about.supportPhone),
          label: t('platformAbout.ctaCall'),
          icon: Phone,
          external: false,
        }
      : null;

  const secondaryCta =
    about?.contactTelegram && about?.supportPhone
      ? {
          href: telHref(about.supportPhone),
          label: t('platformAbout.ctaCall'),
          icon: Phone,
          external: false,
        }
      : about?.contactEmail
        ? {
            href: mailHref(about.contactEmail),
            label: t('platformAbout.ctaEmail'),
            icon: Mail,
            external: false,
          }
        : null;

  return (
    <div className="mx-auto w-full max-w-6xl space-y-14 pb-12 sm:space-y-20">
      {/* Hero */}
      <section className="relative overflow-hidden rounded-[1.75rem] bg-[#002a30] text-white shadow-[var(--shadow-float)] dark:bg-[#001a1e]">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,rgba(20,211,75,0.28),transparent_55%),radial-gradient(ellipse_at_bottom_left,rgba(10,122,50,0.35),transparent_50%)]"
        />
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 opacity-[0.07] [background-image:linear-gradient(to_right,#fff_1px,transparent_1px),linear-gradient(to_bottom,#fff_1px,transparent_1px)] [background-size:56px_56px] [mask-image:radial-gradient(ellipse_at_center,black,transparent_75%)]"
        />

        <div className="relative p-7 sm:p-10 lg:p-14">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
            <div className="flex items-center gap-3">
              <PlatformLogo className="size-11" iconClassName="text-white" variant="bare" />
              <div>
                <p className="text-base font-extrabold tracking-tighter">
                  {t('platformAbout.title')}
                </p>
                <p className="text-xs text-white/50">{t('platformAbout.description')}</p>
              </div>
            </div>
            {about?.platformVersion ? (
              <span className="rounded-full border border-white/15 bg-white/[0.06] px-3 py-1 font-mono text-[11px] text-white/70">
                {t('platformAbout.versionLabel')} {about.platformVersion}
              </span>
            ) : null}
          </div>

          <div className="mt-10 grid gap-8 lg:grid-cols-[1.25fr_0.75fr] lg:items-end lg:gap-14">
            <div>
              <p className="flex items-center gap-2.5 text-[11px] font-semibold uppercase tracking-[0.22em] text-[#7dffb0]">
                <span aria-hidden className="h-px w-6 bg-[#7dffb0]/50" />
                {t('platformAbout.heroEyebrow')}
              </p>
              <h1 className="mt-4 text-[2.1rem] font-semibold leading-[1.1] tracking-[-0.03em] sm:text-5xl lg:text-[3.25rem] lg:leading-[1.08]">
                {t('platformAbout.heroHeadline')}
              </h1>
              <p className="mt-5 max-w-xl text-[15px] leading-7 text-white/70 sm:text-base sm:leading-7">
                {t('platformAbout.heroLead')}
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-3">
                {primaryCta ? (
                  <a
                    href={primaryCta.href}
                    target={primaryCta.external ? '_blank' : undefined}
                    rel={primaryCta.external ? 'noopener noreferrer' : undefined}
                    className="inline-flex h-11 items-center gap-2 rounded-xl bg-primary px-5 text-sm font-semibold text-primary-foreground shadow-lg shadow-primary/25 transition-colors hover:bg-[#12bd43] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/50"
                  >
                    <primaryCta.icon className="size-4" />
                    {primaryCta.label}
                  </a>
                ) : null}
                {secondaryCta ? (
                  <a
                    href={secondaryCta.href}
                    className="inline-flex h-11 items-center gap-2 rounded-xl border border-white/20 px-5 text-sm font-medium text-white/90 transition-colors hover:border-white/40 hover:bg-white/[0.08] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40"
                  >
                    <secondaryCta.icon className="size-4" />
                    {secondaryCta.label}
                  </a>
                ) : null}
                <a
                  href={`#${CONTACTS_ANCHOR}`}
                  className="inline-flex h-11 items-center gap-1.5 px-2 text-sm font-medium text-white/60 underline-offset-4 transition-colors hover:text-white hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40"
                >
                  {t('platformAbout.ctaAllContacts')}
                  <ArrowUpRight className="size-4" />
                </a>
              </div>
            </div>

            <aside className="rounded-2xl border border-white/12 bg-white/[0.06] p-6 backdrop-blur-md">
              <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-white/45">
                {t('platformAbout.principlesLabel')}
              </p>
              <ul className="mt-4 space-y-3.5">
                {PRINCIPLES.map((key) => (
                  <li key={key} className="flex gap-3">
                    <Check className="mt-0.5 size-4 shrink-0 text-[#7dffb0]" />
                    <p className="text-sm leading-snug text-white/85">
                      {t(`platformAbout.principle.${key}`)}
                    </p>
                  </li>
                ))}
              </ul>
            </aside>
          </div>

          {/* Bir qarashda */}
          <ul className="mt-12 grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-white/10 bg-white/10 lg:grid-cols-4">
            {HERO_STATS.map(({ key, icon: Icon, value }) => (
              <li key={key} className="bg-white/[0.04] p-5 backdrop-blur-sm">
                <Icon className="size-4 text-[#7dffb0]" />
                <p className="mt-3 text-3xl font-semibold tracking-tight tabular-nums">
                  {value}
                </p>
                <p className="mt-1 text-sm font-medium text-white/85">
                  {t(`platformAbout.stat.${key}.label`)}
                </p>
                <p className="mt-1 text-xs leading-relaxed text-white/45">
                  {t(`platformAbout.stat.${key}.hint`)}
                </p>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* Mahsulot haqida */}
      <section className="grid gap-8 lg:grid-cols-[0.9fr_1.1fr] lg:items-start lg:gap-14">
        <SectionHeading
          eyebrow={t('platformAbout.aboutEyebrow')}
          title={t('platformAbout.aboutTitle')}
        />
        <div className="space-y-5 text-[15px] leading-7 text-muted-foreground sm:text-base sm:leading-8">
          <p>{t('platformAbout.aboutText')}</p>
          <p>{t('platformAbout.aboutTextExtra')}</p>
        </div>
      </section>

      {/* Afzalliklar */}
      <section className="space-y-8">
        <SectionHeading
          eyebrow={t('platformAbout.benefitsEyebrow')}
          title={t('platformAbout.benefitsTitle')}
          subtitle={t('platformAbout.benefitsSubtitle')}
        />
        <div className="grid gap-px overflow-hidden rounded-[1.25rem] border border-border/80 bg-border/80 sm:grid-cols-2">
          {PILLARS.map(({ key, icon: Icon }, index) => (
            <article
              key={key}
              className="group relative bg-card p-7 transition-colors hover:bg-muted/30 sm:p-8"
            >
              <div className="flex items-start justify-between gap-4">
                <div className="flex size-11 items-center justify-center rounded-full border border-border/80 bg-background text-primary transition-colors group-hover:border-primary/40 group-hover:bg-primary/10">
                  <Icon className="size-5" />
                </div>
                <span className="font-mono text-xs text-muted-foreground/70">
                  {String(index + 1).padStart(2, '0')}
                </span>
              </div>
              <h3 className="mt-6 text-lg font-semibold tracking-tight">
                {t(`platformAbout.benefit.${key}.title`)}
              </h3>
              <p className="mt-2.5 text-[15px] leading-relaxed text-muted-foreground">
                {t(`platformAbout.benefit.${key}.description`)}
              </p>
            </article>
          ))}
        </div>
      </section>

      {/* Ish rejimlari */}
      <section className="space-y-8">
        <SectionHeading
          eyebrow={t('platformAbout.modesEyebrow')}
          title={t('platformAbout.modesTitle')}
          subtitle={t('platformAbout.modesSubtitle')}
        />
        <Tabs defaultValue="workshop">
          <div className={cn(segmentTabsShell, 'max-w-md')}>
            <TabsList className={segmentTabsList}>
              {MODES.map(({ key, icon: Icon }) => (
                <TabsTrigger key={key} value={key} className={segmentTabsTrigger}>
                  <Icon className="size-4" />
                  {t(`platformAbout.mode.${key}.tab`)}
                </TabsTrigger>
              ))}
            </TabsList>
          </div>

          {MODES.map(({ key, steps, columns }) => (
            <TabsContent key={key} value={key} className="mt-6 space-y-6">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                <span className="rounded-full border border-primary/25 bg-primary/10 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-primary">
                  {t(`platformAbout.mode.${key}.badge`)}
                </span>
                <p className="text-[15px] text-muted-foreground">
                  {t(`platformAbout.mode.${key}.summary`)}
                </p>
              </div>

              <ol className={cn('grid gap-4 sm:grid-cols-2', columns)}>
                {steps.map((step, index) => (
                  <li
                    key={step}
                    className={cn(
                      'relative rounded-2xl border border-border/70 bg-card p-5 pt-6 shadow-[var(--shadow-card)]',
                      index < steps.length - 1 &&
                        'lg:after:absolute lg:after:right-[-1.05rem] lg:after:top-9 lg:after:h-px lg:after:w-[1.1rem] lg:after:bg-border',
                    )}
                  >
                    <span className="absolute -top-3 left-5 flex size-7 items-center justify-center rounded-full border border-border bg-background font-mono text-[11px] font-semibold text-primary">
                      {String(index + 1).padStart(2, '0')}
                    </span>
                    <h3 className="text-[15px] font-semibold tracking-tight">
                      {t(`platformAbout.mode.${key}.step.${step}.title`)}
                    </h3>
                    <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                      {t(`platformAbout.mode.${key}.step.${step}.description`)}
                    </p>
                  </li>
                ))}
              </ol>
            </TabsContent>
          ))}
        </Tabs>
      </section>

      {/* Rollar */}
      <section className="space-y-8">
        <SectionHeading
          eyebrow={t('platformAbout.rolesEyebrow')}
          title={t('platformAbout.rolesTitle')}
          subtitle={t('platformAbout.rolesSubtitle')}
        />
        <div className="overflow-hidden rounded-[1.25rem] border border-border/80 bg-card shadow-[var(--shadow-card)]">
          {ROLE_ITEMS.map(({ key, icon: Icon }) => (
            <div
              key={key}
              className="flex flex-col gap-1.5 border-b border-border/70 p-5 transition-colors last:border-b-0 hover:bg-muted/30 sm:flex-row sm:items-center sm:gap-6 sm:px-6"
            >
              <div className="flex min-w-0 items-center gap-3 sm:w-64 sm:shrink-0">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                  <Icon className="size-4" />
                </span>
                <h3 className="truncate text-[15px] font-semibold tracking-tight">
                  {t(`platformAbout.role.${key}.title`)}
                </h3>
              </div>
              <p className="text-sm leading-relaxed text-muted-foreground sm:flex-1">
                {t(`platformAbout.role.${key}.description`)}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Imkoniyatlar */}
      <section className="space-y-8">
        <SectionHeading
          eyebrow={t('platformAbout.capabilitiesEyebrow')}
          title={t('platformAbout.capabilitiesTitle')}
          subtitle={t('platformAbout.capabilitiesSubtitle')}
        />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {CAPABILITY_ITEMS.map(({ key, icon: Icon }) => (
            <article
              key={key}
              className="group rounded-2xl border border-border/70 bg-card/60 p-5 transition-all hover:-translate-y-0.5 hover:border-primary/25 hover:bg-card hover:shadow-[var(--shadow-card)]"
            >
              <div className="mb-4 flex size-9 items-center justify-center rounded-lg bg-[#002a30]/[0.06] text-[#002a30] transition-colors group-hover:bg-primary/15 group-hover:text-primary dark:bg-primary/15 dark:text-primary">
                <Icon className="size-4" />
              </div>
              <h3 className="text-sm font-semibold tracking-tight">
                {t(`platformAbout.capability.${key}.title`)}
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                {t(`platformAbout.capability.${key}.description`)}
              </p>
            </article>
          ))}
        </div>
      </section>

      {/* Ishonch va xavfsizlik */}
      <section className="rounded-[1.5rem] border border-border/80 bg-muted/30 p-7 sm:p-10">
        <div className="grid gap-8 lg:grid-cols-[0.85fr_1.15fr] lg:gap-14">
          <SectionHeading
            eyebrow={t('platformAbout.trustEyebrow')}
            title={t('platformAbout.trustTitle')}
            subtitle={t('platformAbout.trustSubtitle')}
          />
          <div className="grid gap-6 sm:grid-cols-2">
            {TRUST_ITEMS.map(({ key, icon: Icon }) => (
              <div key={key}>
                <div className="flex items-center gap-2.5">
                  <Icon className="size-4 shrink-0 text-primary" />
                  <h3 className="text-[15px] font-semibold tracking-tight">
                    {t(`platformAbout.trust.${key}.title`)}
                  </h3>
                </div>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                  {t(`platformAbout.trust.${key}.description`)}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Savol-javob */}
      <section className="grid gap-8 lg:grid-cols-[0.9fr_1.1fr] lg:items-start lg:gap-14">
        <SectionHeading
          eyebrow={t('platformAbout.faqEyebrow')}
          title={t('platformAbout.faqTitle')}
          subtitle={t('platformAbout.faqSubtitle')}
        />
        <div className="overflow-hidden rounded-[1.25rem] border border-border/80 bg-card shadow-[var(--shadow-card)]">
          {FAQ_ITEMS.map((key) => (
            <details
              key={key}
              className="group border-b border-border/70 last:border-b-0 [&_summary::-webkit-details-marker]:hidden"
            >
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 p-5 text-[15px] font-medium tracking-tight transition-colors hover:bg-muted/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40 sm:px-6">
                {t(`platformAbout.faq.${key}.question`)}
                <ChevronDown className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180" />
              </summary>
              <p className="px-5 pb-5 text-sm leading-relaxed text-muted-foreground sm:px-6">
                {t(`platformAbout.faq.${key}.answer`)}
              </p>
            </details>
          ))}
        </div>
      </section>

      {/* Aloqa */}
      <section
        id={CONTACTS_ANCHOR}
        className="scroll-mt-24 overflow-hidden rounded-[1.75rem] bg-[#002a30] text-white shadow-[var(--shadow-float)] dark:bg-[#001a1e]"
      >
        <div className="grid lg:grid-cols-[1fr_1.1fr]">
          <div className="relative border-b border-white/10 p-8 sm:p-10 lg:border-b-0 lg:border-r lg:p-12">
            <div
              aria-hidden
              className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_bottom_left,rgba(20,211,75,0.22),transparent_60%)]"
            />
            <div className="relative">
              <p className="flex items-center gap-2.5 text-[11px] font-semibold uppercase tracking-[0.22em] text-[#7dffb0]">
                <span aria-hidden className="h-px w-6 bg-[#7dffb0]/50" />
                {t('platformAbout.contactsEyebrow')}
              </p>
              <h2 className="mt-3 text-2xl font-semibold tracking-tight sm:text-3xl">
                {t('platformAbout.contactsTitle')}
              </h2>
              <p className="mt-4 max-w-sm text-[15px] leading-relaxed text-white/60">
                {t('platformAbout.contactsDescription')}
              </p>
              <div className="mt-8 space-y-3 text-sm">
                <p className="flex items-center gap-2 text-white/50">
                  <Clock className="size-3.5 shrink-0" />
                  <span className="sr-only">{t('platformAbout.hoursLabel')}: </span>
                  {t('platformAbout.hoursValue')}
                </p>
                {about?.platformVersion ? (
                  <p className="flex items-center gap-2 font-mono text-xs text-white/50">
                    <Layers className="size-3.5 shrink-0" />
                    {t('platformAbout.versionLabel')} {about.platformVersion}
                  </p>
                ) : null}
              </div>
            </div>
          </div>

          <div className="p-6 sm:p-8 lg:p-10">
            {isLoading ? (
              <div className="space-y-4" aria-busy>
                {[0, 1, 2, 3].map((i) => (
                  <div key={i} className="flex items-center gap-3.5 py-2">
                    <Skeleton className="size-10 shrink-0 rounded-full bg-white/10" />
                    <div className="flex-1 space-y-2">
                      <Skeleton className="h-2.5 w-20 bg-white/10" />
                      <Skeleton className="h-3.5 w-40 bg-white/10" />
                    </div>
                  </div>
                ))}
              </div>
            ) : contacts.length > 0 ? (
              <div>
                {contacts.map((item) => (
                  <ContactRow key={item.key} item={item} />
                ))}
              </div>
            ) : (
              <p className="rounded-xl border border-dashed border-white/15 px-4 py-8 text-center text-sm text-white/45">
                {t('platformAbout.noContacts')}
              </p>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
