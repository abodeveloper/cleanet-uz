import { WhenFact } from '@/components/order-requests/RequestLeadFacts';
import { addressText } from '@/modules/customers/address-details';
import { Bot, PhoneMissed, Plus } from 'lucide-react';
import { InfoCallout } from '@/components/common';
import { Button } from '@/components/ui/button';
import { useFormatDate, useTranslation } from '@/i18n';
import { RequestPromo } from '@/components/order-requests/RequestPromo';
import type { OrderRequest } from '@/modules/order-requests';
import { requestItemText, requestServiceName, requestSourceLabel } from '@/modules/order-requests/utils/request-text';

type Props = {
  request: OrderRequest;
  /** Joriy izoh — mijoz gapi allaqachon qo'shilganini bilish uchun. */
  notes: string;
  onAddToNotes: (text: string) => void;
};

/**
 * «Murojaatlar» → «Kelishildi»: mijoz botda nima yozgani — operator
 * buyurtmani to'ldirayotganda ko'rib turadi. Bu MA'LUMOTNOMA: formaga faqat
 * buyumlar o'tadi (`expectedFromRequest`). Ilgari hammasi «Izoh» ga tiqilardi va haydovchi/yuvuvchi
 * kartasida «Olib ketish: Qo'ng'iroqda kelishiladi» kabi allaqachon
 * bajarilgan gap qolardi. Mijoz izohi faqat operator ATAYLAB qo'shsa
 * buyurtma izohiga o'tadi.
 */
export function OrderRequestReference({ request, notes, onAddToNotes }: Props) {
  const { t } = useTranslation();
  const { formatDateTime } = useFormatDate();
  const mode = request.fulfillmentMode ?? 'none';
  const comment = request.comment?.trim() ?? '';
  const added = !!comment && notes.includes(comment);
  const fromCall = request.source === 'missed_call';
  // Operator yozgan qo'ng'iroq / reja: mijoz vaqt tanlamagan — vaqt qatori yo'q.
  const operatorCall = request.source === 'call' || request.source === 'outreach';

  return (
    <InfoCallout
      tone="primary"
      icon={fromCall ? PhoneMissed : Bot}
      title={
        fromCall
          ? t('orderRequests.call.referenceTitle', {
              date: formatDateTime(request.createdAt),
            })
          : operatorCall
            ? t('orderRequests.sourceCall.referenceTitle', {
                date: formatDateTime(request.createdAt),
              })
          : t('orderRequests.reference.title', {
              source: requestSourceLabel(request, t),
              date: formatDateTime(request.createdAt),
            })
      }
    >
      <dl className="mt-1 grid gap-x-4 gap-y-1 text-sm sm:grid-cols-[auto_1fr]">
        {request.services.length ? (
          <>
            <dt>{t('orderRequests.rows.services')}</dt>
            <dd className="font-medium text-foreground">
              {request.services
                .map((s) => {
                  const service = requestServiceName(s);
                  return service ? `${requestItemText(s)} (${service})` : requestItemText(s);
                })
                .join(', ')}
            </dd>
          </>
        ) : null}
        {request.orderType === 'express' ? (
          <>
            <dt>{t('createOrder.fields.orderType')}</dt>
            <dd className="font-medium text-foreground">{t('orderType.express')}</dd>
          </>
        ) : null}
        {/* Javobsiz qo'ng'iroqda mijoz vaqt tanlamagan — «Qo'ng'iroqda
            kelishiladi» o'rniga qachon va necha marta qo'ng'iroq qilgani. */}
        {fromCall ? (
          <>
            <dt>{t('orderRequests.call.source')}</dt>
            <dd className="font-medium text-foreground">
              {(request.missedCalls ?? 1) > 1
                ? t('orderRequests.call.many', {
                    count: request.missedCalls ?? 1,
                    time: formatDateTime(request.lastMissedCallAt ?? request.createdAt),
                  })
                : t('orderRequests.call.once', {
                    time: formatDateTime(request.lastMissedCallAt ?? request.createdAt),
                  })}
            </dd>
          </>
        ) : operatorCall ? null : (
          <>
            <dt>{t(`orderRequests.whenLabel.${mode}`)}</dt>
            <dd className="font-medium text-foreground">
              {request.preferredOn ? (
                <WhenFact
                  when={request.preferredWhen}
                  createdAt={request.submittedAt ?? request.createdAt}
                  on={request.preferredOn}
                  time={request.preferredTime}
                />
              ) : (
                t(`orderRequests.when.${request.preferredWhen}`)
              )}
            </dd>
          </>
        )}
        {request.addressText ? (
          <>
            <dt>{t('orderRequests.rows.address')}</dt>
            <dd className="font-medium text-foreground">{addressText([request.addressText])}</dd>
          </>
        ) : null}
        {request.promoCode ? (
          <>
            <dt>{t('orderRequests.promo.label')}</dt>
            <dd className="text-foreground">
              <RequestPromo request={request} />
            </dd>
          </>
        ) : null}
        {comment ? (
          <>
            <dt>{t('orderRequests.rows.comment')}</dt>
            <dd className="flex flex-wrap items-center gap-2">
              <span className="font-medium text-foreground">«{comment}»</span>
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="h-7"
                disabled={added}
                onClick={() => onAddToNotes(comment)}
              >
                {added ? null : <Plus className="size-3.5" />}
                {t(
                  added
                    ? 'orderRequests.reference.added'
                    : 'orderRequests.reference.addToNotes',
                )}
              </Button>
            </dd>
          </>
        ) : null}
      </dl>
      <p className="mt-2 text-xs">{t(request.services.length ? 'orderRequests.reference.hintItems' : 'orderRequests.reference.hint')}</p>
    </InfoCallout>
  );
}
