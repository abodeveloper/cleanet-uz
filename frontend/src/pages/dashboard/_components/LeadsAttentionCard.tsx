import { MessagesSquare } from 'lucide-react';
import { useTranslation } from '@/i18n';
import { AttentionCard } from './AttentionCard';

/** Rahbar va menejer: javob kutayotgan mijozlar — menyudagi son bilan bitta. */
export function LeadsAttentionCard({ count }: { count: number }) {
  const { t } = useTranslation();
  return (
    <AttentionCard
      icon={MessagesSquare}
      label={t('dashboard.attention.leadsWaiting')}
      count={count}
      hint={t('dashboard.attentionHints.leadsWaiting')}
      to="/order-requests/overview"
      tone="red"
      emptyLabel={t('dashboard.attention.noLeadsWaiting')}
    />
  );
}
