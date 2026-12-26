import { useState, type ReactNode } from 'react';
import {
  Ban,
  BellRing,
  CalendarX2,
  Clock,
  Hourglass,
  MessageCircle,
  Pencil,
  PhoneCall,
  Plus,
  Timer,
  UserRound,
  UsersRound,
  type LucideIcon,
} from 'lucide-react';
import { Controller, type UseFormReturn } from 'react-hook-form';
import { Link } from 'react-router-dom';
import { ChoiceRow, SectionHeader } from '@/components/common';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { TimeField } from '@/components/ui/time-field';
import { useTranslation } from '@/i18n';
import type { CompanySettingsFormData } from '@/modules/auth';
import { useInstagramStatus } from '@/modules/instagram';
import { ORDER_REQUEST_DECLINE_REASONS } from '@/modules/order-requests';
import { cn } from '@/lib/utils';
import { CountStepper } from './CountStepper';
import { customerBotHref } from './customer-bot-sections';
import {
  OWN_REASONS_MAX,
  OWN_REASON_NAME_MAX,
  reasonNameTaken,
  type LeadReasonsForm,
} from './lead-reasons-form';

type Form = UseFormReturn<CompanySettingsFormData>;

const K = 'settings.company.leadRules';
const WEEKDAYS = [1, 2, 3, 4, 5, 6, 7] as const;

/**
 * «Ish qoidalari → Murojaatlar» (egasi tasdiqlagan chizma, 2026-12-27): kim
 * oladi, qachongacha javob beriladi, qachon yopiladi va voz kechish sabablari.
 * Ilgari bular uch sahifaga sochilgan, yopilish sonlari esa kodda qotgan edi.
 */
export function LeadRulesCards({ form }: { form: Form }) {
  return (
    <>
      <LeadAssignCard form={form} />
      <LeadReplyCard form={form} />
      <LeadCloseCard form={form} />
      <LeadReasonsCard form={form} />
    </>
  );
}

/** Belgi, nom, izoh; boshqaruv o'ngda — son telefonda izoh ostiga tushadi. */
function Rule({
  icon: Icon,
  title,
  hint,
  control,
  inline = false,
  children,
}: {
  icon: LucideIcon;
  title: string;
  hint: ReactNode;
  control?: ReactNode;
  /** O'chirgich telefonda ham o'ngda turadi. */
  inline?: boolean;
  children?: ReactNode;
}) {
  return (
    <div className="py-4 first:pt-0 last:pb-0">
      <div
        className={cn(
          'flex gap-3',
          inline ? 'items-start' : 'flex-col sm:flex-row sm:items-center',
        )}
      >
        <div className="flex min-w-0 flex-1 gap-3">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <Icon className="size-4" />
          </span>
          <div className="min-w-0">
            <p className="text-sm font-medium">{title}</p>
            <div className="text-sm text-muted-foreground">{hint}</div>
          </div>
        </div>
        {control ? (
          <div className={cn('shrink-0', !inline && 'max-sm:pl-12')}>{control}</div>
        ) : null}
      </div>
      {children ? <div className="mt-3 sm:pl-12">{children}</div> : null}
    </div>
  );
}

function SwitchRule({
  form,
  name,
  children,
  ...rest
}: {
  form: Form;
  name: 'customerBot.staffName' | 'customerBot.hoursEnabled' | 'customerBot.aiNudge';
  icon: LucideIcon;
  title: string;
  hint: ReactNode;
  children?: ReactNode;
}) {
  return (
    <Rule
      {...rest}
      inline
      control={
        <Controller
          control={form.control}
          name={name}
          render={({ field }) => (
            <Switch
              checked={Boolean(field.value)}
              onCheckedChange={field.onChange}
              aria-label={rest.title}
            />
          )}
        />
      }
    >
      {children}
    </Rule>
  );
}

function CountRule({
  form,
  code,
  min,
  max,
  step,
  unit,
  ...rest
}: {
  form: Form;
  code: 'lead_response_minutes' | 'lead_call_attempts' | 'lead_silent_days';
  min: number;
  max: number;
  step?: number;
  unit: string;
  icon: LucideIcon;
  title: string;
  hint: string;
}) {
  return (
    <Rule
      {...rest}
      control={
        <Controller
          control={form.control}
          name={`timingRules.${code}`}
          render={({ field }) => (
            <CountStepper
              value={Number(field.value) || 0}
              min={min}
              max={max}
              step={step}
              unit={unit}
              label={rest.title}
              // Shakl boshqa muddatlar bilan bir: matn (`numberInRange`).
              onChange={(n) => field.onChange(String(n))}
            />
          )}
        />
      }
    />
  );
}

