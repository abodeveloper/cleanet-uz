import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Check, Copy, Megaphone, MessageSquareText, UserRound, type LucideIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { useFormatDate, useTranslation } from '@/i18n';
import { appToast } from '@/lib/app-toast';
import { canSendPromoSms } from '@/lib/role-access';
import { cn } from '@/lib/utils';
import { tashkentDateKey, useAnnouncements } from '@/modules/announcements';
import { useCompanyAllowedActions, useCompanyPermissions } from '@/modules/companies/hooks/useCompanyBranding';
import { usePromoSmsCampaigns, usePromoSmsTemplates } from '@/modules/promo-sms';
import type { Promotion } from '@/modules/promotions';
import { useAuthStore } from '@/stores/auth-store';
import { announcementDelivery, smsDelivery } from './promotion-delivery';
import { usePromoAnnouncementTitle, usePromoShareText } from './promotion-share';

const TILE = {
  done: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300',
  sms: 'bg-violet-100 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300',
  ann: 'bg-sky-100 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300',
  copy: 'bg-muted text-muted-foreground',
};
const PILL = {
  ok: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300',
  wait: 'bg-sky-100 text-sky-800 dark:bg-sky-500/15 dark:text-sky-300',
  warn: 'bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300',
};

/**
 * «Mijozlar kodni qayerdan biladi?» — kodli aksiyada (rahbar 2026-12-03):
 * kodni hech kim bilmasa, aksiya ishlamaydi. Har yo'l — holati va bitta
 * tugma; SMS va e'lon tayyor matn bilan ochiladi. SMS — `promo_sms_send` huquqi
 * (rahbar, ruxsat berilgan menejer), e'lon — faqat rahbar (`role-access.ts`);
 * huquqi yo'q rolda so'rov ham yuborilmaydi, qator «rahbar yuboradi» deydi.
 *
 * «Faqat yangi mijozlarga» kodi eski mijozga yaramaydi: SMS va e'lon formasi
 * darhol «hali buyurtma bermaganlar» guruhi bilan ochiladi (`audience=prospects`).
 */
