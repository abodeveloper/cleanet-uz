import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Clock, MoreHorizontal, Plus, Send } from 'lucide-react';
import { ConfirmDialog, EmptyState, HintTooltip, LoadingState } from '@/components/common';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useFormatDate, useTranslation } from '@/i18n';
import {
  usePromoSmsOverview,
  usePromoSmsTemplates,
  useRemovePromoTemplate,
  useResubmitPromoTemplate,
  type PromoSmsTemplate,
} from '@/modules/promo-sms';
import { useAuthStore } from '@/stores/auth-store';
import { MODERATION_TONE } from './promo-sms-parts';
import { SmsNameDialog } from './SmsNameDialog';
import { TemplateDialog } from './TemplateDialog';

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
  const isOwner = useAuthStore((s) => s.user?.role) === 'company_admin';
  const [nameOpen, setNameOpen] = useState(false);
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
          Sozlamalarda yashirin turardi. Tahrir ham shu yerda (`SmsNameDialog`). */}
      <Card className="flex flex-row flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3">
        <span className="text-xs text-muted-foreground">{t('smsCampaigns.hub.sender.label')}</span>
        <span className="rounded-lg bg-muted/60 px-2.5 py-1 text-sm font-semibold">
          {overview.data?.senderName ?? '—'}
        </span>
        <span className="min-w-0 flex-1 text-xs text-muted-foreground">{t('smsCampaigns.hub.sender.hint')}</span>
        {/* Nomni server ham faqat rahbarga o'zgartiradi — menejerga tugma yo'q. */}
        {isOwner ? (
          <Button variant="outline" size="sm" onClick={() => setNameOpen(true)}>
            {t('smsCampaigns.hub.sender.edit')}
          </Button>
        ) : null}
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

      {nameOpen ? <SmsNameDialog templates={data ?? []} onClose={() => setNameOpen(false)} /> : null}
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