function LeadAssignCard({ form }: { form: Form }) {
  const { t } = useTranslation();
  const A = 'settings.company.leadAssign';
  return (
    <Card>
      <SectionHeader icon={UsersRound} title={t(`${A}.title`)} description={t(`${A}.description`)} />
      <CardContent>
        <Controller
          control={form.control}
          name="leadAutoAssign"
          render={({ field }) => (
            <div role="radiogroup" className="space-y-2">
              {([false, true] as const).map((on) => (
                <ChoiceRow
                  key={String(on)}
                  checked={(field.value ?? false) === on}
                  title={t(`${A}.${on ? 'auto' : 'claim'}`)}
                  hint={t(`${A}.${on ? 'autoHint' : 'claimHint'}`)}
                  onSelect={() => field.onChange(on)}
                />
              ))}
            </div>
          )}
        />
      </CardContent>
    </Card>
  );
}

function LeadReplyCard({ form }: { form: Form }) {
  const { t } = useTranslation();
  return (
    <Card>
      <SectionHeader
        icon={MessageCircle}
        title={t(`${K}.reply.title`)}
        description={t(`${K}.reply.description`)}
      />
      <CardContent className="divide-y divide-border/60">
        <CountRule
          form={form}
          code="lead_response_minutes"
          min={0}
          max={240}
          step={5}
          icon={Timer}
          title={t(`${K}.reply.deadline`)}
          hint={t(`${K}.reply.deadlineHint`)}
          unit={t(`${K}.units.minutes`)}
        />
        <SwitchRule
          form={form}
          name="customerBot.hoursEnabled"
          icon={Clock}
          title={t(`${K}.reply.hours`)}
          hint={t(`${K}.reply.hoursHint`)}
        >
          {form.watch('customerBot.hoursEnabled') ? <CustomerHours form={form} /> : null}
        </SwitchRule>
        <SwitchRule
          form={form}
          name="customerBot.staffName"
          icon={UserRound}
          title={t(`${K}.reply.staffName`)}
          hint={t(`${K}.reply.staffNameHint`)}
        />
      </CardContent>
    </Card>
  );
}

/** Kunlar va soatlar — mijoz bot va Kabinetda ko'radi, javob muddati shu bo'yicha yuradi. */
function CustomerHours({ form }: { form: Form }) {
  const { t } = useTranslation();
  const F = 'settings.company.customerBot.features';
  const closeError = form.formState.errors.customerBot?.close?.message;
  return (
    <div className="space-y-3">
      <Controller
        control={form.control}
        name="customerBot.days"
        render={({ field }) => (
          <div className="grid grid-cols-7 gap-1 sm:flex sm:gap-1.5">
            {WEEKDAYS.map((d) => {
              const on = field.value.includes(d);
              return (
                <button
                  key={d}
                  type="button"
                  aria-pressed={on}
                  onClick={() =>
                    field.onChange(
                      on
                        ? field.value.filter((x) => x !== d)
                        : [...field.value, d].sort((a, b) => a - b),
                    )
                  }
                  className={cn(
                    'h-10 rounded-md border px-1 text-xs font-medium transition-colors sm:min-w-12 sm:px-2 sm:text-sm',
                    on
                      ? 'border-foreground bg-foreground text-background'
                      : 'border-border bg-card text-muted-foreground hover:bg-muted',
                  )}
                >
                  {t(`${F}.weekdays.${d}`)}
                </button>
              );
            })}
          </div>
        )}
      />
      {/* «09:00 dan 18:00 gacha», ruschada «с 09:00 до 18:00» — so'z o'rni tilga bog'liq. */}
      <div className="flex items-center gap-2 text-sm">
        {t(`${F}.hoursRange`)
          .split(/(\{from\}|\{to\})/)
          .map((part) => part.trim())
          .filter(Boolean)
          .map((part) => {
            if (part !== '{from}' && part !== '{to}') {
              return (
                <span key={part} className="shrink-0">
                  {part}
                </span>
              );
            }
            const side = part === '{from}' ? 'open' : 'close';
            return (
              <Controller
                key={part}
                control={form.control}
                name={`customerBot.${side}`}
                render={({ field }) => (
                  <TimeField
                    {...field}
                    className="h-10 min-w-0 flex-1 max-sm:[&_input]:pl-2 max-sm:[&_input]:pr-7 sm:w-32 sm:flex-none"
                    aria-label={t(`${F}.${side}`)}
                  />
                )}
              />
            );
          })}
      </div>
      {closeError ? (
        <p data-invalid className="text-sm text-destructive">
          {closeError}
        </p>
      ) : null}
    </div>
  );
}

