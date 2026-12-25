import { addressText } from '@/modules/customers/address-details';
import { Bot, Send as TelegramGlyph, Smartphone } from 'lucide-react';
import { RequestServiceLines, RequestTypeMark, WhenFact } from '@/components/order-requests/RequestLeadFacts';
import { useTranslation } from '@/i18n';
import type { OrderRequest } from '@/modules/order-requests/types/order-request.types';
import { requestVia } from '@/modules/order-requests/utils/request-text';

const K = 'orderRequests.inbox';

const VIA_ICON = { bot: TelegramGlyph, app: Smartphone, ai: Bot, unknown: TelegramGlyph } as const;

/**
 * Tarixdagi «so'rov keldi» — mijoz NIMA yuborgani karta bo'lib, mijoz
 * tomonida (chapda). Ilgari bitta «Botdan so'rov keldi · 22:46» qatori edi:
 * bot formasidanmi, Kabinetdanmi yoki AI suhbatidanmi — bilinmasdi, nima
 * so'ralgani esa faqat o'ng ustunda turardi.
 */
export function RequestCardEntry({ request, time }: { request: OrderRequest; time: string }) {
  const { t } = useTranslation();
  const via = requestVia(request) ?? 'unknown';
  const Icon = VIA_ICON[via];
  const address = addressText([request.addressText]);
  return (
    <div className="my-1 w-full max-w-[85%] justify-self-start rounded-2xl rounded-bl-sm border border-border/70 bg-background p-3 text-sm shadow-sm">
      <p className="flex items-start gap-1.5 font-semibold">
        <Icon className="mt-0.5 size-4 shrink-0 text-primary" />
        <span className="min-w-0 flex-1">{t(`${K}.timeline.opened.via.${via}`)}</span>
        <span className="shrink-0 text-xs font-normal text-muted-foreground">{time}</span>
      </p>
      <dl className="mt-2 grid gap-1.5">
        <Row label={t(`${K}.requestCard.services`)}>
          {request.services.length ? (
            <RequestServiceLines services={request.services} />
          ) : (
            <span className="text-muted-foreground">{t(`${K}.requestCard.noServices`)}</span>
          )}
        </Row>
        {request.fulfillmentMode ? (
          <Row label={t('orderRequests.rows.mode')}>
            {t(`orderRequests.mode.${request.fulfillmentMode}`)}
            <RequestTypeMark request={request} />
          </Row>
        ) : null}
        <Row label={t(`${K}.requestCard.when`)}>
          <WhenFact when={request.preferredWhen} createdAt={request.submittedAt ?? request.createdAt} />
        </Row>
        {address ? <Row label={t(`${K}.requestCard.address`)}>{address}</Row> : null}
        {request.promoCode ? <Row label={t('orderRequests.promo.label')}>{request.promoCode}</Row> : null}
        {request.comment ? (
          <Row label={t(`${K}.requestCard.comment`)}>
            <span className="whitespace-pre-wrap break-words">{request.comment}</span>
          </Row>
        ) : null}
      </dl>
    </div>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[6.5rem_1fr] gap-2">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="min-w-0">{children}</dd>
    </div>
  );
}
