import { useState, type ReactNode } from 'react';
import {
  CalendarClock,
  Check,
  Copy,
  Gauge,
  KeyRound,
  Link2,
  ListChecks,
  Megaphone,
  MessageSquareText,
  Package,
  QrCode,
  Type,
  Users,
  Wallet,
  type LucideIcon,
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { useAuthStore } from '@/stores/auth-store';
import { useOnValueChange } from '@/hooks/useOnValueChange';
import { useTranslation } from '@/i18n';
import { appToast } from '@/lib/app-toast';
import { cn } from '@/lib/utils';
import {
  ChoiceRow,
  InfoCallout,
  LoadingState,
  UnsavedChangesBar,
} from '@/components/common';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { useCustomerSms, useUpdateCustomerSms } from '@/modules/notifications';
import { SmsUsageMeter } from './SmsUsageMeter';
import { SmsBalanceSummary, SmsTopupForm } from './SmsBalancePanel';
import { useSmsBalance, useSmsTopup } from '@/modules/sms-balance';

const GROUP_ICON: Record<string, LucideIcon> = {
  order: Package,
  schedule: CalendarClock,
  money: Wallet,
  codes: KeyRound,
};

/**
 * «Sozlamalar → SMS» — mijozlarga SMS. Shakl davomat sozlamalari bilan bir:
 * tepada holat kartasi (o'chirgich), ostida har mavzu o'z kartasida.
 * Ilgari «Bildirishnomalar» ichida edi va topilmasdi.
 * Saqlash — `UnsavedChangesBar` (faqat o'zgarish bo'lsa).
 */
export function CustomerSmsSettingsTab({ active }: { active: boolean }) {
  const { t } = useTranslation();
  const sms = useCustomerSms(active);
  const updateSms = useUpdateCustomerSms();
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [alsoTelegram, setAlsoTelegram] = useState(false);
  const [groups, setGroups] = useState<string[]>([]);
  const [smsName, setSmsName] = useState('');
  const reset = () => {
    setEnabled(sms.data?.enabled ?? null);
    setAlsoTelegram(sms.data?.alsoTelegram === true);
    setGroups(sms.data?.groups ?? []);
    setSmsName(sms.data?.smsName ?? '');
  };
  useOnValueChange(
    sms.data
      ? [
          sms.data.enabled,
          sms.data.alsoTelegram,
          sms.data.groups?.join(','),
          sms.data.smsName ?? '',
        ].join('|')
      : null,
    reset,
  );

  if (!sms.data || enabled === null) return <LoadingState kind="data" />;
  const data = sms.data;

  // Cleanet tomonidan yopilgan bo'lsa korxona yoqa olmaydi — sababi aytiladi.
  const blocked = data.off === 'platform' || data.off === 'not_allowed';
  const on = enabled && !blocked;
  const allGroups = data.allGroups ?? [];

  const enabledChanged = enabled !== data.enabled;
  const groupsChanged =
    data.groups !== undefined && groups.join(',') !== data.groups.join(',');
  const audienceChanged =
    data.alsoTelegram !== undefined && alsoTelegram !== data.alsoTelegram;
  const nameChanged =
    data.smsName !== undefined && smsName.trim() !== (data.smsName ?? '');
  const dirty = enabledChanged || groupsChanged || audienceChanged || nameChanged;

  const save = async () => {
    await updateSms.mutateAsync({
      ...(enabledChanged ? { enabled } : {}),
      ...(groupsChanged ? { groups } : {}),
      ...(audienceChanged ? { alsoTelegram } : {}),
      ...(nameChanged ? { smsName: smsName.trim() } : {}),
    });
    appToast.success('notificationSettings.saved');
  };

  return (
    <div className="space-y-4 pb-20">
      {/* Holat: nom, o'chirgich va faqat HARAKAT talab qiladigan ogohlantirish. */}
      <Card>
        <CardContent className="space-y-4 p-5 sm:p-6">
          {/* Sarlavha boshqa kartalar bilan BIR o'lchamda (rahbar: «farq qilmasin»). */}
          <div className="flex flex-wrap items-center gap-3">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <MessageSquareText className="size-4" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="flex flex-wrap items-center gap-2 text-base font-semibold">
                {t('notificationSettings.customerSms.title')}
                <span
                  className={cn(
                    'inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-medium',
                    on
                      ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400'
                      : 'bg-muted text-muted-foreground',
                  )}
                >
                  <span
                    className={cn(
                      'size-1.5 rounded-full',
                      on ? 'bg-emerald-500' : 'bg-muted-foreground/50',
                    )}
                  />
                  {t(
                    on
                      ? 'notificationSettings.customerSms.on'
                      : 'notificationSettings.customerSms.off',
                  )}
                </span>
              </p>
              <p className="text-sm text-muted-foreground">
                {t('notificationSettings.customerSms.pageDescription')}
              </p>
            </div>
            <Switch
              checked={on}
              disabled={blocked}
              aria-label={t('notificationSettings.customerSms.switchLabel')}
              onCheckedChange={setEnabled}
            />
          </div>
          {blocked && (
            <InfoCallout tone="warning">
              {t(
                data.off === 'platform'
                  ? 'notificationSettings.customerSms.offPlatform'
                  : 'notificationSettings.customerSms.offNotAllowed',
              )}
            </InfoCallout>
          )}
          {on && !data.platformReady && (
            <InfoCallout tone="warning">
              {t('notificationSettings.customerSms.notReady')}
            </InfoCallout>
          )}
        </CardContent>
      </Card>

      <Section
        icon={Gauge}
        title={t('notificationSettings.customerSms.usageTitle')}
        hint={
          data.billing === 'at_cost'
            ? t('notificationSettings.customerSms.atCostNote')
            : data.limit > 0
              ? t('notificationSettings.customerSms.limitNote')
              : undefined
        }
      >
        <SmsUsageMeter used={data.used} limit={data.limit} notSent={data.notSent} />
        {data.noBalance ? (
          <InfoCallout tone="warning">
            {t('notificationSettings.customerSms.noBalance', { count: data.noBalance })}
          </InfoCallout>
        ) : null}
      </Section>

      {/* SMS balansi (reklama) — Cleanet'ga to'lov, korxona kassasiga yozilmaydi. */}
      {on && <SmsBalanceSection />}

      {/* Aksiya SMS'iga rozilar — buyurtma rozilik emas; baza shu yerda o'sadi. */}
      {on && data.promoConsents !== undefined && (
        <Section
          icon={Megaphone}
          title={t('notificationSettings.customerSms.promoTitle')}
          hint={t('notificationSettings.customerSms.promoHint')}
        >
          <p className="text-2xl font-bold tabular-nums">
            {t('notificationSettings.customerSms.promoCount', { count: data.promoConsents })}
          </p>
          {data.promoConsentsBySource ? (
            <p className="text-sm text-muted-foreground">
              {t('notificationSettings.customerSms.promoBySource', data.promoConsentsBySource)}
            </p>
          ) : null}
        </Section>
      )}

      {on && data.smsName !== undefined && (
        <Section
          icon={Type}
          title={t('notificationSettings.customerSms.nameTitle')}
          hint={t('notificationSettings.customerSms.nameHint', {
            max: data.smsNameMax ?? 24,
          })}
        >
          <Input
            value={smsName}
            maxLength={data.smsNameMax ?? 24}
            placeholder={data.companyName ?? ''}
            onChange={(e) => setSmsName(e.target.value)}
          />
          <p className="rounded-lg bg-muted/50 px-3 py-2.5 text-sm">
            <span className="font-semibold">
              {(smsName.trim() || data.smsNameShown || '').slice(0, data.smsNameMax ?? 24)}:
            </span>{' '}
            <span className="text-muted-foreground">
              {t('notificationSettings.customerSms.namePreviewTail')}
            </span>
          </p>
        </Section>
      )}

      {on && data.alsoTelegram !== undefined && (
        <Section
          icon={Users}
          title={t('notificationSettings.customerSms.audienceTitle')}
          hint={t('notificationSettings.customerSms.audienceHint')}
        >
          <div className="grid gap-2 sm:grid-cols-2" role="radiogroup">
            {([false, true] as const).map((value) => {
              const key = value ? 'everyone' : 'noTelegram';
              return (
                <ChoiceRow
                  key={key}
                  checked={alsoTelegram === value}
                  title={t(`notificationSettings.customerSms.audience.${key}.title`)}
                  hint={t(`notificationSettings.customerSms.audience.${key}.hint`)}
                  onSelect={() => setAlsoTelegram(value)}
                />
              );
            })}
          </div>
        </Section>
      )}

      {on && allGroups.length > 0 && (
        <Section
          icon={ListChecks}
          title={t('notificationSettings.customerSms.groupsTitle')}
          hint={t('notificationSettings.customerSms.groupsHint')}
        >
          <div className="grid gap-2 sm:grid-cols-2">
            {allGroups.map((g) => (
              <GroupToggle
                key={g}
                icon={GROUP_ICON[g] ?? MessageSquareText}
                title={t(`notificationSettings.customerSms.groups.${g}.title`)}
                hint={t(`notificationSettings.customerSms.groups.${g}.hint`)}
                checked={groups.includes(g)}
                onChange={(v) =>
                  setGroups(
                    v
                      ? allGroups.filter((x) => x === g || groups.includes(x))
                      : groups.filter((x) => x !== g),
                  )
                }
              />
            ))}
          </div>
        </Section>
      )}

      {data.enabled && !blocked && groups.includes('codes') && <KabinetLink />}

      {dirty && (
        <UnsavedChangesBar
          saving={updateSms.isPending}
          onCancel={reset}
          onSave={() => void save()}
        />
      )}
    </div>
  );
}

/** Mavzu kartasi — davomat sozlamalaridagi `Section` bilan bir ko'rinish. */
function SmsBalanceSection() {
  const { t } = useTranslation();
  const { data } = useSmsBalance();
  const topup = useSmsTopup();
  // Click'dan qaytgan (`?paid=1`) — kirim webhook bilan bir necha soniyada keladi.
  const paid = new URLSearchParams(window.location.search).get('paid') === '1';
  if (!data) return null;
  return (
    <Section
      icon={Wallet}
      title={t('smsBalance.title')}
      hint={t(data.billing === 'at_cost' ? 'smsBalance.hintAtCost' : 'smsBalance.hint')}
    >
      {paid ? <InfoCallout tone="info">{t('smsBalance.paid')}</InfoCallout> : null}
      <SmsBalanceSummary data={data} />
      <SmsTopupForm
        data={data}
        pending={topup.isPending}
        onPay={(amount) =>
          topup.mutate(amount, {
            onSuccess: (res) => {
              window.location.href = res.paymentUrl;
            },
          })
        }
      />
    </Section>
  );
}

function Section({
  icon: Icon,
  title,
  hint,
  action,
  children,
}: {
  icon: LucideIcon;
  title: string;
  hint?: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <Card>
      <CardContent className="space-y-4 p-5 sm:p-6">
        <div className="flex flex-wrap items-center gap-3">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <Icon className="size-4" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-base font-semibold">{title}</p>
            {hint && <p className="text-sm text-muted-foreground">{hint}</p>}
          </div>
          {action}
        </div>
        {children}
      </CardContent>
    </Card>
  );
}

/** SMS guruhi — belgilanadigan katta tugma (davomatdagi `MethodToggle` naqshi). */
function GroupToggle({
  icon: Icon,
  title,
  hint,
  checked,
  onChange,
}: {
  icon: LucideIcon;
  title: string;
  hint: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={checked}
      onClick={() => onChange(!checked)}
      className={cn(
        'flex items-start gap-3 rounded-xl p-3.5 text-left ring-1 transition',
        checked
          ? 'bg-primary/[0.07] ring-primary/40'
          : 'bg-muted/40 ring-transparent hover:bg-muted/70',
      )}
    >
      <span
        className={cn(
          'flex size-9 shrink-0 items-center justify-center rounded-lg transition',
          checked ? 'bg-primary text-primary-foreground' : 'bg-background text-muted-foreground',
        )}
      >
        <Icon className="size-4" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-center justify-between gap-2 text-sm font-semibold">
          {title}
          <span
            className={cn(
              'flex size-5 shrink-0 items-center justify-center rounded-md ring-1',
              checked ? 'bg-primary text-primary-foreground ring-primary' : 'ring-border',
            )}
          >
            {checked && <Check className="size-3" strokeWidth={3} />}
          </span>
        </span>
        <span className="mt-0.5 block text-xs leading-relaxed text-muted-foreground">
          {hint}
        </span>
      </span>
    </button>
  );
}

/**
 * Brauzerdagi Kabinet havolasi — SMS yoqilgan korxonada mijoz Telegramsiz,
 * telefon raqami va SMS kod bilan kiradi. Havola va QR (sayt, vizitka).
 */
function KabinetLink() {
  const { t } = useTranslation();
  const companyId = useAuthStore((s) => s.user?.companyId);
  const [qr, setQr] = useState(false);
  if (!companyId) return null;
  const url = `${window.location.origin}/c/${companyId}`;
  const copy = () => {
    navigator.clipboard
      .writeText(url)
      .then(() => appToast.success('notificationSettings.customerSms.copied'))
      .catch(() => undefined);
  };
  return (
    <Section
      icon={Link2}
      title={t('notificationSettings.customerSms.kabinetTitle')}
      hint={t('notificationSettings.customerSms.kabinetText')}
    >
      <div className="flex flex-wrap items-center gap-2">
        <code className="min-w-0 flex-1 truncate rounded-lg bg-muted/60 px-3 py-2 text-sm">
          {url}
        </code>
        <Button type="button" variant="outline" onClick={copy}>
          <Copy className="size-4" />
          {t('notificationSettings.customerSms.copy')}
        </Button>
        <Button type="button" variant="outline" onClick={() => setQr((v) => !v)}>
          <QrCode className="size-4" />
          {t('notificationSettings.customerSms.qr')}
        </Button>
      </div>
      {qr && (
        <div className="w-fit rounded-xl bg-white p-3 ring-1 ring-border">
          <QRCodeSVG value={url} size={160} />
        </div>
      )}
    </Section>
  );
}
