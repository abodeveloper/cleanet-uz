import { Phone, Send, Smartphone, type LucideIcon } from 'lucide-react';
import { InstagramGlyph } from '@/components/common/social-icons';
import { Card } from '@/components/ui/card';
import { useFormatDate, useTranslation } from '@/i18n';
import { formatPhoneOrDash, toTelHref } from '@/lib/phone';
import { useCustomerLinks, type Customer } from '@/modules/customers';

const K = 'customers.contact';

/** «Bog'lanish» — odam bilan qayerdan gaplashish mumkin (maket, 2026-12-25). */
export function CustomerContactCard({
  customer,
  withLinks,
}: {
  customer: Customer;
  /** Kassir murojaatlarni ko'rmaydi — ulangan hisoblar so'ralmaydi. */
  withLinks: boolean;
}) {
  const { t } = useTranslation();
  const { formatDateTime } = useFormatDate();
  const { data } = useCustomerLinks(customer.id, withLinks);
  const linkedPhone =
    customer.telegramLinkedPhone && customer.telegramLinkedPhone !== customer.phoneNumber
      ? `, ${formatPhoneOrDash(customer.telegramLinkedPhone)}`
      : '';
  return (
    <Card className="p-4 sm:p-5">
      <h2 className="flex min-h-9 items-center font-semibold">{t(`${K}.title`)}</h2>
      <ul className="divide-y divide-border/60">
        <Row
          icon={Phone}
          title={<Tel phone={customer.phoneNumber} />}
          sub={t(`${K}.mainPhone`)}
        />
        {customer.phoneNumber2 ? (
          <Row
            icon={Phone}
            title={<Tel phone={customer.phoneNumber2} />}
            sub={t('customers.fields.phone2')}
          />
        ) : null}
        {withLinks && data ? (
          <>
            <Row
              icon={Send}
              title={
                data.telegram?.username ? `@${data.telegram.username}` : t('customers.fields.telegram')
              }
              sub={
                data.telegram?.username || linkedPhone
                  ? `${t('customers.fields.telegram')}${linkedPhone}`
                  : null
              }
              linked={!!data.telegram}
            />
            {data.instagram.map((name) => (
              <Row
                key={name}
                icon={InstagramGlyph}
                title={
                  <a
                    href={`https://instagram.com/${encodeURIComponent(name)}`}
                    target="_blank"
                    rel="noreferrer"
                    className="underline-offset-2 hover:underline"
                  >
                    @{name}
                  </a>
                }
                sub="Instagram"
                linked
              />
            ))}
            {data.appSeenAt ? (
              <Row
                icon={Smartphone}
                title={t(`${K}.app`)}
                sub={t(`${K}.appSeen`, { date: formatDateTime(data.appSeenAt) })}
              />
            ) : null}
          </>
        ) : null}
      </ul>
    </Card>
  );
}

function Tel({ phone }: { phone: string }) {
  return (
    <a
      href={toTelHref(phone) ?? undefined}
      className="tabular-nums underline-offset-2 hover:underline"
    >
      {formatPhoneOrDash(phone)}
    </a>
  );
}

function Row({
  icon: Icon,
  title,
  sub,
  linked,
}: {
  icon: LucideIcon | React.ComponentType<{ className?: string }>;
  title: React.ReactNode;
  sub: string | null;
  linked?: boolean;
}) {
  const { t } = useTranslation();
  return (
    <li className="flex items-center gap-3 py-3 first:pt-2 last:pb-0">
      <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
        <Icon className="size-[18px]" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="break-words text-sm font-semibold">{title}</p>
        {sub ? <p className="text-xs text-muted-foreground">{sub}</p> : null}
      </div>
      {linked === undefined ? null : (
        <span
          className={
            linked
              ? 'shrink-0 text-sm font-medium text-emerald-800 dark:text-emerald-300'
              : 'shrink-0 text-sm text-muted-foreground'
          }
        >
          {t(linked ? `${K}.linked` : `${K}.notLinked`)}
        </span>
      )}
    </li>
  );
}
