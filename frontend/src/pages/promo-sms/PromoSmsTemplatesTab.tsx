import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { AlertTriangle, Check, Clock, Info, MoreHorizontal, Plus, Send, XCircle } from 'lucide-react';
import { ConfirmDialog, EmptyState, HintTooltip, LoadingState } from '@/components/common';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Label } from '@/components/ui/label';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Textarea } from '@/components/ui/textarea';
import { useFormatDate, useTranslation } from '@/i18n';
import { cn } from '@/lib/utils';
import {
  composePromoFull,
  fillPromoExample,
  PROMO_SMS_EXAMPLES,
  promoSmsParts,
  promoTextChecks,
  useCreatePromoTemplate,
  usePromoSmsOverview,
  usePromoSmsTemplates,
  useRemovePromoTemplate,
  useResubmitPromoTemplate,
  useUpdatePromoTemplate,
  type PromoSmsTemplate,
  type PromoTextCheck,
} from '@/modules/promo-sms';
import { MODERATION_TONE } from './promo-sms-parts';

/**
 * «Matnlar» — Eskiz «Mening matnlarim» naqshi: tepada «Matn qo'shish»
 * (oyna), ostida JADVAL (matn, holat, sana, amallar). Tasdiqlangan matn
 * o'zgarmaydi va qayta-qayta ishlatiladi; rad etilgani tuzatiladi.
 */
export function PromoSmsTemplatesTab() {
  const { t } = useTranslation();
  const overview = usePromoSmsOverview();
  const { data, isLoading } = usePromoSmsTemplates();
  // `null` — yopiq; `{}` — yangi; `{ tpl }` — tuzatish; `{ text }` — tayyor matn bilan
  // yangi (aksiya sahifasidagi «Matn yozish»: `?newText=` — kod va chegirma yozilgan).
  const [params, setParams] = useSearchParams();
  const [form, setForm] = useState<{ tpl?: PromoSmsTemplate; text?: string } | null>(() => {
    const text = params.get('newText');
    return text ? { text } : null;
  });
  const closeForm = () => {
    setForm(null);
    // Yangilaganda oyna qayta ochilmasin.
    if (params.has('newText')) {
      const next = new URLSearchParams(params);
      next.delete('newText');
      setParams(next, { replace: true });
    }
  };
  const off = overview.data?.available === false;
  const addButton = (
    <Button onClick={() => setForm({})} disabled={off}>
      <Plus className="size-4" />
      {t('smsCampaigns.templates.add')}
    </Button>
  );

  return (
    <div className="space-y-4">
      {/* «SMS'dagi nom» matnlar ustida (2026-12-06): har matn shu nom bilan
          boshlanadi va nom o'zgarsa matn qayta tekshiruvga ketadi — u
          Sozlamalarda yashirin turardi. Tahrir joyi o'zgarmadi. */}
      <Card className="flex flex-row flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3">
        <span className="text-xs text-muted-foreground">{t('smsCampaigns.hub.sender.label')}</span>
        <span className="rounded-lg bg-muted/60 px-2.5 py-1 text-sm font-semibold">
          {overview.data?.senderName ?? '—'}
        </span>
        <span className="min-w-0 flex-1 text-xs text-muted-foreground">{t('smsCampaigns.hub.sender.hint')}</span>
        <Button variant="outline" size="sm" asChild>
          <Link to="/sms/auto">{t('smsCampaigns.hub.sender.edit')}</Link>
        </Button>
        {/* Bo'sh ro'yxatda tugma pastdagi bo'sh holatda — ikki joyda emas. */}
        {data?.length ? addButton : null}
      </Card>
      <p className="flex items-center gap-2 px-1 text-sm text-muted-foreground">
        <Clock className="size-4 shrink-0" aria-hidden />
        {t('smsCampaigns.templates.newHint')}
      </p>

      {isLoading ? (
        <LoadingState />
      ) : !data?.length ? (
        <EmptyState
          scene="smsNoText"
          title={t('smsCampaigns.templates.empty')}
          description={t('smsCampaigns.templates.emptyHint')}
          action={addButton}
        />
      ) : (
        <Card className="overflow-hidden">
          <Table phone="cards" phoneHideEmpty>
            <TableHeader>
              <TableRow>
                <TableHead className="w-12 pl-5">№</TableHead>
                <TableHead>{t('smsCampaigns.textLabel')}</TableHead>
                <TableHead className="w-44">{t('smsCampaigns.templates.col.status')}</TableHead>
                <TableHead className="w-48">{t('smsCampaigns.templates.col.date')}</TableHead>
                <TableHead className="w-48 text-right">{t('smsCampaigns.templates.col.actions')}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.map((tpl, i) => (
                <TemplateRow
                  key={tpl.id}
                  n={data.length - i}
                  tpl={tpl}
                  submitAllowed={overview.data?.submitAllowed !== false}
                  onEdit={() => setForm({ tpl })}
                />
              ))}
            </TableBody>
          </Table>
        </Card>
      )}

      {form ? <TemplateDialog tpl={form.tpl} initialText={form.text} onClose={closeForm} /> : null}
    </div>
  );
}