function LeadCloseCard({ form }: { form: Form }) {
  const { t } = useTranslation();
  // Eslatmani AI yozadi: bot ham, Instagram ham bo'lmasa o'chirgich hech narsa qilmasdi.
  const botAi = form.watch('customerBot.aiEnabled');
  const { data: instagram } = useInstagramStatus(!botAi);
  const nudges = botAi || Boolean(instagram?.aiEnabled && instagram.accounts.length);
  const nudge = {
    icon: BellRing,
    title: t(`${K}.close.nudge`),
  };
  return (
    <Card>
      <SectionHeader
        icon={CalendarX2}
        title={t(`${K}.close.title`)}
        description={t(`${K}.close.description`)}
      />
      <CardContent className="divide-y divide-border/60">
        <CountRule
          form={form}
          code="lead_call_attempts"
          min={1}
          max={10}
          icon={PhoneCall}
          title={t(`${K}.close.attempts`)}
          hint={t(`${K}.close.attemptsHint`)}
          unit={t(`${K}.units.times`)}
        />
        {nudges ? (
          <SwitchRule
            form={form}
            name="customerBot.aiNudge"
            {...nudge}
            hint={t(`${K}.close.nudgeHint`)}
          />
        ) : (
          <Rule
            {...nudge}
            hint={t(`${K}.close.nudgeOff`)}
            control={
              <Button type="button" variant="outline" size="sm" asChild>
                <Link to={customerBotHref('ai')}>{t(`${K}.close.nudgeOpen`)}</Link>
              </Button>
            }
          />
        )}
        <CountRule
          form={form}
          code="lead_silent_days"
          min={2}
          max={30}
          icon={Hourglass}
          title={t(`${K}.close.silent`)}
          hint={t(`${K}.close.silentHint`)}
          unit={t(`${K}.units.days`)}
        />
      </CardContent>
    </Card>
  );
}

function LeadReasonsCard({ form }: { form: Form }) {
  const { t } = useTranslation();
  const value = form.watch('leadDeclineReasons');
  const set = (patch: Partial<LeadReasonsForm>) =>
    form.setValue('leadDeclineReasons', { ...value, ...patch }, { shouldDirty: true });
  /** `null` — oyna yopiq, `-1` — yangi sabab, aks holda ro'yxatdagi o'rni. */
  const [editing, setEditing] = useState<number | null>(null);
  const stdName = (code: string) => t(`orderRequests.declineReasons.${code}`);

  return (
    <Card>
      <SectionHeader
        icon={Ban}
        title={t(`${K}.reasons.title`)}
        description={t(`${K}.reasons.description`)}
        actionBelow
        action={
          value.own.length < OWN_REASONS_MAX ? (
            <Button type="button" variant="outline" onClick={() => setEditing(-1)}>
              <Plus className="size-4" />
              {t(`${K}.reasons.add`)}
            </Button>
          ) : undefined
        }
      />
      <CardContent className="divide-y divide-border/60">
        {ORDER_REQUEST_DECLINE_REASONS.filter((c) => c !== 'other').map((code) => {
          const on = !value.hidden.includes(code);
          return (
            <ReasonRow
              key={code}
              name={stdName(code)}
              on={on}
              onToggle={() =>
                set({
                  // Tartib doim bir xil: aks holda o'chirib-yoqish «o'zgardi» deb qolardi.
                  hidden: ORDER_REQUEST_DECLINE_REASONS.filter((c) =>
                    c === code ? on : value.hidden.includes(c),
                  ),
                })
              }
            />
          );
        })}
        {value.own.map((own, i) => (
          <ReasonRow
            key={own.code || `${own.name}-${i}`}
            name={own.name}
            on={!own.hidden}
            onEdit={() => setEditing(i)}
            onToggle={() =>
              set({
                own: value.own.map((o, n) => (n === i ? { ...o, hidden: !o.hidden } : o)),
              })
            }
          />
        ))}
        <div className="flex min-h-12 items-center gap-2 pt-1.5">
          <span className="min-w-0 flex-1 text-sm font-medium">{stdName('other')}</span>
          <span className="text-sm text-muted-foreground">{t(`${K}.reasons.always`)}</span>
        </div>
      </CardContent>
      {editing !== null ? (
        <ReasonDialog
          initial={value.own[editing]?.name ?? ''}
          taken={(name) =>
            reasonNameTaken(name, [
              ...ORDER_REQUEST_DECLINE_REASONS.map(stdName),
              ...value.own.filter((_, n) => n !== editing).map((o) => o.name),
            ])
          }
          onClose={() => setEditing(null)}
          onSave={(name) => {
            set({
              own:
                editing < 0
                  ? [...value.own, { code: '', name, hidden: false }]
                  : value.own.map((o, n) => (n === editing ? { ...o, name } : o)),
            });
            setEditing(null);
          }}
          onRemove={
            editing < 0
              ? undefined
              : () => {
                  set({ own: value.own.filter((_, n) => n !== editing) });
                  setEditing(null);
                }
          }
        />
      ) : null}
    </Card>
  );
}

