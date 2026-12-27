import { ChartColumn } from 'lucide-react';
import { useTranslation } from '@/i18n';
import { HOME_LIST } from './HomeSection';

/** Birinchi buyurtmagacha: sakkizta nol o'rniga nima chiqishi aytiladi. */
export function NoNumbersYet({ text }: { text: string }) {
  const { t } = useTranslation();
  return (
    <div className={`${HOME_LIST} px-5 py-7 text-center`}>
      <span className="mx-auto flex size-10 items-center justify-center rounded-lg bg-muted text-muted-foreground">
        <ChartColumn className="size-5" aria-hidden />
      </span>
      <p className="mt-3 font-semibold">{t('roleHome.empty.title')}</p>
      <p className="mx-auto mt-1 max-w-md text-sm text-muted-foreground">{text}</p>
    </div>
  );
}
