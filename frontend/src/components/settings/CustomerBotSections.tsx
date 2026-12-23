import { CircleAlert, ExternalLink } from 'lucide-react';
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

const K = 'settings.company.customerBot';

/**
 * Bo'lim tanlovi. Telefonda besh nom bitta qatorga sig'masdi va oxirgilari
 * ekrandan chiqib ketardi — ikki qator (3 + 2), belgisiz: hammasi birdan ko'rinadi.
 */
export function CustomerBotSectionTabs({
  value,
  onChange,
  problemIn,
}: {
  value: CustomerBotSectionId;
  onChange: (next: CustomerBotSectionId) => void;
  /** Saqlashga xalaqit bergan xato shu bo'limda — nomi yonida qizil belgi. */
  problemIn?: CustomerBotSectionId | null;
}) {
  const { t } = useTranslation();
  return (
    <div className={segmentTabsShell}>
      <Tabs value={value} onValueChange={(v) => onChange(v as CustomerBotSectionId)}>
        <TabsList className={cn(segmentTabsList, 'max-sm:grid max-sm:grid-cols-6')}>
          {CUSTOMER_BOT_SECTIONS.map(({ id, icon: Icon }, i) => (
            <TabsTrigger
              key={id}
              value={id}
              className={cn(
                segmentTabsTrigger,
                'max-sm:px-1 max-sm:text-[13px]',
                i < 3 ? 'max-sm:col-span-2' : 'max-sm:col-span-3',
              )}
            >
              <Icon className="size-4 max-sm:hidden" />
              {t(`${K}.sections.${id}.title`)}
              {problemIn === id ? (
                <span aria-hidden className="size-2 shrink-0 rounded-full bg-destructive" />
              ) : null}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>
    </div>
  );
}

const DOT: Record<BotStatus, string> = {
  ok: 'bg-emerald-500',
  error: 'bg-destructive',
  off: 'bg-amber-500',
};

/** Bot holati — BITTA qator, har bo'lim tepasida. Boshqa joyda takrorlanmaydi. */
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
  return (
    <div className="flex min-h-14 items-center gap-2.5 rounded-lg bg-card px-3 py-2.5 sm:gap-3 sm:px-4 shadow-[var(--shadow-card)]">
      <span aria-hidden className={cn('size-2.5 shrink-0 rounded-full', DOT[status])} />
      <p className="min-w-0 flex-1 text-sm">
        <span className="font-semibold sm:mr-2">{t(`${K}.sections.status.${status}`)}</span>
        {username ? (
          <span className="break-all text-muted-foreground max-sm:block">
            @{username.replace(/^@/, '')}
          </span>
        ) : null}
      </p>
      {status === 'ok' && deepLink ? (
        <Button type="button" variant="outline" size="sm" asChild>
          <a href={deepLink} target="_blank" rel="noreferrer">
            <ExternalLink className="size-4" />
            <span className="max-sm:hidden">{t(`${K}.openBot`)}</span>
            <span className="sm:hidden">{t(`${K}.openBotShort`)}</span>
          </a>
        </Button>
      ) : status !== 'ok' && showFix ? (
        <Button type="button" variant="outline" size="sm" onClick={onConnect}>
          {t(`${K}.sections.status.fix`)}
        </Button>
      ) : null}
    </div>
  );
}

export type BotTextLocale = 'uz' | 'ru';

/**
 * Mijoz matnlari ikki tilda. Ilgari har matnning o'zbekcha va ruscha maydoni
 * yonma-yon turardi (10 ta maydon) — endi bitta tanlov hammasini almashtiradi,
 * ruschasi yozilmagan matnlar nomi bilan aytiladi.
 */
export function CustomerBotLanguage({
  value,
  onChange,
  texts,
}: {
  value: BotTextLocale;
  onChange: (next: BotTextLocale) => void;
  texts: ReadonlyArray<{ name: string; uz: string; ru: string }>;
}) {
  const { t } = useTranslation();
  const written = texts.filter((x) => x.uz.trim());
  const missing = written.filter((x) => !x.ru.trim());
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
      <div className={segmentTabsShell}>
        <Tabs value={value} onValueChange={(v) => onChange(v as BotTextLocale)}>
          <TabsList className={segmentTabsList} aria-label={t(`${K}.textLang.label`)}>
            {(['uz', 'ru'] as const).map((l) => (
              <TabsTrigger key={l} value={l} className={segmentTabsTrigger}>
                {t(`${K}.textLang.${l}`)}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
      </div>
      {missing.length > 0 ? (
        <p className="flex min-w-0 items-start gap-1.5 text-sm text-amber-800 dark:text-amber-400">
          <CircleAlert className="mt-0.5 size-4 shrink-0" />
          {missing.length === written.length
            ? t(`${K}.textLang.allMissing`)
            : t(`${K}.textLang.missing`, {
                names: missing.map((x) => `«${x.name}»`).join(', '),
              })}
        </p>
      ) : null}
    </div>
  );
}