export function PromotionDelivery({ promotion: p }: { promotion: Promotion }) {
  const { t } = useTranslation();
  const { formatDateTime } = useFormatDate();
  const role = useAuthStore((s) => s.user?.role);
  const isOwner = role === 'company_admin';
  const canSms = canSendPromoSms(role, useCompanyPermissions(), useCompanyAllowedActions());
  const templates = usePromoSmsTemplates(canSms);
  const campaigns = usePromoSmsCampaigns(canSms);
  const announcements = useAnnouncements(isOwner);
  const share = usePromoShareText(p);
  const annTitle = usePromoAnnouncementTitle(p);
  // SMS uchun: «‘» va bo'linmas bo'shliq oddiy belgiga — lotin bo'lmagan belgi
  // SMS'ni Unicode'ga o'tkazib, narxni oshirishi mumkin.
  const smsText = share.replace(/[\u2018\u2019\u02bb\u02bc]/g, "'").replace(/\u00a0/g, ' ');
  const code = p.code ?? '';
  const k = 'promotions.delivery';

  const sms = canSms && templates.data && campaigns.data ? smsDelivery(code, templates.data, campaigns.data) : null;
  const ann = isOwner && announcements.data ? announcementDelivery(code, announcements.data.items) : null;
  // «N / 3 tayyor» faqat hamma yo'l ko'ringanda — aks holda yo'q huquq «tayyor emas» bo'lib chiqardi.
  const loaded = sms && ann;
  // E'lon aksiya bilan bir kunda tugasin — sana forma bilan birga boradi.
  const until = p.endsAt ? `&until=${tashkentDateKey(p.endsAt)}` : '';
  const forNew = p.newCustomersOnly ? '&audience=prospects' : '';
  const smsDone = sms?.state === 'sent' || sms?.state === 'scheduled';
  const annDone = ann?.state === 'published';
  const doneCount = 1 + (smsDone ? 1 : 0) + (annDone ? 1 : 0);

  const smsRow = (): { status: ReactNode; action: ReactNode } => {
    if (!canSms) return { status: t(`${k}.ownerOnly`), action: null };
    if (!sms) return { status: '…', action: null };
    const write = (
      <Button asChild variant="outline" size="sm">
        <Link to={`/promo-sms?tab=texts&newText=${encodeURIComponent(smsText)}`}>{t(`${k}.smsWrite`)}</Link>
      </Button>
    );
    switch (sms.state) {
      case 'sent':
        return {
          status: <Pill tone="ok">{t(`${k}.smsSent`, { date: sms.at ? formatDateTime(sms.at) : '', count: sms.total })}</Pill>,
          action: null,
        };
      case 'scheduled':
        return { status: <Pill tone="wait">{t(`${k}.smsScheduled`, { date: sms.at ? formatDateTime(sms.at) : '' })}</Pill>, action: null };
      case 'ready':
        return {
          status: <Pill tone="ok">{t(`${k}.smsReady`)}</Pill>,
          action: (
            <Button asChild size="sm">
              <Link to={`/promo-sms/new?template=${sms.templateId}${forNew}`}>{t(`${k}.smsSend`)}</Link>
            </Button>
          ),
        };
      case 'review':
        return { status: <Pill tone="wait">{t(`${k}.smsReview`)}</Pill>, action: null };
      case 'rejected':
        return {
          status: <Pill tone="warn">{t(`${k}.smsRejected`)}</Pill>,
          action: (
            <Button asChild variant="outline" size="sm">
              <Link to="/promo-sms?tab=texts">{t(`${k}.smsFix`)}</Link>
            </Button>
          ),
        };
      default:
        return { status: <span className="text-amber-700 dark:text-amber-400">{t(`${k}.smsNone`, { code })}</span>, action: write };
    }
  };

  const annRow = (): { status: ReactNode; action: ReactNode } => {
    if (!isOwner) return { status: t(`${k}.ownerOnly`), action: null };
    if (!ann) return { status: '…', action: null };
    if (ann.state === 'published') {
      return {
        status: <Pill tone="ok">{t(`${k}.annPublished`)}</Pill>,
        action: (
          <Button asChild variant="ghost" size="sm">
            <Link to={`/announcements/${ann.id}`}>{t(`${k}.open`)}</Link>
          </Button>
        ),
      };
    }
    if (ann.state === 'draft') {
      return {
        status: <Pill tone="warn">{t(`${k}.annDraft`)}</Pill>,
        action: (
          <Button asChild variant="outline" size="sm">
            <Link to={`/announcements/${ann.id}/edit`}>{t(`${k}.open`)}</Link>
          </Button>
        ),
      };
    }
    return {
      status: t(`${k}.annNone`),
      action: (
        <Button asChild variant="outline" size="sm">
          <Link to={`/announcements/new?title=${encodeURIComponent(annTitle)}&body=${encodeURIComponent(share)}${forNew}${until}`}>
            {t(`${k}.annCreate`)}
          </Link>
        </Button>
      ),
    };
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(share);
      appToast.success(`${k}.copied`);
    } catch {
      appToast.error(t(`${k}.copyFailed`));
    }
  };

  const s = smsRow();
  const a = annRow();
  return (
    <Card className="overflow-hidden p-0">
      <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-3 sm:px-5">
        <div className="min-w-0">
          <h2 className="text-base font-semibold">{t(`${k}.title`)}</h2>
          {p.newCustomersOnly ? <p className="mt-0.5 text-sm text-muted-foreground">{t(`${k}.newOnlyHint`)}</p> : null}
        </div>
        {loaded ? (
          <span
            className={cn(
              'shrink-0 rounded-full px-2 py-0.5 text-xs font-medium tabular-nums',
              doneCount === 3 ? PILL.ok : 'bg-muted text-muted-foreground',
            )}
          >
            {t(`${k}.readyCount`, { done: doneCount, total: 3 })}
          </span>
        ) : null}
      </div>
      <ul className="divide-y divide-border">
        <Row icon={MessageSquareText} tile={smsDone ? TILE.done : TILE.sms} title={t(`${k}.sms`)} status={s.status} action={s.action} done={smsDone} />
        <Row icon={Megaphone} tile={annDone ? TILE.done : TILE.ann} title={t(`${k}.ann`)} status={a.status} action={a.action} done={annDone} />
        <Row icon={UserRound} tile={TILE.done} title={t(`${k}.staff`)} status={t(`${k}.staffText`)} done />
        <Row
          icon={Copy}
          tile={TILE.copy}
          title={t(`${k}.copyTitle`)}
          status={<span className="text-foreground">«{share}»</span>}
          action={
            <Button variant="outline" size="sm" onClick={copy}>
              <Copy className="size-3.5" />
              {t(`${k}.copy`)}
            </Button>
          }
        />
      </ul>
    </Card>
  );
}

function Pill({ tone, children }: { tone: keyof typeof PILL; children: ReactNode }) {
  return <span className={cn('inline-flex rounded-full px-2 py-0.5 text-xs font-medium', PILL[tone])}>{children}</span>;
}

function Row({
  icon: Icon,
  tile,
  title,
  status,
  action,
  done,
}: {
  icon: LucideIcon;
  tile: string;
  title: string;
  status: ReactNode;
  action?: ReactNode;
  done?: boolean;
}) {
  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3 sm:flex-nowrap sm:px-5">
      <span className={cn('flex size-9 shrink-0 items-center justify-center rounded-full', tile)}>
        {done ? <Check className="size-[18px]" aria-hidden /> : <Icon className="size-[18px]" aria-hidden />}
      </span>
      <div className="min-w-0 flex-1 basis-[calc(100%-3rem)] sm:basis-auto">
        <p className="text-sm font-medium">{title}</p>
        <div className="mt-0.5 text-sm text-muted-foreground">{status}</div>
      </div>
      {action ? <div className="ml-12 shrink-0 sm:ml-0">{action}</div> : null}
    </li>
  );
}
