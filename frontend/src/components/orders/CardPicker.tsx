import { useEffect } from 'react';
import { useTranslation } from '@/i18n';
import { useActiveCards } from '@/modules/money';

/**
 * «Qaysi kartaga o'tkazildi» — kartaga o'tkazmada (qo'lda Click) mijoz
 * pul o'tkazgan karta. Korxonada karta bo'lmasa HECH NARSA chizmaydi
 * (eski yo'l: umumiy «Click»); bitta bo'lsa — o'zi tanlanadi.
 *
 * `TenderLinesInput` dagi tanlov bilan bir xil qoida — bitta usulli
 * formalar (avansni tahrirlash) uchun alohida komponent.
 */
export function CardPicker({
  value,
  onChange,
  disabled,
}: {
  value: string | null;
  onChange: (id: string | null) => void;
  disabled?: boolean;
}) {
  const { t } = useTranslation();
  const { data: cards = [] } = useActiveCards();
  const sole = cards.length === 1 ? cards[0].id : null;
  useEffect(() => {
    if (sole && !value) onChange(sole);
  }, [sole, value, onChange]);

  if (cards.length === 0) return null;
  return (
    <div className="space-y-1.5">
      <label className="text-sm font-medium">{t('payment.tender.card')}</label>
      <select
        value={value ?? ''}
        onChange={(e) => onChange(e.target.value || null)}
        disabled={disabled}
        className="h-10 w-full rounded-md border border-input bg-background px-2 text-sm"
      >
        <option value="">{t('payment.tender.cardPick')}</option>
        {cards.map((c) => (
          <option key={c.id} value={c.id}>
            {c.name}
            {c.userName ? ` · ${c.userName}` : ''}
          </option>
        ))}
      </select>
    </div>
  );
}
