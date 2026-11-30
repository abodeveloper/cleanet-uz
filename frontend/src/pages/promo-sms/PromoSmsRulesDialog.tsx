import { BookOpenCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { useTranslation } from '@/i18n';

/** Bo'limlar va bandlar soni — matnlar to'rt tilda shu kalitlar bilan. */
const RULE_SECTIONS = [
  { key: 'text', items: 4 },
  { key: 'content', items: 3 },
  { key: 'forbidden', items: 3 },
  { key: 'process', items: 3 },
] as const;

/**
 * «Moderatsiya qoidalari» — Eskiz reklama matnini qanday tekshiradi va nima
 * rad etiladi. Doim ko'rinadigan blok EMAS (izohlar ko'payib ketmasin) —
 * tugma bilan ochiladigan oyna.
 */
export function PromoSmsRulesDialog({ variant = 'outline' }: { variant?: 'outline' | 'link' }) {
  const { t } = useTranslation();
  return (
    <Dialog>
      <DialogTrigger asChild>
        {variant === 'link' ? (
          <button type="button" className="text-xs font-medium text-primary hover:underline">
            {t('smsCampaigns.rules.open')}
          </button>
        ) : (
          <Button variant="outline">
            <BookOpenCheck className="size-4" />
            {t('smsCampaigns.rules.open')}
          </Button>
        )}
      </DialogTrigger>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{t('smsCampaigns.rules.title')}</DialogTitle>
          <DialogDescription>{t('smsCampaigns.rules.intro')}</DialogDescription>
        </DialogHeader>
        <DialogBody className="space-y-4">
          {RULE_SECTIONS.map((s) => (
            <section key={s.key} className="space-y-1.5">
              <h3 className="text-sm font-semibold">{t(`smsCampaigns.rules.${s.key}.title`)}</h3>
              <ul className="list-disc space-y-1 pl-5 text-sm text-muted-foreground">
                {Array.from({ length: s.items }, (_, i) => (
                  <li key={i}>{t(`smsCampaigns.rules.${s.key}.i${i + 1}`)}</li>
                ))}
              </ul>
            </section>
          ))}
        </DialogBody>
      </DialogContent>
    </Dialog>
  );
}
