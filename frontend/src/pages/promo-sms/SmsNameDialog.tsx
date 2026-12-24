import { useState } from 'react';
import { SmsNameField } from '@/components/notifications/SmsNameField';
import { smsNameOk } from '@/components/notifications/sms-name';
import { InfoCallout, LoadingState } from '@/components/common';
import { Button } from '@/components/ui/button';
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useTranslation } from '@/i18n';
import { appToast } from '@/lib/app-toast';
import { useCustomerSms, useUpdateCustomerSms, type CustomerSmsOverview } from '@/modules/notifications';
import { composePromoFull, type PromoSmsTemplate } from '@/modules/promo-sms';

const N = 'smsCampaigns.hub.sender';

/**
 * SMS'dagi nomni shu yerning o'zida o'zgartirish (rahbar, 2026-12-24). Ilgari
 * tugma «Avtomatik xabarlar»ga olib borardi, u yerda esa nom maydoni faqat
 * buyurtma SMS'lari yoqilganda chiqadi — SMS o'chiq korxona bo'sh joyga tushardi.
 */
export function SmsNameDialog({ templates, onClose }: { templates: PromoSmsTemplate[]; onClose: () => void }) {
  const { t } = useTranslation();
  const sms = useCustomerSms(true);
  return (
    <Dialog open onOpenChange={(v) => (!v ? onClose() : undefined)}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t(`${N}.label`)}</DialogTitle>
          <DialogDescription>{t(`${N}.dialogHint`)}</DialogDescription>
        </DialogHeader>
        {sms.data ? (
          <NameForm data={sms.data} templates={templates} onClose={onClose} />
        ) : (
          <DialogBody>
            {sms.isError ? <p className="text-sm text-destructive">{t(`${N}.loadFailed`)}</p> : <LoadingState bare />}
          </DialogBody>
        )}
      </DialogContent>
    </Dialog>
  );
}

function NameForm({ data, templates, onClose }: { data: CustomerSmsOverview; templates: PromoSmsTemplate[]; onClose: () => void }) {
  const { t } = useTranslation();
  const update = useUpdateCustomerSms();
  const max = data.smsNameMax ?? 24;
  const fallback = (data.companyName ?? data.smsNameShown ?? '').slice(0, max).trim();
  // Hozirgi nom yozilgan holda ochiladi — bir harfini tuzatish uchun qayta terilmasin.
  const [initial] = useState(() => data.smsName ?? (smsNameOk(fallback, max) ? fallback : ''));
  const [name, setName] = useState(initial);
  const clean = name.trim();
  const ok = smsNameOk(clean, max);
  const changed = clean !== initial && (clean || fallback) !== initial;
  // Eskiz matnni nomi bilan birga tasdiqlaydi: nom o'zgarsa eski tasdiq ishlamaydi.
  const recheck =
    changed && ok
      ? templates.filter((x) => x.moderation && x.full && composePromoFull(clean || fallback, x.text) !== x.full).length
      : 0;

  const save = () =>
    update.mutate(
      { smsName: clean },
      {
        onSuccess: () => {
          appToast.success(`${N}.saved`);
          onClose();
        },
        onError: appToast.fromError,
      },
    );

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (changed && ok && !update.isPending) save();
      }}
      className="contents"
    >
      <DialogBody className="space-y-3">
        <SmsNameField
          value={name}
          onChange={setName}
          max={max}
          fallback={fallback}
          previewTail={t(`${N}.previewTail`)}
          invalid={!ok}
        />
        {ok ? <p className="text-sm text-muted-foreground">{t(`${N}.rule`, { max })}</p> : null}
        {recheck ? <InfoCallout tone="warning">{t(`${N}.recheck`, { count: recheck })}</InfoCallout> : null}
      </DialogBody>
      <DialogFooter>
        <Button type="button" variant="ghost" onClick={onClose}>
          {t('common.actions.cancel')}
        </Button>
        <Button type="submit" disabled={!changed || !ok || update.isPending}>
          {t('common.actions.save')}
        </Button>
      </DialogFooter>
    </form>
  );
}