function TemplateRow({
  n,
  tpl,
  submitAllowed,
  onEdit,
}: {
  n: number;
  tpl: PromoSmsTemplate;
  submitAllowed: boolean;
  onEdit: () => void;
}) {
  const { t } = useTranslation();
  const { formatDateTime } = useFormatDate();
  const resubmit = useResubmitPromoTemplate();
  const remove = useRemovePromoTemplate();
  const [confirmRemove, setConfirmRemove] = useState(false);
  const state = tpl.moderation ?? 'none';
  const editable = tpl.moderation === 'rejected' || tpl.moderation === null;
  const canResubmit = submitAllowed && (tpl.stale || tpl.missing || (tpl.moderation === null && !tpl.missing));
  const label = tpl.stale
    ? t('smsCampaigns.templates.staleBadge')
    : tpl.missing
      ? t('smsCampaigns.templates.missingBadge')
      : t(`smsCampaigns.templates.state.${state}`);
  const note = tpl.missing
    ? t('smsCampaigns.templates.missingShort')
    : tpl.stale
      ? t('smsCampaigns.templates.staleShort')
      : tpl.moderation === 'rejected'
        ? t('smsCampaigns.templates.rejectedShort')
        : null;

  // Korxona nomi har qatorda bir xil — so'nik, matnning o'zi ko'zga tashlansin.
  const shown = tpl.full ?? tpl.text;
  // Nom matn ichida bo'lsa boshida prefiks yo'q — «birinchi ': '» emas
  // (aks holda «Buyurtma uchun:» xira bo'lardi).
  const own = tpl.text.replace(/\s+/g, ' ').trim();
  const cut = tpl.full && tpl.full !== own && tpl.full.endsWith(own) ? shown.length - own.length - 2 : -1;
  const hasPrefix = cut > 0 && shown.slice(cut, cut + 2) === ': ';
  const prefix = hasPrefix ? shown.slice(0, cut) : null;
  const body = hasPrefix ? shown.slice(cut + 2) : shown;

  return (
    <TableRow>
      <TableCell data-cell="index" className="pl-5 text-xs tabular-nums text-muted-foreground">{n}</TableCell>
      <TableCell className="py-3.5">
        {/* SMS ko'rinishida — mijoz telefonida qanday o'qishini sezdiradi. */}
        <p className="whitespace-normal break-words rounded-2xl rounded-tl-md bg-muted/60 px-3.5 py-2.5 text-sm leading-relaxed">
          {prefix ? <span className="font-medium text-muted-foreground">{prefix}: </span> : null}
          {body}
        </p>
        <p className="mt-1.5 pl-1 text-xs text-muted-foreground">
          {t('smsCampaigns.templates.size', { chars: (tpl.full ?? tpl.text).length, parts: tpl.parts })}
          {tpl.used > 0 ? `, ${t('smsCampaigns.templates.used', { count: tpl.used })}` : ''}
        </p>
      </TableCell>
      <TableCell>
        <Badge variant={tpl.missing || tpl.stale ? 'warning' : MODERATION_TONE[state]}>{label}</Badge>
        {note ? <p className="mt-1 whitespace-normal text-xs text-muted-foreground">{note}</p> : null}
      </TableCell>
      <TableCell className="whitespace-nowrap text-sm text-muted-foreground">
        {formatDateTime(tpl.submittedAt ?? tpl.createdAt)}
      </TableCell>
      <TableCell className="pr-4">
        <div className="flex items-center justify-end gap-1.5">
          {tpl.moderation === 'approved' ? (
            <Button size="sm" variant="outline" asChild>
              <Link to={`/promo-sms/new?template=${tpl.id}`}>
                <Send className="size-3.5" />
                {t('smsCampaigns.templates.useIt')}
              </Link>
            </Button>
          ) : canResubmit ? (
            <Button size="sm" variant="outline" disabled={resubmit.isPending} onClick={() => resubmit.mutate(tpl.id)}>
              {t('smsCampaigns.submit')}
            </Button>
          ) : null}
          <DropdownMenu>
            <HintTooltip label={t('smsCampaigns.more')}>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon" className="size-8" aria-label={t('smsCampaigns.more')}>
                  <MoreHorizontal className="size-4" />
                </Button>
              </DropdownMenuTrigger>
            </HintTooltip>
            <DropdownMenuContent align="end">
              {editable ? (
                <DropdownMenuItem onSelect={onEdit}>{t('smsCampaigns.templates.edit')}</DropdownMenuItem>
              ) : null}
              <DropdownMenuItem className="text-destructive focus:text-destructive" onSelect={() => setConfirmRemove(true)}>
                {t('smsCampaigns.templates.remove')}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
        <ConfirmDialog
          open={confirmRemove}
          onOpenChange={setConfirmRemove}
          title={t('smsCampaigns.templates.removeConfirmTitle')}
          description={t('smsCampaigns.templates.removeConfirm')}
          isLoading={remove.isPending}
          onConfirm={() => remove.mutate(tpl.id, { onSuccess: () => setConfirmRemove(false) })}
        />
      </TableCell>
    </TableRow>
  );
}

