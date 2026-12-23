import { Banknote, KeyRound, MessagesSquare, PackageCheck, Truck, type LucideIcon } from 'lucide-react';
import { SectionHeader } from '@/components/common';
import { Card } from '@/components/ui/card';
import { Switch } from '@/components/ui/switch';
import { useTranslation } from '@/i18n';
import { cn } from '@/lib/utils';
import type { MessageRoute, MessageStageKey } from './auto-messages';

const A = 'smsSection.auto';
const STAGE_ICON: Record<MessageStageKey, LucideIcon> = {
  pickup: Truck,
  delivery: PackageCheck,
  money: Banknote,
  login: KeyRound,
};
/**
 * Ustunlar KARTA eniga qarab (container query): yon menyu yoki AI paneli
 * joyni olsa ham namuna matni siqilmaydi, qator telefondagidek yig'iladi.
 */
const COLS = '@4xl:grid @4xl:grid-cols-[minmax(0,17rem)_minmax(0,1fr)_7rem_7rem] @4xl:items-center @4xl:gap-6';

type Toggle = { checked: boolean; onChange: (v: boolean) => void };
export type AutoMessage = {
  key: string;
  title: string;
  when: string | null;
  /** Mijoz o'qiydigan matn; `note` — namunasi yo'q xabar uchun bitta so'z. */
  sample?: string;
  note?: string;
  /** `text` — o'chirgich o'rniga izoh (kirish kodi botda doim ketadi). */
  telegram: Toggle | { text: string } | null;
  sms: Toggle | null;
};

/**
 * «Qaysi xabar qayerga ketadi» (rahbar tanlagan B variant, 2026-12-23): qachon
 * ketadi, mijoz nima o'qiydi va ikki kanal ALOHIDA ustunda. Ilgari nomi, vaqti va
 * namuna bitta katakda uch qator kulrang matn edi. Rejected: har bosqich o'z
 * kartasida («Kirish» bo'sh qolardi) va namunasi yopiq ro'yxat.
 *
 * Kanal ishlamasa o'chirgich O'CHIQ ko'rinadi va sababi ustun boshida: ilgari SMS
 * o'chiq bo'lsa ham yashil turardi. Saqlangan tanlov o'zgarmaydi.
 */
export function AutoMessagesTable({
  route,
  stages,
  telegramOn,
  smsOn,
  smsPrice,
}: {
  route: MessageRoute;
  stages: { key: MessageStageKey; messages: AutoMessage[] }[];
  telegramOn: boolean;
  smsOn: boolean;
  smsPrice: string | null;
}) {
  const { t } = useTranslation();
  return (
    <Card className="gap-0 pb-0">
      <SectionHeader icon={MessagesSquare} title={t(`${A}.tableTitle`)} description={t(`${A}.route.${route}`)} />
      <div className="@container">
        <div className={cn('flex items-end gap-8 px-5 py-3 sm:px-6', COLS)}>
          <span className="hidden text-xs font-medium text-muted-foreground @4xl:block">{t(`${A}.colWhen`)}</span>
          <span className="hidden text-xs font-medium text-muted-foreground @4xl:block">{t(`${A}.colText`)}</span>
          <ColumnHead name="Telegram" live={telegramOn} text={t(`${A}.telegram.${telegramOn ? 'free' : 'noBot'}`)} />
          <ColumnHead name="SMS" live={smsOn} text={smsOn ? (smsPrice ?? '') : t(`${A}.sms.off`)} />
        </div>
        {stages.map(({ key, messages }) => {
          const Icon = STAGE_ICON[key];
          return (
            <section key={key} aria-label={t(`${A}.stages.${key}`)} className="last:[&_li:last-child]:rounded-b-xl">
              <h3 className="flex items-center gap-2.5 border-y border-border/60 bg-muted/40 px-5 py-2.5 text-sm font-semibold sm:px-6">
                <Icon className="size-4 text-muted-foreground" aria-hidden />
                {t(`${A}.stages.${key}`)}
              </h3>
              <ul className="divide-y divide-border/60">
                {messages.map((m) => (
                  <li key={m.key} className={cn('space-y-3 px-5 py-4 sm:px-6 @4xl:space-y-0', COLS)}>
                    <div className="min-w-0">
                      <p className="text-[15px] font-semibold leading-snug">{m.title}</p>
                      {m.when ? <p className="mt-0.5 text-sm leading-snug text-muted-foreground">{m.when}</p> : null}
                    </div>
                    {m.sample ? (
                      // SMS pufakchasi — «Xabarnomalar → Matnlar» dagi bilan bir xil.
                      <p className="break-words rounded-2xl rounded-tl-md bg-muted/60 px-3.5 py-2.5 text-[13px] leading-relaxed @4xl:w-fit">
                        {m.sample}
                      </p>
                    ) : (
                      <p className="hidden text-sm text-muted-foreground @4xl:block">{m.note ?? '—'}</p>
                    )}
                    <div className="flex flex-wrap gap-x-8 gap-y-2 @4xl:contents">
                      <Channel name="Telegram" message={m.title} value={m.telegram} live={telegramOn} />
                      <Channel name="SMS" message={m.title} value={m.sms} live={smsOn} />
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
      </div>
    </Card>
  );
}

function ColumnHead({ name, live, text }: { name: string; live: boolean; text: string }) {
  return (
    <span className="leading-snug @4xl:text-center">
      <span className="block text-sm font-semibold">{name}</span>
      <span className={cn('block text-xs', live ? 'text-muted-foreground' : 'text-amber-700 dark:text-amber-400')}>
        {text}
      </span>
    </span>
  );
}

function Channel({
  name,
  message,
  value,
  live,
}: {
  name: string;
  message: string;
  value: Toggle | { text: string } | null;
  live: boolean;
}) {
  const text = value && 'text' in value ? value.text : null;
  return (
    <span className="flex min-h-6 items-center gap-2.5 @4xl:justify-center">
      {value && !('text' in value) ? (
        <Switch
          checked={live && value.checked}
          disabled={!live}
          aria-label={`${message}, ${name}`}
          onCheckedChange={value.onChange}
        />
      ) : null}
      <span className={cn('text-sm', value && !text && '@4xl:hidden')}>
        <span className="@4xl:hidden">{name}</span>
        {text || !value ? (
          <span className="text-muted-foreground @max-4xl:ml-1.5">{live && text ? text : '—'}</span>
        ) : null}
      </span>
    </span>
  );
}