function ReasonRow({
  name,
  on,
  onToggle,
  onEdit,
}: {
  name: string;
  on: boolean;
  onToggle: () => void;
  onEdit?: () => void;
}) {
  const { t } = useTranslation();
  return (
    <div className="flex min-h-12 items-center gap-2 py-1.5 first:pt-0">
      <span
        className={cn(
          'min-w-0 flex-1 break-words text-sm font-medium',
          !on && 'text-muted-foreground',
        )}
      >
        {name}
      </span>
      {onEdit ? (
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="size-10 text-muted-foreground"
          aria-label={t(`${K}.reasons.edit`, { name })}
          onClick={onEdit}
        >
          <Pencil className="size-4" />
        </Button>
      ) : null}
      <Switch checked={on} onCheckedChange={onToggle} aria-label={name} />
    </div>
  );
}

function ReasonDialog({
  initial,
  taken,
  onClose,
  onSave,
  onRemove,
}: {
  initial: string;
  taken: (name: string) => boolean;
  onClose: () => void;
  onSave: (name: string) => void;
  onRemove?: () => void;
}) {
  const { t } = useTranslation();
  const [name, setName] = useState(initial);
  const clean = name.replace(/\s+/g, ' ').trim();
  const repeated = clean !== '' && taken(clean);
  const save = () => {
    if (clean && !repeated) onSave(clean);
  };
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t(`${K}.reasons.${onRemove ? 'editTitle' : 'addTitle'}`)}</DialogTitle>
          <DialogDescription>
            {t(`${K}.reasons.${onRemove ? 'editHint' : 'addHint'}`)}
          </DialogDescription>
        </DialogHeader>
        <DialogBody>
          <div className="space-y-2">
            <Label htmlFor="lead-reason-name">{t(`${K}.reasons.name`)}</Label>
            <Input
              id="lead-reason-name"
              autoFocus
              className="h-11"
              maxLength={OWN_REASON_NAME_MAX}
              value={name}
              placeholder={t(`${K}.reasons.placeholder`)}
              aria-invalid={repeated || undefined}
              onChange={(e) => setName(e.target.value)}
              onKeyDown={(e) => {
                // Oyna sozlama formasi ichida: Enter butun sahifani saqlab yuborardi.
                if (e.key !== 'Enter') return;
                e.preventDefault();
                save();
              }}
            />
            {repeated ? (
              <p className="text-sm text-destructive">{t(`${K}.reasons.repeated`)}</p>
            ) : null}
          </div>
        </DialogBody>
        <DialogFooter>
          {onRemove ? (
            <Button
              type="button"
              variant="ghost"
              className="text-destructive hover:text-destructive sm:mr-auto"
              onClick={onRemove}
            >
              {t(`${K}.reasons.remove`)}
            </Button>
          ) : null}
          <Button type="button" variant="outline" onClick={onClose}>
            {t('common.actions.cancel')}
          </Button>
          <Button type="button" disabled={!clean || repeated} onClick={save}>
            {t(`${K}.reasons.${onRemove ? 'done' : 'addDo'}`)}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
