import { useState, type FormEvent } from 'react';
import { Send } from 'lucide-react';
import { useTranslation } from '@/i18n';
import { appToast, getErrorMessage } from '@/lib/app-toast';
import { InfoCallout } from '@/components/common';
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
import { Input } from '@/components/ui/input';
import { useTestSmsTemplate, type SmsTemplateSample } from '@/modules/platform-settings';

type Var = { kind: string; value: string };

/**
 * Namunani sinab yuborish: raqam va o'zgaruvchan qismlar (korxona nomi,
 * kod…) shu yerda o'zgartiriladi. Shunda Eskiz aynan shu joyni
 * o'zgartirishga ruxsat beradimi, SMS yetib kelishidan ko'rinadi — masalan
 * kod shablonida boshqa korxona nomi rad etiladi (Eskiz, 2026-12-03).
 * Qolgan matnni o'zgartirib bo'lmaydi: server faqat namunani yuboradi.
 */
export function SmsTemplateTestDialog({
  template,
  title,
  company,
  defaultPhone,
  onClose,
}: {
  template: SmsTemplateSample | null;
  title: string;
  /**
   * Kod SMS'i: korxona nomi o'zgarmas qism (`vars` da yo'q), lekin boshqa
   * nom bilan sinash mumkin — server matnni shu nom bilan qayta tuzadi.
   */
  company?: string;
  defaultPhone: string;
  onClose: () => void;
}) {
  return (
    <Dialog open={template != null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-xl">
        {template ? (
          // key — boshqa namuna ochilganda maydonlar yangidan to'lsin.
          <TestForm
            key={template.text}
            template={template}
            title={title}
            company={company}
            defaultPhone={defaultPhone}
            onClose={onClose}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

function TestForm({
  template,
  title,
  company,
  defaultPhone,
  onClose,
}: {
  template: SmsTemplateSample;
  title: string;
  company?: string;
  defaultPhone: string;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const vars = template.vars ?? [];
  const [phone, setPhone] = useState(defaultPhone);
  const [values, setValues] = useState(() => vars.map((v) => v.value));
  const send = useTestSmsTemplate();
  const [name, setName] = useState(company ?? '');
  const filled: Var[] = vars.map((v, i) => ({ kind: v.kind, value: values[i] ?? '' }));
  let preview = fillText(template.text, vars, values);
  if (company != null && template.text.startsWith(company)) {
    preview = name + preview.slice(company.length);
    filled.unshift({ kind: 'company', value: name });
  }
  const changed =
    values.some((v, i) => v !== vars[i]?.value) || (company != null && name !== company);
  const empty = values.some((v) => !v.trim()) || (company != null && !name.trim());

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const to = phone.trim();
    if (!to) {
      appToast.error(t('settings.platform.smsTestPhoneRequired'));
      return;
    }
    try {
      await send.mutateAsync({
        phone: to,
        text: template.text,
        vars: vars.length ? values.map((v) => v.trim()) : undefined,
        company: company != null && name.trim() !== company ? name.trim() : undefined,
      });
      appToast.success('settings.platform.smsPage.tryOk', { phone: to });
      onClose();
    } catch {
      // Xato oynada qoladi — sinov natijasi shu (Eskiz rad etgan bo'lishi mumkin).
    }
  };

  return (
    <form onSubmit={(e) => void submit(e)}>
      <DialogHeader>
        <DialogTitle>{t('settings.platform.smsPage.testDialog.title', { name: title })}</DialogTitle>
        <DialogDescription>{t('settings.platform.smsPage.testDialog.hint')}</DialogDescription>
      </DialogHeader>
      <DialogBody className="space-y-4">
        <div className="space-y-1.5">
          <label className="text-sm font-medium" htmlFor="sms-try-phone">
            {t('settings.platform.smsTestPhone')}
          </label>
          <Input
            id="sms-try-phone"
            type="tel"
            autoComplete="tel"
            className="font-mono"
            placeholder={t('settings.platform.smsTestPhonePlaceholder')}
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
          />
        </div>
        {vars.length || company != null ? (
          <div className="grid gap-3 sm:grid-cols-2">
            {company != null ? (
              <div className="space-y-1.5">
                <label className="text-sm font-medium" htmlFor="sms-try-company">
                  {t('settings.platform.smsPage.testDialog.vars.company')}
                </label>
                <Input
                  id="sms-try-company"
                  maxLength={40}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
              </div>
            ) : null}
            {vars.map((v, i) => (
              <div key={i} className="space-y-1.5">
                <label className="text-sm font-medium" htmlFor={`sms-try-var-${i}`}>
                  {t(`settings.platform.smsPage.testDialog.vars.${v.kind}`)}
                </label>
                <Input
                  id={`sms-try-var-${i}`}
                  maxLength={40}
                  value={values[i] ?? ''}
                  onChange={(e) =>
                    setValues((all) => all.map((x, j) => (j === i ? e.target.value : x)))
                  }
                />
              </div>
            ))}
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">
            {t('settings.platform.smsPage.testDialog.noVars')}
          </p>
        )}
        <div className="space-y-1.5">
          <p className="text-sm font-medium">{t('settings.platform.smsPage.testDialog.preview')}</p>
          <p className="rounded-lg bg-muted/50 px-3 py-2.5 text-sm leading-relaxed">
            <HighlightedSample text={preview} vars={filled} />
          </p>
          {changed ? (
            <p className="text-xs text-muted-foreground">
              {t('settings.platform.smsPage.testDialog.changedHint')}
            </p>
          ) : null}
        </div>
        {send.error ? (
          <InfoCallout tone="warning">
            {t('settings.platform.smsPage.testDialog.failed', {
              error: getErrorMessage(send.error) ?? '',
            })}
          </InfoCallout>
        ) : null}
      </DialogBody>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose}>
          {t('common.actions.cancel')}
        </Button>
        <Button type="submit" disabled={send.isPending || empty}>
          <Send className="size-4" />
          {send.isPending
            ? t('settings.platform.smsPage.trySending')
            : t('settings.platform.smsPage.testDialog.send')}
        </Button>
      </DialogFooter>
    </form>
  );
}

/** Serverdagi `fillSmsSample` bilan bir xil: faqat o'zgaruvchan joylar almashadi. */
function fillText(text: string, vars: Var[], values: string[]): string {
  let rest = text;
  let out = '';
  vars.forEach((v, i) => {
    const at = rest.indexOf(v.value);
    if (at < 0) return;
    out += rest.slice(0, at) + (values[i] ?? v.value);
    rest = rest.slice(at + v.value.length);
  });
  return out + rest;
}

/**
 * Namuna matni — o'zgaruvchan qismlar rang bilan (Eskiz'ga matn baribir
 * ASL holida nusxalanadi; rang faqat ko'rish uchun).
 */
export function HighlightedSample({ text, vars }: { text: string; vars?: Var[] }) {
  const parts: { text: string; variable: boolean }[] = [];
  let rest = text;
  for (const v of vars ?? []) {
    if (!v.value) continue;
    const at = rest.indexOf(v.value);
    if (at < 0) continue;
    if (at > 0) parts.push({ text: rest.slice(0, at), variable: false });
    parts.push({ text: v.value, variable: true });
    rest = rest.slice(at + v.value.length);
  }
  if (rest) parts.push({ text: rest, variable: false });
  return (
    <>
      {parts.map((p, i) =>
        p.variable ? (
          <mark key={i} className="rounded bg-primary/15 px-0.5 text-primary dark:bg-primary/25">
            {p.text}
          </mark>
        ) : (
          <span key={i} className="whitespace-pre-wrap">
            {p.text}
          </span>
        ),
      )}
    </>
  );
}
