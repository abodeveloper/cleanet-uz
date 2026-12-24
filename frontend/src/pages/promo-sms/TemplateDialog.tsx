import { useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, Check, Info, Undo2, XCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { useTranslation } from '@/i18n';
import { cn } from '@/lib/utils';
import {
  addPromoPhone,
  composePromoFull,
  fillPromoExample,
  PROMO_SMS_EXAMPLES,
  promoSmsParts,
  promoTextChecks,
  useCreatePromoTemplate,
  usePromoSmsOverview,
  useUpdatePromoTemplate,
  type PromoSmsTemplate,
  type PromoTextCheck,
} from '@/modules/promo-sms';
import { smsPlain } from '@/modules/promo-sms/sms-text';
import { useAuthStore } from '@/stores/auth-store';

const T = 'smsCampaigns.templates';

/**
 * Matn qo'shish / tuzatish: namuna, matn, mijoz ko'radigan SMS va tekshiruv.
 * Ostidagi bir nechta kulrang izoh o'rniga bitta «Mijozga shunday boradi»
 * (nomi bilan, server yig'ganidek) va har kamchilik yonida uning yechimi
 * (rahbar 2026-12-24: «dizayn ham yaxshimi?»).
 */
export function TemplateDialog({
  tpl,
  initialText,
  onClose,
}: {
  tpl?: PromoSmsTemplate;
  initialText?: string;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const isOwner = useAuthStore((s) => s.user?.role) === 'company_admin';
  const overview = usePromoSmsOverview();
  const create = useCreatePromoTemplate();
  const update = useUpdatePromoTemplate();
  const [text, setText] = useState(tpl?.text ?? initialText ?? '');
  // Namuna yozilgan matn o'rniga tushadi — rahbarning o'z matni shu yerda saqlanadi.
  const [replaced, setReplaced] = useState<string | null>(null);
  const o = overview.data;
  const max = o?.textMax ?? 400;
  const clean = smsPlain(text);
  const full = clean && o?.senderName ? composePromoFull(o.senderName, clean) : '';
  const parts = promoSmsParts(full);
  const checks = clean ? promoTextChecks(clean, full) : [];
  const blocked = checks.some((c) => c.level === 'error');
  const busy = create.isPending || update.isPending;
  const local = o?.submitAllowed === false;

  const examples = PROMO_SMS_EXAMPLES.map((ex) => ({ key: ex.key, text: fillPromoExample(ex.text, o?.senderName, o?.phone) }));
  const pick = (next: string) => {
    if (text.trim() && !examples.some((ex) => ex.text === text)) setReplaced(text);
    setText(next);
  };

  const save = () => {
    const done = { onSuccess: onClose };
    if (tpl) update.mutate({ id: tpl.id, text }, done);
    else create.mutate({ text }, done);
  };

  const phoneFix = o?.phone ? (
    <FixButton onClick={() => setText((v) => addPromoPhone(v, o.phone!))}>
      {t(`${T}.phoneAdd`)}
    </FixButton>
  ) : o && isOwner ? (
    // Yangi oynada: yozilayotgan matn yo'qolmasin.
    <Link to="/settings?tab=company" target="_blank" className="shrink-0 font-medium text-primary underline-offset-2 hover:underline">
      {t(`${T}.phoneSettings`)}
    </Link>
  ) : null;

  return (
    <Dialog open onOpenChange={(v) => (!v ? onClose() : undefined)}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{t(tpl ? `${T}.editTitle` : `${T}.newTitle`)}</DialogTitle>
          <DialogDescription>{t(`${T}.dialogHint`)}</DialogDescription>
        </DialogHeader>
        <DialogBody className="space-y-5">
          {!tpl ? (
            <div className="space-y-2">
              <p className="text-sm font-medium">{t(`${T}.examples`)}</p>
              <div className="flex flex-wrap gap-2">
                {examples.map((ex) => {
                  const on = text === ex.text;
                  return (
                    <button
                      key={ex.key}
                      type="button"
                      aria-pressed={on}
                      onClick={() => pick(ex.text)}
                      className={cn(
                        'rounded-full px-3 py-1.5 text-sm transition-colors',
                        on ? 'bg-primary/10 font-medium text-primary' : 'bg-muted/60 hover:bg-primary/10 hover:text-primary',
                      )}
                    >
                      {t(`${T}.example.${ex.key}`)}
                    </button>
                  );
                })}
              </div>
            </div>
          ) : null}

          <div className="space-y-2">
            <div className="flex items-baseline justify-between gap-3">
              <Label htmlFor="promo-text">{t('smsCampaigns.textLabel')}</Label>
              <span className={cn('text-sm tabular-nums', parts > 2 ? 'font-medium text-destructive' : 'text-muted-foreground')}>
                {full ? t(`${T}.countLine`, { chars: full.length, parts }) : null}
              </span>
            </div>
            <Textarea
              id="promo-text"
              rows={4}
              autoFocus
              maxLength={max}
              value={text}
              placeholder={t(`${T}.placeholder`)}
              onChange={(e) => setText(e.target.value)}
            />
            {replaced !== null ? (
              <FixButton
                onClick={() => {
                  setText(replaced);
                  setReplaced(null);
                }}
              >
                <Undo2 className="size-4" aria-hidden />
                {t(`${T}.restore`)}
              </FixButton>
            ) : null}
          </div>

          {full ? (
            <>
              <div className="space-y-2">
                <p className="text-sm font-medium">{t(`${T}.preview`)}</p>
                {/* SMS pufakchasi — «Avtomatik xabarlar» dagi namuna bilan bir xil. */}
                <p className="break-words rounded-2xl rounded-tl-md bg-muted/60 px-3.5 py-2.5 text-sm leading-relaxed">{full}</p>
              </div>
              <PromoTextChecklist checks={checks} fixes={{ phone: phoneFix }} />
            </>
          ) : null}
          <p className="text-sm text-muted-foreground">
            {t('smsCampaigns.check.footer')}{' '}
            <Link to="/promo-sms?tab=rules" target="_blank" className="font-medium text-primary underline-offset-2 hover:underline">
              {t('smsCampaigns.legal.open')}
            </Link>
          </p>
          {local ? <p className="text-sm text-muted-foreground">{t('smsCampaigns.localOnly')}</p> : null}
        </DialogBody>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>
            {t('common.actions.cancel')}
          </Button>
          <Button disabled={!clean || blocked || busy} onClick={save}>
            {local ? t(`${T}.saveLocal`) : t('smsCampaigns.submit')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function FixButton({ onClick, children }: { onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex shrink-0 items-center gap-1.5 text-sm font-medium text-primary underline-offset-2 hover:underline"
    >
      {children}
    </button>
  );
}

const CHECK_ICON = { ok: Check, warn: AlertTriangle, error: XCircle, info: Info } as const;
const CHECK_TONE = {
  ok: 'text-primary',
  warn: 'text-amber-700 dark:text-amber-400',
  error: 'text-destructive',
  info: 'text-muted-foreground',
} as const;

/**
 * Jonli tekshiruv — matn yozilayotganda. Eskiz o'z qoidalarini ochiq e'lon
 * qilmagan; bandlar reklama qonuni (O'RQ-776) va Eskiz shartnomasidan.
 * Kamchilik tepada, har biri alohida qatorda yechimi bilan; joyidagilari ostida
 * bitta qatorda. Rejected (2026-11-30, rahbar): umumiy qoidalar oynasi —
 * yozayotgan matnga qaramasdi, o'qilmasdi.
 */
function PromoTextChecklist({
  checks,
  fixes,
}: {
  checks: PromoTextCheck[];
  fixes: Partial<Record<PromoTextCheck['key'], React.ReactNode>>;
}) {
  const { t } = useTranslation();
  const label = (c: PromoTextCheck) =>
    t(`smsCampaigns.check.${c.key}.${c.level}`, { word: c.word ?? '', parts: c.parts ?? 0 });
  const issues = checks.filter((c) => c.level !== 'ok');
  // SMS soni maydon tepasida yozilgan — bu yerda takrorlanmaydi.
  const passed = checks.filter((c) => c.level === 'ok' && c.key !== 'parts');
  return (
    <div className="space-y-2.5 text-sm">
      {issues.length ? (
        <ul className="space-y-2">
          {issues.map((c) => {
            const Icon = CHECK_ICON[c.level];
            return (
              <li key={c.key} className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
                <span className={cn('flex min-w-0 items-start gap-2 leading-snug', CHECK_TONE[c.level])}>
                  <Icon className="mt-0.5 size-4 shrink-0" aria-hidden />
                  {label(c)}
                </span>
                {fixes[c.key]}
              </li>
            );
          })}
        </ul>
      ) : null}
      {passed.length ? (
        <ul className="flex flex-wrap gap-x-4 gap-y-1.5 text-muted-foreground">
          {passed.map((c) => (
            <li key={c.key} className="flex items-center gap-1.5">
              <Check className={cn('size-4 shrink-0', CHECK_TONE.ok)} aria-hidden />
              {label(c)}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
