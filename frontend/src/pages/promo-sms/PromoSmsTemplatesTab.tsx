import { useState } from 'react';
import { Link } from 'react-router-dom';
import { MoreHorizontal } from 'lucide-react';
import { EmptyState, HintTooltip, InfoCallout, LoadingState } from '@/components/common';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { useFormatDate, useTranslation } from '@/i18n';
import {
  useCreatePromoTemplate,
  usePromoSmsOverview,
  usePromoSmsTemplates,
  useRemovePromoTemplate,
  useResubmitPromoTemplate,
  useUpdatePromoTemplate,
  type PromoSmsTemplate,
} from '@/modules/promo-sms';
import { MODERATION_TONE } from './promo-sms-parts';

/**
 * «Matnlar» — matn yozish va Eskiz moderatsiyasi. Tasdiqlangan matn
 * o'zgarmaydi va qayta-qayta tarqatmada ishlatiladi; rad etilgani tuzatiladi.
 */
export function PromoSmsTemplatesTab() {
  const { t } = useTranslation();
  const overview = usePromoSmsOverview();
  const { data, isLoading } = usePromoSmsTemplates();
  const create = useCreatePromoTemplate();
  const [text, setText] = useState('');
  const o = overview.data;
  const max = o?.textMax ?? 400;

  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <Card>
        <CardContent className="space-y-3 p-4 sm:p-5">
          <h2 className="text-base font-semibold">{t('smsCampaigns.templates.newTitle')}</h2>
          <p className="text-sm text-muted-foreground">{t('smsCampaigns.templates.newHint')}</p>
          <div className="space-y-1.5">
            <Label htmlFor="promo-text">{t('smsCampaigns.textLabel')}</Label>
            <Textarea
              id="promo-text"
              rows={4}
              maxLength={max}
              value={text}
              placeholder={t('smsCampaigns.placeholder')}
              onChange={(e) => setText(e.target.value)}
            />
            <p className="text-xs text-muted-foreground">
              {text.length} / {max}
            </p>
          </div>
          <Button
            disabled={!text.trim() || create.isPending || o?.available === false}
            onClick={() => create.mutate(text, { onSuccess: () => setText('') })}
          >
            {o?.submitAllowed === false ? t('smsCampaigns.templates.saveLocal') : t('smsCampaigns.submit')}
          </Button>
          {o?.submitAllowed === false ? <p className="text-xs text-muted-foreground">{t('smsCampaigns.localOnly')}</p> : null}
        </CardContent>
      </Card>

      <div className="space-y-3">
        {isLoading ? (
          <LoadingState />
        ) : !data?.length ? (
          <EmptyState title={t('smsCampaigns.templates.empty')} description={t('smsCampaigns.templates.emptyHint')} />
        ) : (
          data.map((tpl) => <TemplateCard key={tpl.id} tpl={tpl} submitAllowed={o?.submitAllowed !== false} />)
        )}
      </div>
    </div>
  );
}

function TemplateCard({ tpl, submitAllowed }: { tpl: PromoSmsTemplate; submitAllowed: boolean }) {
  const { t } = useTranslation();
  const { formatDateTime } = useFormatDate();
  const update = useUpdatePromoTemplate();
  const resubmit = useResubmitPromoTemplate();
  const remove = useRemovePromoTemplate();
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(tpl.text);
  const state = tpl.moderation ?? 'none';
  const editable = tpl.moderation === 'rejected' || tpl.moderation === null;

  const onRemove = () => {
    if (window.confirm(t('smsCampaigns.templates.removeConfirm'))) remove.mutate(tpl.id);
  };

  return (
    <Card>
      <CardContent className="space-y-2.5 p-4">
        <div className="flex items-center gap-2">
          <Badge variant={MODERATION_TONE[state]}>
            {tpl.stale
              ? t('smsCampaigns.templates.staleBadge')
              : tpl.missing
                ? t('smsCampaigns.templates.missingBadge')
                : t(`smsCampaigns.templates.state.${state}`)}
          </Badge>
          {tpl.moderation === 'moderation' && tpl.submittedAt ? (
            <span className="text-xs text-muted-foreground">
              {t('smsCampaigns.templates.since', { when: formatDateTime(tpl.submittedAt) })}
            </span>
          ) : null}
          {tpl.used > 0 ? (
            <span className="text-xs text-muted-foreground">{t('smsCampaigns.templates.used', { count: tpl.used })}</span>
          ) : null}
          <span className="flex-1" />
          <DropdownMenu>
            <HintTooltip label={t('smsCampaigns.more')}>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon" className="size-8" aria-label={t('smsCampaigns.more')}>
                  <MoreHorizontal className="size-4" />
                </Button>
              </DropdownMenuTrigger>
            </HintTooltip>
            <DropdownMenuContent align="end">
              <DropdownMenuItem className="text-destructive focus:text-destructive" onSelect={onRemove}>
                {t('smsCampaigns.templates.remove')}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>

        {editing ? (
          <div className="space-y-2">
            <Textarea rows={3} value={text} onChange={(e) => setText(e.target.value)} />
            <div className="flex gap-2">
              <Button
                size="sm"
                disabled={!text.trim() || update.isPending}
                onClick={() => update.mutate({ id: tpl.id, text }, { onSuccess: () => setEditing(false) })}
              >
                {submitAllowed ? t('smsCampaigns.submit') : t('smsCampaigns.templates.saveLocal')}
              </Button>
              <Button size="sm" variant="ghost" onClick={() => setEditing(false)}>
                {t('common.actions.cancel')}
              </Button>
            </div>
          </div>
        ) : (
          <p className="text-sm">{tpl.full ?? tpl.text}</p>
        )}

        {tpl.moderation === 'rejected' && !editing ? (
          <InfoCallout tone="warning">{t('smsCampaigns.templates.rejectedHint')}</InfoCallout>
        ) : null}
        {tpl.stale ? <InfoCallout tone="warning">{t('smsCampaigns.stale')}</InfoCallout> : null}
        {tpl.missing ? <InfoCallout tone="warning">{t('smsCampaigns.templates.missingHint')}</InfoCallout> : null}

        <div className="flex flex-wrap gap-2">
          {tpl.moderation === 'approved' ? (
            <Button size="sm" variant="outline" asChild>
              <Link to={`/promo-sms/new?template=${tpl.id}`}>{t('smsCampaigns.templates.useIt')}</Link>
            </Button>
          ) : null}
          {editable && !editing ? (
            <Button size="sm" variant="outline" onClick={() => setEditing(true)}>
              {t('smsCampaigns.templates.edit')}
            </Button>
          ) : null}
          {(tpl.stale || tpl.moderation === null) && !editing && submitAllowed ? (
            <Button size="sm" disabled={resubmit.isPending} onClick={() => resubmit.mutate(tpl.id)}>
              {t('smsCampaigns.submit')}
            </Button>
          ) : null}
        </div>
      </CardContent>
    </Card>
  );
}