/** Matn qo'shish / tuzatish oynasi — namuna chiplari va bir qatorlik hisob. */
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
  const overview = usePromoSmsOverview();
  const create = useCreatePromoTemplate();
  const update = useUpdatePromoTemplate();
  const [text, setText] = useState(tpl?.text ?? initialText ?? '');
  const o = overview.data;
  const max = o?.textMax ?? 400;
  const clean = text.replace(/\s+/g, ' ').trim();
  const full = clean && o?.senderName ? composePromoFull(o.senderName, clean) : '';
  const parts = promoSmsParts(full);
  const checks = clean ? promoTextChecks(clean, full) : [];
  const blocked = checks.some((c) => c.level === 'error');
  const busy = create.isPending || update.isPending;
  const local = o?.submitAllowed === false;

  const save = () => {
    const done = { onSuccess: onClose };
    if (tpl) update.mutate({ id: tpl.id, text }, done);
    else create.mutate({ text }, done);
  };

  return (
    <Dialog open onOpenChange={(v) => (!v ? onClose() : undefined)}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{tpl ? t('smsCampaigns.templates.editTitle') : t('smsCampaigns.templates.newTitle')}</DialogTitle>
          <DialogDescription>{t('smsCampaigns.templates.dialogHint')}</DialogDescription>
        </DialogHeader>
        <DialogBody className="space-y-4">
          {!tpl ? (
            <div className="space-y-2">
              <p className="text-xs font-medium text-muted-foreground">{t('smsCampaigns.templates.examples')}</p>
              <div className="flex flex-wrap gap-1.5">
                {PROMO_SMS_EXAMPLES.map((ex) => (
                  <button
                    key={ex.key}
                    type="button"
                    onClick={() => setText(fillPromoExample(ex.text, o?.senderName, o?.phone))}
                    className="rounded-full bg-muted/60 px-3 py-1.5 text-xs font-medium transition-colors hover:bg-primary/10 hover:text-primary"
                  >
                    {t(`smsCampaigns.templates.example.${ex.key}`)}
                  </button>
                ))}
              </div>
            </div>
          ) : null}

          <div className="space-y-1.5">
            <Label htmlFor="promo-text">{t('smsCampaigns.textLabel')}</Label>
            <Textarea
              id="promo-text"
              rows={4}
              autoFocus
              maxLength={max}
              value={text}
              placeholder={t('smsCampaigns.templates.placeholder')}
              onChange={(e) => setText(e.target.value)}
            />
            <div className="flex items-start justify-between gap-3 text-xs text-muted-foreground">
              <span>
                {o?.senderName
                  ? t('smsCampaigns.templates.prefixLine', { name: o.senderName })
                  : null}
              </span>
              <span className={parts > 2 ? 'shrink-0 font-medium text-destructive' : 'shrink-0 tabular-nums'}>
                {full ? t('smsCampaigns.templates.countLine', { chars: full.length, parts }) : `0 / ${max}`}
              </span>
            </div>
            {parts > 2 ? <p className="text-xs text-destructive">{t('smsCampaigns.templates.tooLong')}</p> : null}
            {clean ? <PromoTextChecklist checks={checks} /> : null}
            <p className="text-xs text-muted-foreground">
              {t('smsCampaigns.check.footer')}{' '}
              <Link to="/promo-sms?tab=rules" className="font-medium text-primary hover:underline" onClick={onClose}>
                {t('smsCampaigns.legal.open')}
              </Link>
            </p>
            {o && !o.phone && !tpl ? (
              <p className="text-xs text-muted-foreground">{t('smsCampaigns.templates.noPhone')}</p>
            ) : null}
          </div>
          {local ? <p className="text-xs text-muted-foreground">{t('smsCampaigns.localOnly')}</p> : null}
        </DialogBody>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>
            {t('common.actions.cancel')}
          </Button>
          <Button disabled={!clean || blocked || busy} onClick={save}>
            {local ? t('smsCampaigns.templates.saveLocal') : t('smsCampaigns.submit')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

const CHECK_ICON = { ok: Check, warn: AlertTriangle, error: XCircle, info: Info } as const;
const CHECK_TONE = {
  ok: 'text-primary',
  warn: 'text-amber-600 dark:text-amber-400',
  error: 'text-destructive',
  info: 'text-muted-foreground',
} as const;

/**
 * Jonli tekshiruv — matn yozilayotganda. Eskiz o'z qoidalarini ochiq e'lon
 * qilmagan; bandlar reklama qonuni (O'RQ-776) va Eskiz shartnomasidan.
 * Rejected (2026-11-30, rahbar): umumiy qoidalar oynasi — yozayotgan matnga
 * qaramasdi, o'qilmasdi.
 */
function PromoTextChecklist({ checks }: { checks: PromoTextCheck[] }) {
  const { t } = useTranslation();
  return (
    <ul className="grid gap-1 rounded-lg bg-muted/40 p-3 text-xs sm:grid-cols-2">
      {checks.map((c) => {
        const Icon = CHECK_ICON[c.level];
        return (
          <li key={c.key} className={cn('flex items-start gap-1.5', c.level === 'ok' ? 'text-muted-foreground' : CHECK_TONE[c.level])}>
            <Icon className={cn('mt-0.5 size-3.5 shrink-0', CHECK_TONE[c.level])} />
            <span>{t(`smsCampaigns.check.${c.key}.${c.level}`, { word: c.word ?? '', parts: c.parts ?? 0 })}</span>
          </li>
        );
      })}
    </ul>
  );
}
