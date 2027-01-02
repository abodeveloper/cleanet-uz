import { Fragment } from 'react';
import { ArrowRight } from 'lucide-react';
import { useTranslation } from '@/i18n';
import { MONEY_GUIDE_FLOW } from '@/modules/money';

/** «Pul yo'li»: mijoz → asosiy kassa → rahbar kassasi → bank yoki rahbar. «Nega ikkita kassa?» savoliga javob. */
export function MoneyFlow() {
  const { t } = useTranslation();
  return (
    <section className="space-y-2">
      <h3 className="text-[13px] font-semibold text-muted-foreground">{t('moneyGuide.flowTitle')}</h3>
      <div className="flex items-stretch gap-1.5">
        {MONEY_GUIDE_FLOW.map((n, i) => (
          <Fragment key={n.key}>
            {i > 0 ? <ArrowRight className="mt-4 size-4 shrink-0 self-start text-muted-foreground/60" aria-hidden /> : null}
            <div className="flex min-w-0 flex-1 flex-col items-center gap-1.5 rounded-xl border bg-card px-1.5 py-3 text-center">
              <span className="flex size-8 items-center justify-center rounded-lg bg-primary/10 text-primary">
                <n.icon className="size-4" />
              </span>
              <span className="text-xs font-medium leading-tight">{t(`moneyGuide.flow.${n.key}`)}</span>
            </div>
          </Fragment>
        ))}
      </div>
    </section>
  );
}
