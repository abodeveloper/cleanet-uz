import { ExternalLink } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  segmentTabsList,
  segmentTabsShell,
  segmentTabsTrigger,
} from '@/components/common/segment-tabs';
import { useTranslation } from '@/i18n';
import { cn } from '@/lib/utils';
import {
  CUSTOMER_BOT_SECTIONS,
  type BotStatus,
  type CustomerBotSectionId,
} from './customer-bot-sections';

const K = 'settings.company.customerBot.sections';

export function CustomerBotSectionTabs({
  value,
  onChange,
}: {
  value: CustomerBotSectionId;
  onChange: (next: CustomerBotSectionId) => void;
}) {
  const { t } = useTranslation();
  return (
    <div className={segmentTabsShell}>
      <Tabs
        value={value}
        onValueChange={(v) => onChange(v as CustomerBotSectionId)}
      >
        <TabsList className={segmentTabsList}>
          {CUSTOMER_BOT_SECTIONS.map(({ id, icon: Icon }) => (
            <TabsTrigger key={id} value={id} className={segmentTabsTrigger}>
              <Icon className="size-4" />
              {t(`${K}.${id}.title`)}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>
    </div>
  );
}

/** Bo'lim sarlavhasi — nima uchun ekani bitta qatorda. */
export function CustomerBotSectionIntro({ id }: { id: CustomerBotSectionId }) {
  const { t } = useTranslation();
  return (
    <p className="px-1 text-sm text-muted-foreground">
      {t(`${K}.${id}.description`)}
    </p>
  );
}


/**
 * Bot holati — har bo'lim tepasida BITTA qator. Batafsil (token, xato
 * matni) — «Ulanish» da. Ilgari holat uchun alohida katta karta bor edi va
 * u ulangan botda sahifaning eng pastida turardi.
 */
export function CustomerBotStatusLine({
  status,
  username,
  deepLink,
  onConnect,
  showFix = true,
}: {
  showFix?: boolean;
  status: BotStatus;
  username: string | null;
  deepLink: string | null;
  onConnect: () => void;
}) {
  const { t } = useTranslation();
  const dot =
    status === 'ok'
      ? 'bg-emerald-500'
      : status === 'error'
        ? 'bg-destructive'
        : 'bg-amber-500';
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl bg-card px-4 py-3 shadow-[var(--shadow-card)]">
      <span aria-hidden className={cn('size-2.5 shrink-0 rounded-full', dot)} />
      <p className="min-w-0 flex-1 text-sm">
        <span className="font-medium">{t(`${K}.status.${status}`)}</span>
        {username ? (
          <span className="text-muted-foreground"> · @{username.replace(/^@/, '')}</span>
        ) : null}
      </p>
      {status === 'ok' && deepLink ? (
        <Button type="button" variant="outline" size="sm" asChild>
          <a href={deepLink} target="_blank" rel="noreferrer">
            <ExternalLink className="size-4" />
            {t('settings.company.customerBot.openBot')}
          </a>
        </Button>
      ) : status !== 'ok' && showFix ? (
        <Button type="button" variant="outline" size="sm" onClick={onConnect}>
          {t(`${K}.status.fix`)}
        </Button>
      ) : null}
    </div>
  );
}
